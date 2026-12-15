import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/db";
import { sessionRevocations, users } from "@/db/schema";
import { eq, lte } from "drizzle-orm";

/**
 * Authentication primitives.
 *
 * Passwords are hashed with scrypt (N=16384, r=8, p=1) and a per-user 16-byte
 * random salt — memory-hard by design, so brute-force attacks are expensive.
 * Sessions are stateless HMAC-SHA256 signed tokens (header.payload.signature)
 * stored in an httpOnly, SameSite=Lax cookie; verification uses a constant-time
 * comparison to avoid timing side channels.
 */

export const SESSION_COOKIE = "insightforge_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const KEY_LENGTH = 64;

function secret(): string {
  const configured = process.env.SESSION_SECRET;
  if (configured && configured.length >= 32) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be configured with at least 32 characters in production.");
  }
  // Deterministic fallback keeps local development usable without a secret.
  return "insightforge-development-fallback-secret-change-me";
}

export interface StoredPassword {
  hash: string;
  salt: string;
}

export function hashPassword(password: string, salt?: string): StoredPassword {
  const actualSalt = salt ?? randomBytes(16).toString("hex");
  const derived = scryptSync(password.normalize("NFKC"), actualSalt, KEY_LENGTH, { N: 16384, r: 8, p: 1 });
  return { hash: derived.toString("hex"), salt: actualSalt };
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  try {
    const derived = scryptSync(password.normalize("NFKC"), salt, KEY_LENGTH, { N: 16384, r: 8, p: 1 });
    const expected = Buffer.from(storedHash, "hex");
    if (expected.length !== derived.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export interface SessionPayload {
  sub: string;
  email: string;
  role: string;
  name: string;
  jti: string;
  iat: number;
  exp: number;
}

function base64url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function fromBase64url(input: string): string {
  return Buffer.from(input, "base64url").toString("utf8");
}

function sign(data: string): string {
  return createHmac("sha256", secret()).update(data).digest("base64url");
}

export function createSessionToken(user: { id: string; email: string; role: string; name: string }): string {
  const iat = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = { sub: user.id, email: user.email, role: user.role, name: user.name, jti: randomUUID(), iat, exp: iat + SESSION_TTL_SECONDS };
  const body = `${base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${base64url(JSON.stringify(payload))}`;
  return `${body}.${sign(body)}`;
}

export function readSessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  const expected = sign(`${header}.${payload}`);
  const a = Buffer.from(signature ?? "");
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(fromBase64url(payload ?? "")) as SessionPayload;
    if (typeof parsed.sub !== "string" || !parsed.sub || typeof parsed.jti !== "string" || !parsed.jti ||
      typeof parsed.exp !== "number" || !Number.isFinite(parsed.exp) || parsed.exp * 1000 <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function revokeSession(session: SessionPayload): Promise<void> {
  await db.delete(sessionRevocations).where(lte(sessionRevocations.expiresAt, new Date()));
  await db.insert(sessionRevocations).values({
    sessionId: session.jti,
    userId: session.sub,
    expiresAt: new Date(session.exp * 1000),
  }).onConflictDoNothing();
}

export async function setSessionCookie(token: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
}

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const session = readSessionToken(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const revoked = await db
    .select({ sessionId: sessionRevocations.sessionId })
    .from(sessionRevocations)
    .where(eq(sessionRevocations.sessionId, session.jti))
    .limit(1);
  return revoked.length > 0 ? null : session;
}

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: string;
  organisation: string | null;
  bio: string | null;
  createdAt: Date;
  lastLoginAt: Date | null;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getSession();
  if (!session) return null;
  const rows = await db.select().from(users).where(eq(users.id, session.sub)).limit(1);
  const user = rows[0];
  if (!user || !user.isActive) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    organisation: user.organisation,
    bio: user.bio,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

export function newId(): string {
  return randomUUID();
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

export function passwordIssues(password: string): string[] {
  const issues: string[] = [];
  if (password.length < 8) issues.push("at least 8 characters");
  if (!/[A-Za-z]/.test(password)) issues.push("one letter");
  if (!/[0-9]/.test(password)) issues.push("one number");
  return issues;
}

export function passwordStrength(password: string): { score: number; label: string } {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  const labels = ["Very weak", "Weak", "Fair", "Good", "Strong", "Excellent"];
  return { score, label: labels[score] ?? "Very weak" };
}
