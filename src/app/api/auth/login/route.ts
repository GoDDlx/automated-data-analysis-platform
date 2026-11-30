import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { ApiError, handle, logActivity, ok, readJsonBody } from "@/lib/api";
import { createSessionToken, setSessionCookie, verifyPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface LoginBody {
  email?: string;
  password?: string;
}

export const POST = handle(async (request: Request) => {
  const body = await readJsonBody<LoginBody>(request);
  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";

  if (!email || !password) throw new ApiError("Email and password are both required.", 422);

  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const user = rows[0];
  // Uniform error message avoids leaking which accounts exist.
  if (!user || !verifyPassword(password, user.passwordHash, user.salt)) {
    throw new ApiError("Incorrect email or password.", 401);
  }
  if (!user.isActive) throw new ApiError("This account has been deactivated. Contact an administrator.", 403);

  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await setSessionCookie(createSessionToken({ id: user.id, email: user.email, role: user.role, name: user.name }));
  await logActivity(user.id, "login", "user", { email: user.email });

  return ok({ id: user.id, name: user.name, email: user.email, role: user.role });
});
