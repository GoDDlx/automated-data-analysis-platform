import { eq } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, users } from "@/db/schema";
import { ApiError, handle, logActivity, ok, readJsonBody, requireUser } from "@/lib/api";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const user = await requireUser();
  const logs = await db.select().from(activityLogs).where(eq(activityLogs.userId, user.id)).orderBy(desc(activityLogs.createdAt)).limit(15);
  return ok({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      organisation: user.organisation,
      bio: user.bio,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
    },
    activity: logs.map((l) => ({ id: l.id, action: l.action, entity: l.entity, createdAt: l.createdAt })),
  });
});

interface UpdateBody {
  name?: string;
  organisation?: string;
  bio?: string;
  currentPassword?: string;
  newPassword?: string;
}

export const PATCH = handle(async (request: Request) => {
  const user = await requireUser();
  const body = await readJsonBody<UpdateBody>(request);

  const rows = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
  const record = rows[0];
  if (!record) throw new ApiError("Account no longer exists.", 404);

  const updates: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim().length >= 2) updates.name = body.name.trim();
  if (typeof body.organisation === "string") updates.organisation = body.organisation.trim() || null;
  if (typeof body.bio === "string") updates.bio = body.bio.trim().slice(0, 400) || null;

  if (body.newPassword) {
    if (!body.currentPassword) throw new ApiError("Enter your current password to set a new one.", 422);
    if (!verifyPassword(body.currentPassword, record.passwordHash, record.salt)) {
      throw new ApiError("Current password is incorrect.", 403);
    }
    if (body.newPassword.length < 8) throw new ApiError("New password must be at least 8 characters.", 422);
    const hashed = hashPassword(body.newPassword);
    updates.passwordHash = hashed.hash;
    updates.salt = hashed.salt;
  }

  if (Object.keys(updates).length > 0) {
    await db.update(users).set(updates).where(eq(users.id, user.id));
    await logActivity(user.id, "profile.update", "user", { fields: Object.keys(updates) });
  }

  return ok({ success: true });
});
