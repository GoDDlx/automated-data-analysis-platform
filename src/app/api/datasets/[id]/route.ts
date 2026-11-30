import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { datasetColumns, datasets } from "@/db/schema";
import { ApiError, handle, logActivity, ok, readJsonBody, requireUser } from "@/lib/api";
import { assertDatasetAccess, deleteDataset, loadColumnProfiles, loadLatestAnalysis, loadModelRuns, loadInsights } from "@/lib/dataset-service";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const GET = handle(async (_request: Request, context: RouteContext) => {
  const user = await requireUser();
  const { id } = await context.params;
  const dataset = await assertDatasetAccess(id, user);

  const [columns, analysis, insights, modelRuns, children] = await Promise.all([
    db.select().from(datasetColumns).where(eq(datasetColumns.datasetId, id)).orderBy(asc(datasetColumns.position)),
    loadLatestAnalysis(id),
    loadInsights(id),
    loadModelRuns(id),
    db.select().from(datasets).where(eq(datasets.parentId, id)).orderBy(asc(datasets.createdAt)),
  ]);

  const profiles = analysis ? analysis.columns : await loadColumnProfiles(id);

  return ok({
    dataset,
    columns: columns.map((c) => ({ name: c.name, position: c.position, detectedType: c.detectedType, missingCount: c.missingCount, uniqueCount: c.uniqueCount })),
    profiles,
    analysis,
    insights,
    modelRuns: modelRuns.map((run) => ({ id: run.id, task: run.task, title: run.title, metrics: run.metrics, durationMs: run.durationMs, createdAt: run.createdAt })),
    versions: children.map((child) => ({ id: child.id, name: child.name, version: child.version, rowCount: child.rowCount, createdAt: child.createdAt })),
  });
});

export const PATCH = handle(async (request: Request, context: RouteContext) => {
  const user = await requireUser();
  const { id } = await context.params;
  await assertDatasetAccess(id, user);
  const body = await readJsonBody<{ name?: string; description?: string }>(request);

  const updates: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim().length > 0) updates.name = body.name.trim().slice(0, 120);
  if (typeof body.description === "string") updates.description = body.description.trim().slice(0, 600);
  if (Object.keys(updates).length > 0) {
    await db.update(datasets).set(updates).where(eq(datasets.id, id));
    await logActivity(user.id, "dataset.update", id, { fields: Object.keys(updates) });
  }
  const rows = await db.select().from(datasets).where(eq(datasets.id, id)).limit(1);
  return ok({ dataset: rows[0] });
});

export const DELETE = handle(async (_request: Request, context: RouteContext) => {
  const user = await requireUser();
  const { id } = await context.params;
  const dataset = await assertDatasetAccess(id, user);
  if (dataset.userId !== user.id && user.role !== "admin") throw new ApiError("Only the owner can delete this dataset.", 403);
  await deleteDataset(id);
  await logActivity(user.id, "dataset.delete", id, { name: dataset.name });
  return ok({ success: true });
});
