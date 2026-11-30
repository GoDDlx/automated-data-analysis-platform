import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, datasets, users } from "@/db/schema";
import { ApiError, handle, logActivity, ok, readJsonBody, requireAdmin } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireAdmin();
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      isActive: users.isActive,
      organisation: users.organisation,
      createdAt: users.createdAt,
      lastLoginAt: users.lastLoginAt,
      datasetCount: sql<number>`(select count(*)::int from ${datasets} where ${datasets.userId} = ${users.id})`,
      activityCount: sql<number>`(select count(*)::int from ${activityLogs} where ${activityLogs.userId} = ${users.id})`,
    })
    .from(users)
    .orderBy(desc(users.createdAt));
  return ok({ users: rows });
});

interface PatchBody {
  userId?: string;
  role?: "analyst" | "admin";
  isActive?: boolean;
}

export const PATCH = handle(async (request: Request) => {
  const admin = await requireAdmin();
  const body = await readJsonBody<PatchBody>(request);
  if (!body.userId) throw new ApiError("userId is required.", 422);

  const rows = await db.select().from(users).where(eq(users.id, body.userId)).limit(1);
  const target = rows[0];
  if (!target) throw new ApiError("User not found.", 404);
  if (target.id === admin.id && body.role && body.role !== "admin") {
    throw new ApiError("You cannot remove your own administrator role.", 409);
  }

  const updates: Record<string, unknown> = {};
  if (body.role) updates.role = body.role;
  if (typeof body.isActive === "boolean") updates.isActive = body.isActive;
  if (Object.keys(updates).length === 0) throw new ApiError("Nothing to update.", 422);

  await db.update(users).set(updates).where(eq(users.id, body.userId));
  await logActivity(admin.id, "admin.user.update", body.userId, updates);
  return ok({ success: true, updates });
});
