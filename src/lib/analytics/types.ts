/** Shared type vocabulary for the analytics engine. */

export type ColumnKind = "numeric" | "categorical" | "boolean" | "datetime" | "text" | "identifier";

export interface HistogramBin {
  label: string;
  binStart: number;
  binEnd: number;
  count: number;
  density: number;
}

export interface NumericStats {
  count: number;
  min: number;
  max: number;
  sum: number;
  mean: number;
  median: number;
  mode: number | null;
  modes: number[];
  range: number;
  variance: number;
  stdDev: number;
  stdErr: number;
  cv: number;
  skewness: number;
  kurtosis: number;
  q1: number;
  q3: number;
  iqr: number;
  p5: number;
  p95: number;
  mad: number;
  iqrOutlierCount: number;
  iqrOutlierPct: number;
  zScoreOutlierCount: number;
  madOutlierCount: number;
  iqrLowerFence: number;
  iqrUpperFence: number;
  histogram: HistogramBin[];
  binMethod: string;
  outliers: { rowIndex: number; value: number; zScore: number; method: string }[];
}

export interface CategoryEntry {
  value: string;
  count: number;
  pct: number;
}

export interface CategoryStats {
  cardinality: number;
  categories: CategoryEntry[];
  entropy: number;
  normalisedEntropy: number;
  gini: number;
  topShare: number;
  topValue: string | null;
  rareValueCount: number;
}

export interface DatetimeStats {
  min: string;
  max: string;
  spanDays: number;
  granularity: "second" | "minute" | "hour" | "day" | "month" | "year";
  monotonic: boolean;
  series: { label: string; count: number }[];
}

export interface ColumnProfile {
  name: string;
  position: number;
  kind: ColumnKind;
  rawType: string;
  count: number;
  missing: number;
  missingPct: number;
  unique: number;
  uniquePct: number;
  completeness: number;
  invalidCount: number;
  samples: string[];
  warnings: string[];
  numeric?: NumericStats;
  categorical?: CategoryStats;
  datetime?: DatetimeStats;
}

export interface CorrelationPair {
  x: string;
  y: string;
  pearson: number;
  spearman: number;
  strength: string;
  direction: string;
  n: number;
}

export interface CorrelationResult {
  columns: string[];
  matrix: number[][];
  pairs: CorrelationPair[];
  method: string;
}

export interface DuplicateReport {
  duplicateRowCount: number;
  duplicateGroups: number;
  duplicatePct: number;
  firstIndexes: number[];
  keyColumns: string[];
  nearDuplicates: number;
}

export interface QualityScore {
  overall: number;
  completeness: number;
  uniqueness: number;
  validity: number;
  consistency: number;
  balance: number;
  breakdown: { label: string; score: number; detail: string }[];
}

export interface DatasetProfile {
  rowCount: number;
  columnCount: number;
  columns: ColumnProfile[];
  numericColumns: string[];
  categoricalColumns: string[];
  datetimeColumns: string[];
  booleanColumns: string[];
  duplicate: DuplicateReport;
  missingCells: number;
  missingPct: number;
  completeness: number;
  correlation: CorrelationResult;
  quality: QualityScore;
  memoryFootprintKb: number;
  timings: Record<string, number>;
  totalDurationMs: number;
}

export interface Insight {
  id: string;
  category:
    | "quality"
    | "distribution"
    | "correlation"
    | "trend"
    | "outlier"
    | "category"
    | "structure"
    | "prediction";
  severity: "info" | "positive" | "warning" | "critical";
  title: string;
  detail: string;
  confidence: number;
  metric?: Record<string, unknown>;
  chart?: {
    type: "bar" | "line" | "pie" | "scatter" | "histogram";
    title: string;
    x: string;
    y: string;
    data: { x: string | number; y: number }[];
  };
}

export interface RegressionPoint {
  x: number;
  y: number;
  predicted: number;
  residual: number;
  rowIndex: number;
}

export interface RegressionResult {
  slope: number;
  intercept: number;
  equation: string;
  r: number;
  r2: number;
  adjR2: number;
  rmse: number;
  mae: number;
  mape: number;
  n: number;
  xColumn: string;
  yColumn: string;
  xMean: number;
  yMean: number;
  sst: number;
  sse: number;
  ssr: number;
  points: RegressionPoint[];
  line: { x: number; predicted: number }[];
  prediction: { input: number; output: number } | null;
  anova: { source: string; df: number; sumSquares: number; meanSquare: number; f: number }[];
}

export interface ClusterResult {
  k: number;
  columns: string[];
  iterations: number;
  inertia: number;
  silhouette: number;
  calinskiHarabasz: number;
  daviesBouldin: number;
  centroids: Record<string, number>[];
  clusters: { id: number; size: number; pct: number; centroid: Record<string, number>; members: number[] }[];
  points: { rowIndex: number; cluster: number; x: number; y: number; label: string; features: Record<string, number> }[];
  elbow: { k: number; inertia: number; silhouette: number }[];
  scaledColumns: string[];
}

export interface ClassificationResult {
  target: string;
  features: string[];
  algorithm: string;
  trainSize: number;
  testSize: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  balancedAccuracy: number;
  baselineAccuracy: number;
  classes: string[];
  confusionMatrix: { actual: string; predicted: string; count: number }[];
  perClass: { label: string; support: number; precision: number; recall: number; f1: number }[];
  featureImportance: { feature: string; score: number }[];
  predictions: { rowIndex: number; actual: string; predicted: string; probability: number; correct: boolean }[];
  prior: Record<string, number>;
}

export interface ForecastResult {
  column: string;
  method: string;
  horizon: number;
  alpha: number;
  seasonalWindow: number;
  history: { index: number; label: string; actual: number; fitted: number }[];
  forecast: { index: number; label: string; predicted: number; lower: number; upper: number }[];
  mape: number;
  rmse: number;
  trendSlope: number;
  trendDirection: "increasing" | "decreasing" | "flat";
  trendStrength: number;
  mannKendallS: number;
  mannKendallZ: number;
  significant: boolean;
}

export interface CleaningIssue {
  type: "missing" | "duplicate" | "outlier" | "type" | "whitespace" | "constant";
  column?: string;
  count: number;
  pct: number;
  severity: "low" | "medium" | "high";
  recommendation: string;
  affectedRows?: number[];
}

export interface CleaningReport {
  issues: CleaningIssue[];
  rowsBefore: number;
  rowsAfter: number;
  actions: string[];
  issueScore: number;
}
