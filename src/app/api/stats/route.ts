import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { datasets, insights as insightsTable } from "@/db/schema";
import { handle, ok, requireUser } from "@/lib/api";
import { dashboardStats } from "@/lib/dataset-service";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const user = await requireUser();
  const stats = await dashboardStats(user.id, user.role === "admin");
  const recent = await db.select().from(datasets).where(eq(datasets.userId, user.id)).orderBy(desc(datasets.createdAt)).limit(6);
  const recentIds = recent.map((d) => d.id);
  const filtered =
    recentIds.length > 0
      ? await db
          .select({ id: insightsTable.id, title: insightsTable.title, severity: insightsTable.severity, category: insightsTable.category, datasetId: insightsTable.datasetId, confidence: insightsTable.confidence })
          .from(insightsTable)
          .where(inArray(insightsTable.datasetId, recentIds))
          .orderBy(desc(insightsTable.confidence))
          .limit(8)
      : [];

  return ok({
    stats,
    recentDatasets: recent.map((d) => ({
      id: d.id,
      name: d.name,
      fileName: d.fileName,
      rowCount: d.rowCount,
      columnCount: d.columnCount,
      status: d.status,
      fileType: d.fileType,
      createdAt: d.createdAt,
      analyzedAt: d.analyzedAt,
    })),
    topInsights: filtered.map((i) => ({ ...i, datasetName: recent.find((d) => d.id === i.datasetId)?.name ?? "" })),
  });
});
