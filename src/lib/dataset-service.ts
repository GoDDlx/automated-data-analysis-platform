import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  analysisRuns,
  datasetColumns,
  datasetRows,
  datasets,
  insights as insightsTable,
  modelRuns,
  reports,
  users,
} from "@/db/schema";
import type { TabularData } from "./parsers";
import type { ColumnProfile, DatasetProfile, Insight } from "./analytics/types";
import { newId } from "./auth";
import { ApiError } from "./api";
import { MAX_STORED_ROWS } from "./upload-limits";

export interface DatasetRecord {
  id: string;
  userId: string;
  parentId: string | null;
  version: number;
  name: string;
  fileName: string;
  fileType: string;
  sheetName: string | null;
  delimiter: string | null;
  rowCount: number;
  columnCount: number;
  sizeBytes: number;
  storedRows: number;
  truncated: boolean;
  status: string;
  description: string | null;
  analyzedAt: Date | null;
  createdAt: Date;
}

const ROW_BATCH = 400;
export const ROW_STORAGE_CAP = MAX_STORED_ROWS;

export async function assertDatasetAccess(datasetId: string, user: { id: string; role: string }): Promise<DatasetRecord> {
  const rows = await db.select().from(datasets).where(eq(datasets.id, datasetId)).limit(1);
  const dataset = rows[0] as DatasetRecord | undefined;
  if (!dataset) throw new ApiError("Dataset not found.", 404);
  if (dataset.userId !== user.id && user.role !== "admin") {
    throw new ApiError("You do not have permission to access this dataset.", 403);
  }
  return dataset;
}

export async function createDataset(input: {
  userId: string;
  data: TabularData;
  name: string;
  fileName: string;
  sizeBytes: number;
  description?: string | null;
  parentId?: string | null;
  version?: number;
}): Promise<DatasetRecord> {
  const id = newId();
  const storedRows = Math.min(input.data.records.length, ROW_STORAGE_CAP);
  const values = input.data.records.slice(0, storedRows).map((record, index) => ({
    id: newId(),
    datasetId: id,
    rowIndex: index,
    data: record as Record<string, unknown>,
  }));

  await db.insert(datasets).values({
    id,
    userId: input.userId,
    parentId: input.parentId ?? null,
    version: input.version ?? 1,
    name: input.name,
    fileName: input.fileName,
    fileType: input.data.fileType,
    sheetName: input.data.sheetName ?? null,
    delimiter: input.data.delimiter ?? null,
    rowCount: input.data.totalDataRows,
    columnCount: input.data.headers.length,
    sizeBytes: input.sizeBytes,
    storedRows,
    truncated: input.data.truncated || storedRows < input.data.records.length,
    status: "ready",
    description: input.description ?? null,
  });

  for (let i = 0; i < values.length; i += ROW_BATCH) {
    const chunk = values.slice(i, i + ROW_BATCH).map((v) => ({ datasetId: v.datasetId, rowIndex: v.rowIndex, data: v.data }));
    await db.insert(datasetRows).values(chunk);
  }

  return (await db.select().from(datasets).where(eq(datasets.id, id)).limit(1))[0] as DatasetRecord;
}

export async function loadRecords(datasetId: string, limit?: number): Promise<Record<string, string>[]> {
  const query = limit
    ? db.select().from(datasetRows).where(eq(datasetRows.datasetId, datasetId)).orderBy(asc(datasetRows.rowIndex)).limit(limit)
    : db.select().from(datasetRows).where(eq(datasetRows.datasetId, datasetId)).orderBy(asc(datasetRows.rowIndex));
  const rows = await query;
  return rows.map((row) => Object.fromEntries(Object.entries(row.data as Record<string, unknown>).map(([k, v]) => [k, v === null || v === undefined ? "" : String(v)])));
}

export async function loadRowsPage(datasetId: string, offset: number, pageSize: number): Promise<{ rows: { rowIndex: number; data: Record<string, unknown> }[]; total: number }> {
  const [rows, totalRows] = await Promise.all([
    db.select().from(datasetRows).where(eq(datasetRows.datasetId, datasetId)).orderBy(asc(datasetRows.rowIndex)).limit(pageSize).offset(offset),
    db.select({ value: count() }).from(datasetRows).where(eq(datasetRows.datasetId, datasetId)),
  ]);
  return {
    rows: rows.map((r) => ({ rowIndex: r.rowIndex, data: r.data as Record<string, unknown> })),
    total: totalRows[0]?.value ?? 0,
  };
}

export async function saveColumnProfiles(datasetId: string, columns: ColumnProfile[]): Promise<void> {
  await db.delete(datasetColumns).where(eq(datasetColumns.datasetId, datasetId));
  const values = columns.map((column) => ({
    id: newId(),
    datasetId,
    position: column.position,
    name: column.name,
    detectedType: column.kind,
    missingCount: column.missing,
    uniqueCount: column.unique,
    profile: column as unknown as Record<string, unknown>,
  }));
  for (let i = 0; i < values.length; i += 50) {
    await db.insert(datasetColumns).values(values.slice(i, i + 50));
  }
}

export async function loadColumnProfiles(datasetId: string): Promise<ColumnProfile[]> {
  const rows = await db.select().from(datasetColumns).where(eq(datasetColumns.datasetId, datasetId)).orderBy(asc(datasetColumns.position));
  return rows.map((row) => row.profile as unknown as ColumnProfile);
}

export async function persistAnalysis(input: {
  datasetId: string;
  userId: string;
  profile: DatasetProfile;
  insights: Insight[];
}): Promise<{ analysisId: string }> {
  const analysisId = newId();
  await saveColumnProfiles(input.datasetId, input.profile.columns);
  await db.delete(insightsTable).where(eq(insightsTable.datasetId, input.datasetId));

  await db.insert(analysisRuns).values({
    id: analysisId,
    datasetId: input.datasetId,
    userId: input.userId,
    kind: "profile",
    status: "success",
    rowsProcessed: input.profile.rowCount,
    durationMs: input.profile.totalDurationMs,
    timings: input.profile.timings,
    payload: input.profile as unknown as Record<string, unknown>,
  });

  const insightRows = input.insights.map((insight) => ({
    id: newId(),
    datasetId: input.datasetId,
    category: insight.category,
    severity: insight.severity,
    title: insight.title,
    detail: insight.detail,
    confidence: insight.confidence,
    metric: (insight.metric ?? null) as Record<string, unknown> | null,
  }));
  if (insightRows.length > 0) await db.insert(insightsTable).values(insightRows);

  await db.update(datasets).set({ status: "analysed", analyzedAt: new Date() }).where(eq(datasets.id, input.datasetId));
  return { analysisId };
}

export async function loadLatestAnalysis(datasetId: string): Promise<DatasetProfile | null> {
  const rows = await db
    .select()
    .from(analysisRuns)
    .where(and(eq(analysisRuns.datasetId, datasetId), eq(analysisRuns.kind, "profile")))
    .orderBy(desc(analysisRuns.createdAt))
    .limit(1);
  return (rows[0]?.payload as unknown as DatasetProfile) ?? null;
}

export async function loadAnalysisHistory(datasetId: string) {
  return db
    .select({ id: analysisRuns.id, createdAt: analysisRuns.createdAt, durationMs: analysisRuns.durationMs, rowsProcessed: analysisRuns.rowsProcessed, timings: analysisRuns.timings })
    .from(analysisRuns)
    .where(and(eq(analysisRuns.datasetId, datasetId), eq(analysisRuns.kind, "profile")))
    .orderBy(desc(analysisRuns.createdAt))
    .limit(10);
}

export async function loadInsights(datasetId: string): Promise<Insight[]> {
  const rows = await db.select().from(insightsTable).where(eq(insightsTable.datasetId, datasetId)).orderBy(desc(insightsTable.createdAt));
  return rows.map((row) => ({
    id: row.id,
    category: row.category as Insight["category"],
    severity: row.severity as Insight["severity"],
    title: row.title,
    detail: row.detail,
    confidence: row.confidence,
    metric: (row.metric ?? undefined) as Record<string, unknown> | undefined,
  }));
}

export async function saveModelRun(input: {
  datasetId: string;
  userId: string;
  task: string;
  title: string;
  config: Record<string, unknown>;
  metrics: Record<string, unknown>;
  payload: Record<string, unknown>;
  durationMs: number;
}): Promise<string> {
  const id = newId();
  await db.insert(modelRuns).values({
    id,
    datasetId: input.datasetId,
    userId: input.userId,
    task: input.task,
    title: input.title,
    config: input.config,
    metrics: input.metrics,
    payload: input.payload,
    durationMs: input.durationMs,
  });
  return id;
}

export async function loadModelRuns(datasetId: string) {
  return db.select().from(modelRuns).where(eq(modelRuns.datasetId, datasetId)).orderBy(desc(modelRuns.createdAt)).limit(25);
}

export async function listDatasets(userId: string, options: { all?: boolean } = {}): Promise<DatasetRecord[]> {
  const rows = options.all ? await db.select().from(datasets).orderBy(desc(datasets.createdAt)) : await db.select().from(datasets).where(eq(datasets.userId, userId)).orderBy(desc(datasets.createdAt));
  return rows as DatasetRecord[];
}

export async function deleteDataset(datasetId: string): Promise<void> {
  await db.delete(datasets).where(eq(datasets.id, datasetId));
}

export interface DashboardStats {
  totalDatasets: number;
  totalRows: number;
  totalColumns: number;
  totalInsights: number;
  totalModelRuns: number;
  totalReports: number;
  avgQuality: number;
  storageBytes: number;
  missingCells: number;
  duplicateRows: number;
  recentActivity: { id: string; action: string; entity: string | null; createdAt: Date }[];
}

export async function dashboardStats(userId: string, isAdmin: boolean): Promise<DashboardStats> {
  const datasetRows = isAdmin
    ? await db.select().from(datasets)
    : await db.select().from(datasets).where(eq(datasets.userId, userId));
  const ids = datasetRows.map((d) => d.id);

  const [insightCount, modelCount, reportCount, activity, analyses] = await Promise.all([
    ids.length > 0 ? db.select({ value: count() }).from(insightsTable).where(inArray(insightsTable.datasetId, ids)) : Promise.resolve([{ value: 0 }]),
    ids.length > 0 ? db.select({ value: count() }).from(modelRuns).where(inArray(modelRuns.datasetId, ids)) : Promise.resolve([{ value: 0 }]),
    db.select({ value: count() }).from(reports).where(eq(reports.userId, userId)),
    db.select().from(activityLogs).where(eq(activityLogs.userId, userId)).orderBy(desc(activityLogs.createdAt)).limit(8),
    ids.length > 0
      ? db
          .select({ datasetId: analysisRuns.datasetId, payload: analysisRuns.payload, createdAt: analysisRuns.createdAt })
          .from(analysisRuns)
          .where(and(inArray(analysisRuns.datasetId, ids), eq(analysisRuns.kind, "profile")))
          .orderBy(desc(analysisRuns.createdAt))
      : Promise.resolve([] as { datasetId: string; payload: unknown; createdAt: Date }[]),
  ]);

  // analyses are ordered newest-first, so the first hit per dataset is its latest profile
  const latestPerDataset = new Map<string, DatasetProfile>();
  for (const analysis of analyses) {
    if (latestPerDataset.has(analysis.datasetId)) continue;
    const payload = analysis.payload as unknown as DatasetProfile | null;
    if (payload) latestPerDataset.set(analysis.datasetId, payload);
  }

  const qualityValues = [...latestPerDataset.values()].map((p) => p.quality?.overall ?? 0).filter((v) => v > 0);
  const missing = [...latestPerDataset.values()].reduce((acc, p) => acc + (p.missingCells ?? 0), 0);
  const duplicates = [...latestPerDataset.values()].reduce((acc, p) => acc + (p.duplicate?.duplicateRowCount ?? 0), 0);

  const totals = await db
    .select({ rows: sql<number>`coalesce(sum(${datasets.rowCount}),0)::int`, bytes: sql<number>`coalesce(sum(${datasets.sizeBytes}),0)::int`, columns: sql<number>`coalesce(sum(${datasets.columnCount}),0)::int` })
    .from(datasets)
    .where(isAdmin ? sql`true` : eq(datasets.userId, userId));

  return {
    totalDatasets: datasetRows.length,
    totalRows: totals[0]?.rows ?? 0,
    totalColumns: totals[0]?.columns ?? 0,
    totalInsights: insightCount[0]?.value ?? 0,
    totalModelRuns: modelCount[0]?.value ?? 0,
    totalReports: reportCount[0]?.value ?? 0,
    avgQuality: qualityValues.length > 0 ? Math.round((qualityValues.reduce((a, b) => a + b, 0) / qualityValues.length) * 10) / 10 : 0,
    storageBytes: totals[0]?.bytes ?? 0,
    missingCells: missing,
    duplicateRows: duplicates,
    recentActivity: activity.map((a) => ({ id: a.id, action: a.action, entity: a.entity, createdAt: a.createdAt })),
  };
}

export async function countUsers(): Promise<number> {
  const rows = await db.select({ value: count() }).from(users);
  return rows[0]?.value ?? 0;
}
