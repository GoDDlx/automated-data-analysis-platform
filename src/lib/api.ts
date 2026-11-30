import { NextResponse } from "next/server";
import { db } from "@/db";
import { activityLogs } from "@/db/schema";
import { getCurrentUser, newId, type CurrentUser } from "./auth";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function ok<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json(data, init);
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>): NextResponse {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError("You must be signed in to continue.", 401);
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "admin") throw new ApiError("Administrator privileges are required for this action.", 403);
  return user;
}

/** Wraps a route handler so thrown ApiErrors become clean JSON responses. */
export function handle<T extends unknown[]>(
  fn: (...args: T) => Promise<NextResponse | Response>,
): (...args: T) => Promise<NextResponse | Response> {
  return async (...args: T) => {
    try {
      return await fn(...args);
    } catch (error) {
      if (error instanceof ApiError) return fail(error.message, error.status);
      const message = error instanceof Error ? error.message : "Unexpected server error";
      console.error("[api]", message);
      return fail(message.length > 240 ? "Unexpected server error" : message, 500);
    }
  };
}

export async function logActivity(userId: string, action: string, entity?: string, detail?: Record<string, unknown>): Promise<void> {
  try {
    await db.insert(activityLogs).values({
      id: newId(),
      userId,
      action,
      entity: entity ?? null,
      detail: detail ?? null,
    });
  } catch (error) {
    console.error("[activity-log]", error);
  }
}

export async function readJsonBody<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new ApiError("Request body must be valid JSON.", 400);
  }
}
