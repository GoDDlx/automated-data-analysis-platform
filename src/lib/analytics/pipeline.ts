import type { TabularData } from "../parsers";
import { isMissingToken } from "./coerce";
import { correlationMatrix } from "./correlation";
import { profileColumn, coerceTable } from "./profile";
import { detectFormattingIssues, findDuplicates, missingMatrix } from "./quality";
import type { ColumnProfile, DatasetProfile, QualityScore } from "./types";

/** High-resolution timer used to record per-stage cost for the performance report. */
function now(): number {
  return performance.now();
}

export interface PipelineOptions {
  correlationLimit?: number;
}

/**
 * The full profiling pipeline. Every stage is timed so the platform can publish
 * an honest performance evaluation (rows/second per stage) rather than a single
 * opaque duration.
 *
 *   stage 1  ingest        – raw grid already parsed by the CSV/XLSX reader
 *   stage 2  columnProfile – type detection + descriptive statistics
 *   stage 3  duplicates    – hashed exact / near-duplicate detection
 *   stage 4  missingness   – per-column and per-pattern missing matrix
 *   stage 5  correlation   – pairwise Pearson + Spearman on numeric columns
 *   stage 6  qualityScore  – weighted composite data-quality score
 */
export function profileDataset(data: TabularData, options: PipelineOptions = {}): DatasetProfile {
  const timings: Record<string, number> = {};
  const start = now();

  const rowCount = data.records.length;
  const headers = data.headers;

  const t0 = now();
  const columns: ColumnProfile[] = headers.map((header, index) =>
    profileColumn(header, index, data.records.map((record) => record[header] ?? ""), rowCount),
  );
  timings.columnProfile = round(now() - t0);

  const t1 = now();
  const duplicate = findDuplicates(data.records, headers);
  timings.duplicates = round(now() - t1);

  const t2 = now();
  const matrix = missingMatrix(data.records, headers);
  timings.missingness = round(now() - t2);

  const t3 = now();
  const { numeric } = coerceTable(data.records, columns);
  const numericColumns = Object.keys(numeric).filter((name) => {
    const column = columns.find((c) => c.name === name);
    return column?.kind === "numeric" && (numeric[name]?.filter((v) => v !== null).length ?? 0) >= 3;
  });
  const limited = numericColumns.slice(0, options.correlationLimit ?? 25);
  const series: Record<string, number[]> = {};
  for (const name of limited) {
    series[name] = (numeric[name] ?? []).map((v) => (v === null ? Number.NaN : v));
  }
  const correlation = correlationMatrix(series);
  timings.correlation = round(now() - t3);

  const t4 = now();
  const quality = computeQualityScore({ columns, rowCount, duplicate, matrix, data, headers });
  timings.qualityScore = round(now() - t4);

  const missingCells = matrix.cells.reduce((acc, cell) => acc + cell.missing, 0);
  const totalCells = rowCount * headers.length;

  timings.total = round(now() - start);

  return {
    rowCount,
    columnCount: headers.length,
    columns,
    numericColumns,
    categoricalColumns: columns.filter((c) => c.kind === "categorical" || c.kind === "boolean").map((c) => c.name),
    datetimeColumns: columns.filter((c) => c.kind === "datetime").map((c) => c.name),
    booleanColumns: columns.filter((c) => c.kind === "boolean").map((c) => c.name),
    duplicate,
    missingCells,
    missingPct: totalCells > 0 ? missingCells / totalCells : 0,
    completeness: totalCells > 0 ? 1 - missingCells / totalCells : 1,
    correlation,
    quality,
    memoryFootprintKb: Math.round((approxBytes(data) / 1024) * 100) / 100,
    timings,
    totalDurationMs: Math.round(now() - start),
  };
}

function approxBytes(data: TabularData): number {
  let bytes = 0;
  for (const record of data.records) {
    for (const header of data.headers) bytes += String(record[header] ?? "").length + 4;
  }
  return bytes;
}

interface QualityInput {
  columns: ColumnProfile[];
  rowCount: number;
  duplicate: DatasetProfile["duplicate"];
  matrix: { cells: { column: string; missing: number; pct: number }[] };
  data: TabularData;
  headers: string[];
}

/**
 * Composite data-quality score (0–100) built from the five classic dimensions of
 * data quality plus a distribution-balance term:
 *
 *   completeness  25%  – share of populated cells
 *   uniqueness    20%  – 1 − duplicate rate
 *   validity      20%  – share of cells that parse as their detected type
 *   consistency   15%  – free of casing/whitespace drift in categorical columns
 *   balance       10%  – not dominated by outliers or a single constant value
 *   availability  10%  – share of columns usable for analysis (≥50% populated)
 */
function computeQualityScore(input: QualityInput): QualityScore {
  const totalCells = Math.max(1, input.rowCount * input.headers.length);

  const completeness = 1 - input.matrix.cells.reduce((acc, c) => acc + c.missing, 0) / totalCells;
  const uniqueness = 1 - Math.min(1, input.duplicate.duplicatePct);
  const invalidCells = input.columns.reduce((acc, c) => acc + c.invalidCount, 0);
  const validity = 1 - invalidCells / totalCells;

  let formattingIssues = 0;
  for (const column of input.columns) {
    if (column.kind !== "categorical" && column.kind !== "text") continue;
    const sample = input.data.records.slice(0, 2000).map((r) => String(r[column.name] ?? ""));
    const issues = detectFormattingIssues(sample);
    formattingIssues += issues.whitespace + issues.caseVariants;
  }
  const consistency = Math.max(0, 1 - formattingIssues / Math.max(1, input.rowCount));

  const outlierCells = input.columns.reduce((acc, c) => acc + (c.numeric?.iqrOutlierCount ?? 0), 0);
  const constantColumns = input.columns.filter((c) => c.unique <= 1 && c.count > 1).length;
  const balance = Math.max(0, 1 - (outlierCells + constantColumns * Math.max(1, input.rowCount * 0.25)) / totalCells);
  const usableColumns = input.columns.filter((c) => c.completeness >= 0.5).length;
  const availability = input.columns.length > 0 ? usableColumns / input.columns.length : 0;

  const weights = [
    { label: "Completeness", score: clamp01(completeness), weight: 0.25 },
    { label: "Uniqueness", score: clamp01(uniqueness), weight: 0.2 },
    { label: "Validity", score: clamp01(validity), weight: 0.2 },
    { label: "Consistency", score: clamp01(consistency), weight: 0.15 },
    { label: "Balance", score: clamp01(balance), weight: 0.1 },
    { label: "Availability", score: clamp01(availability), weight: 0.1 },
  ];
  const overall = weights.reduce((acc, w) => acc + w.score * w.weight, 0) * 100;

  return {
    overall: Math.round(overall * 10) / 10,
    completeness: clamp01(completeness),
    uniqueness: clamp01(uniqueness),
    validity: clamp01(validity),
    consistency: clamp01(consistency),
    balance: clamp01(balance),
    breakdown: weights.map((w) => ({
      label: w.label,
      score: Math.round(w.score * 1000) / 10,
      detail: describeDimension(w.label, w.score),
    })),
  };
}

function describeDimension(label: string, score: number): string {
  const level = score > 0.95 ? "excellent" : score > 0.85 ? "good" : score > 0.7 ? "fair" : "poor";
  const explanations: Record<string, string> = {
    Completeness: "Share of cells that actually contain a value.",
    Uniqueness: "Freedom from repeated (duplicate) records.",
    Validity: "Share of cells that parse correctly as their detected data type.",
    Consistency: "Absence of casing/whitespace drift inside categorical columns.",
    Balance: "Distribution not dominated by extreme outliers or constant columns.",
    Availability: "Share of columns populated enough (≥50%) to be analysed.",
  };
  return `${explanations[label] ?? ""} Rated ${level}.`;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export { isMissingToken };
