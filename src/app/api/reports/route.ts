import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { datasets, reports } from "@/db/schema";
import { ApiError, handle, logActivity, ok, readJsonBody, requireUser } from "@/lib/api";
import { assertDatasetAccess, loadInsights, loadLatestAnalysis, loadModelRuns } from "@/lib/dataset-service";
import { newId } from "@/lib/auth";
import { describeColumn } from "@/lib/analytics/insights";
import type { DatasetProfile } from "@/lib/analytics/types";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const user = await requireUser();
  const rows = await db.select().from(reports).where(eq(reports.userId, user.id)).orderBy(desc(reports.createdAt));
  const datasetRows = await db.select().from(datasets);
  const byId = new Map(datasetRows.map((d) => [d.id, d]));
  return ok({
    reports: rows.map((report) => ({
      id: report.id,
      title: report.title,
      summary: report.summary,
      createdAt: report.createdAt,
      datasetId: report.datasetId,
      datasetName: byId.get(report.datasetId)?.name ?? "Deleted dataset",
    })),
  });
});

interface ReportBody {
  datasetId?: string;
  title?: string;
  notes?: string;
}

/**
 * Assembles a professional analysis report from everything already computed:
 * dataset metadata, quality audit, descriptive statistics, chart specifications,
 * algorithm runs, ranked findings and the pipeline performance evaluation.
 */
export const POST = handle(async (request: Request) => {
  const user = await requireUser();
  const body = await readJsonBody<ReportBody>(request);
  if (!body.datasetId) throw new ApiError("A datasetId is required to build a report.", 422);

  const dataset = await assertDatasetAccess(body.datasetId, user);
  const analysis = await loadLatestAnalysis(body.datasetId);
  if (!analysis) throw new ApiError("Run the automated analysis before generating a report.", 409);
  const [insights, modelRuns] = await Promise.all([loadInsights(body.datasetId), loadModelRuns(body.datasetId)]);

  const sections = buildSections(dataset, analysis, insights, modelRuns, body.notes ?? "");
  const summary = buildSummary(dataset, analysis, insights);

  const id = newId();
  await db.insert(reports).values({
    id,
    datasetId: dataset.id,
    userId: user.id,
    title: body.title?.trim() || `Analysis Report — ${dataset.name}`,
    summary,
    sections: sections as unknown as Record<string, unknown>,
  });
  await logActivity(user.id, "report.generate", id, { datasetId: dataset.id });

  return ok({ id, title: body.title?.trim() || `Analysis Report — ${dataset.name}`, summary, sections }, { status: 201 });
});

function buildSummary(dataset: { name: string; rowCount: number; columnCount: number }, analysis: DatasetProfile, insights: { title: string; severity: string }[]): string {
  const critical = insights.filter((i) => i.severity === "critical" || i.severity === "warning").length;
  return `${dataset.name} contains ${dataset.rowCount.toLocaleString()} records across ${dataset.columnCount} columns. The composite data-quality score is ${analysis.quality.overall.toFixed(1)}/100 with ${(analysis.completeness * 100).toFixed(1)}% cell completeness and ${analysis.duplicate.duplicateRowCount} duplicate record(s). The insight engine produced ${insights.length} findings, ${critical} of which need attention before the results are published.`;
}

interface DatasetRecordLike {
  name: string;
  fileName: string;
  fileType: string;
  rowCount: number;
  columnCount: number;
  sizeBytes: number;
  createdAt: Date;
  analyzedAt: Date | null;
  version: number;
}

function buildSections(
  dataset: DatasetRecordLike,
  analysis: DatasetProfile,
  insights: Awaited<ReturnType<typeof loadInsights>>,
  modelRuns: Awaited<ReturnType<typeof loadModelRuns>>,
  notes: string,
) {
  return {
    generatedAt: new Date().toISOString(),
    notes,
    datasetInfo: {
      name: dataset.name,
      fileName: dataset.fileName,
      fileType: dataset.fileType,
      rows: dataset.rowCount,
      columns: dataset.columnCount,
      sizeBytes: dataset.sizeBytes,
      createdAt: dataset.createdAt,
      analyzedAt: dataset.analyzedAt,
      version: dataset.version,
    },
    quality: {
      score: analysis.quality.overall,
      breakdown: analysis.quality.breakdown,
      missingCells: analysis.missingCells,
      missingPct: analysis.missingPct,
      duplicates: analysis.duplicate,
      columnsWithMissing: analysis.columns
        .filter((c) => c.missing > 0)
        .map((c) => ({ column: c.name, missing: c.missing, pct: c.missingPct, recommendation: c.missingPct > 0.6 ? "drop" : c.kind === "numeric" ? "median imputation" : "mode imputation" })),
    },
    statistics: analysis.columns.map((column) => ({
      column: column.name,
      type: column.kind,
      completeness: column.completeness,
      unique: column.unique,
      summary: describeColumn(column),
      numeric: column.numeric
        ? {
            mean: column.numeric.mean,
            median: column.numeric.median,
            mode: column.numeric.mode,
            stdDev: column.numeric.stdDev,
            variance: column.numeric.variance,
            min: column.numeric.min,
            max: column.numeric.max,
            q1: column.numeric.q1,
            q3: column.numeric.q3,
            iqr: column.numeric.iqr,
            skewness: column.numeric.skewness,
            kurtosis: column.numeric.kurtosis,
            cv: column.numeric.cv,
            outliers: column.numeric.iqrOutlierCount,
          }
        : null,
      categorical: column.categorical
        ? {
            cardinality: column.categorical.cardinality,
            entropy: column.categorical.entropy,
            gini: column.categorical.gini,
            top: column.categorical.categories.slice(0, 8),
          }
        : null,
      warnings: column.warnings,
    })),
    correlations: {
      columns: analysis.correlation.columns,
      matrix: analysis.correlation.matrix,
      topPairs: analysis.correlation.pairs.slice(0, 10),
    },
    visualisations: buildChartSpecs(analysis),
    algorithms: modelRuns.map((run) => ({
      task: run.task,
      title: run.title,
      metrics: run.metrics,
      createdAt: run.createdAt,
      durationMs: run.durationMs,
    })),
    findings: insights.map((insight) => ({
      category: insight.category,
      severity: insight.severity,
      title: insight.title,
      detail: insight.detail,
      confidence: insight.confidence,
    })),
    performance: {
      rowsProcessed: analysis.rowCount,
      totalDurationMs: analysis.totalDurationMs,
      timings: analysis.timings,
      throughputRowsPerSecond: analysis.totalDurationMs > 0 ? Math.round((analysis.rowCount / analysis.totalDurationMs) * 1000) : 0,
      memoryFootprintKb: analysis.memoryFootprintKb,
      modelRuns: modelRuns.map((run) => ({ task: run.task, durationMs: run.durationMs })),
    },
  };
}

/** Chart specifications so the report renders the same visuals as the workspace. */
function buildChartSpecs(analysis: DatasetProfile) {
  const specs: Record<string, unknown>[] = [];
  const numeric = analysis.columns.filter((c) => c.numeric);
  for (const column of numeric.slice(0, 4)) {
    if (!column.numeric) continue;
    specs.push({
      type: "histogram",
      title: `Distribution of ${column.name}`,
      x: "value",
      y: "frequency",
      data: column.numeric.histogram.map((bin) => ({ x: bin.label, y: bin.count })),
    });
  }
  for (const column of analysis.columns.filter((c) => c.categorical && c.categorical.cardinality >= 2 && c.categorical.cardinality <= 12).slice(0, 3)) {
    if (!column.categorical) continue;
    specs.push({
      type: column.categorical.cardinality <= 6 ? "pie" : "bar",
      title: `Composition of ${column.name}`,
      x: column.name,
      y: "count",
      data: column.categorical.categories.slice(0, 8).map((c) => ({ x: c.value, y: c.count })),
    });
  }
  const timeColumn = analysis.columns.find((c) => c.datetime && c.datetime.series.length > 1);
  if (timeColumn?.datetime) {
    specs.push({
      type: "line",
      title: `Record volume over ${timeColumn.name}`,
      x: timeColumn.name,
      y: "records",
      data: timeColumn.datetime.series.slice(-90).map((s) => ({ x: s.label, y: s.count })),
    });
  }
  const pair = analysis.correlation.pairs[0];
  if (pair) {
    specs.push({
      type: "scatter",
      title: `${pair.x} vs ${pair.y}`,
      x: pair.x,
      y: pair.y,
      r: pair.pearson,
      data: [],
    });
  }
  return specs;
}
