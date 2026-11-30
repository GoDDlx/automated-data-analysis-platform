import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { ApiError, fail, handle, logActivity, ok, readJsonBody, requireUser } from "@/lib/api";
import { EMAIL_RE, hashPassword, newId, passwordIssues, setSessionCookie, createSessionToken } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface RegisterBody {
  name?: string;
  email?: string;
  password?: string;
  organisation?: string;
}

export const POST = handle(async (request: Request) => {
  const body = await readJsonBody<RegisterBody>(request);
  const name = (body.name ?? "").trim();
  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";

  if (name.length < 2) throw new ApiError("Please enter your full name (at least 2 characters).", 422);
  if (!EMAIL_RE.test(email)) throw new ApiError("That email address does not look valid.", 422);
  const issues = passwordIssues(password);
  if (issues.length > 0) throw new ApiError(`Password needs ${issues.join(", ")}.`, 422);

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing.length > 0) throw new ApiError("An account with that email already exists. Try signing in.", 409);

  const userCount = await db.select({ id: users.id }).from(users).limit(1);
  const { hash, salt } = hashPassword(password);
  const id = newId();

  await db.insert(users).values({
    id,
    name,
    email,
    passwordHash: hash,
    salt,
    // The first account provisioned on the platform is the administrator.
    role: userCount.length === 0 ? "admin" : "analyst",
    organisation: (body.organisation ?? "").trim() || null,
  });

  const inserted = await db.select().from(users).where(eq(users.id, id)).limit(1);
  const user = inserted[0];
  if (!user) throw new ApiError("Registration failed while loading the new account.", 500);

  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, id));
  await setSessionCookie(createSessionToken({ id: user.id, email: user.email, role: user.role, name: user.name }));
  await logActivity(user.id, "register", "user", { email: user.email, role: user.role });

  return ok({ id: user.id, name: user.name, email: user.email, role: user.role, organisation: user.organisation });
});

export const GET = handle(async () => {
  const user = await requireUser();
  return ok(user);
});
