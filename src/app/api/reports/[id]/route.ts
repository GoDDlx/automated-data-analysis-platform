import { eq } from "drizzle-orm";
import { db } from "@/db";
import { datasets, reports } from "@/db/schema";
import { ApiError, handle, logActivity, ok, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const GET = handle(async (_request: Request, context: RouteContext) => {
  const user = await requireUser();
  const { id } = await context.params;
  const rows = await db.select().from(reports).where(eq(reports.id, id)).limit(1);
  const report = rows[0];
  if (!report) throw new ApiError("Report not found.", 404);
  if (report.userId !== user.id && user.role !== "admin") throw new ApiError("You do not have access to this report.", 403);
  const datasetRows = await db.select().from(datasets).where(eq(datasets.id, report.datasetId)).limit(1);
  return ok({ report, dataset: datasetRows[0] ?? null });
});

export const DELETE = handle(async (_request: Request, context: RouteContext) => {
  const user = await requireUser();
  const { id } = await context.params;
  const rows = await db.select().from(reports).where(eq(reports.id, id)).limit(1);
  const report = rows[0];
  if (!report) throw new ApiError("Report not found.", 404);
  if (report.userId !== user.id && user.role !== "admin") throw new ApiError("You do not have access to this report.", 403);
  await db.delete(reports).where(eq(reports.id, id));
  await logActivity(user.id, "report.delete", id, { title: report.title });
  return ok({ success: true });
});
