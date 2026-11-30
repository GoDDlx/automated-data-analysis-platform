import { handle, logActivity, ok, readJsonBody, requireUser, ApiError } from "@/lib/api";
import { assertDatasetAccess, loadColumnProfiles, loadLatestAnalysis, loadRecords, saveModelRun } from "@/lib/dataset-service";
import { coerceTable } from "@/lib/analytics/profile";
import { detectOutliers, type OutlierMethod } from "@/lib/analytics/outliers";
import { simpleLinearRegression, multipleLinearRegression } from "@/lib/analytics/regression";
import { runClustering } from "@/lib/analytics/clustering";
import { runClassification, type ClassificationSample } from "@/lib/analytics/classification";
import { forecast, type ForecastOptions } from "@/lib/analytics/forecast";
import { correlationMatrix } from "@/lib/analytics/correlation";
import { mean } from "@/lib/analytics/stats";
import { isMissingToken, parseNumeric } from "@/lib/analytics/coerce";
import type { ColumnProfile } from "@/lib/analytics/types";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface ModelBody {
  task: "regression" | "multiple-regression" | "clustering" | "classification" | "forecast" | "correlation" | "outliers";
  x?: string;
  y?: string;
  predictX?: number;
  features?: string[];
  target?: string;
  columns?: string[];
  k?: number;
  column?: string;
  method?: ForecastOptions["method"];
  horizon?: number;
  outlierMethod?: OutlierMethod;
  groupBy?: string;
}

/** Aligns several numeric columns, keeping only rows that are complete across all of them. */
function alignedMatrix(records: Record<string, string>[], columns: ColumnProfile[], names: string[]): { matrix: number[][]; rowIndices: number[]; used: string[] } {
  const { numeric } = coerceTable(records, columns);
  const used = names.filter((name) => numeric[name]);
  if (used.length === 0) return { matrix: [], rowIndices: [], used: [] };
  const matrix: number[][] = [];
  const rowIndices: number[] = [];
  for (let i = 0; i < records.length; i += 1) {
    const row: number[] = [];
    let complete = true;
    for (const name of used) {
      const value = numeric[name]?.[i];
      if (value === null || value === undefined || !Number.isFinite(value)) {
        complete = false;
        break;
      }
      row.push(value);
    }
    if (complete) {
      matrix.push(row);
      rowIndices.push(i);
    }
  }
  return { matrix, rowIndices, used };
}

export const POST = handle(async (request: Request, context: RouteContext) => {
  const user = await requireUser();
  const { id } = await context.params;
  await assertDatasetAccess(id, user);
  const body = await readJsonBody<ModelBody>(request);

  const records = await loadRecords(id);
  if (records.length === 0) throw new ApiError("Dataset has no stored rows.", 409);
  const analysis = await loadLatestAnalysis(id);
  const columns = analysis?.columns ?? (await loadColumnProfiles(id));
  if (columns.length === 0) throw new ApiError("Run the automated analysis before using the algorithms.", 409);

  const started = performance.now();
  let title = "";
  let metrics: Record<string, unknown> = {};
  let payload: Record<string, unknown> = {};
  let config: Record<string, unknown> = { ...body };

  switch (body.task) {
    case "regression": {
      const { x, y } = requireColumns(body.x, body.y);
      assertNumeric(columns, x);
      assertNumeric(columns, y);
      const pairs: { x: number; y: number; rowIndex: number }[] = [];
      records.forEach((record, index) => {
        const xv = parseNumeric(record[x]);
        const yv = parseNumeric(record[y]);
        if (xv !== null && yv !== null) pairs.push({ x: xv, y: yv, rowIndex: index });
      });
      if (pairs.length < 5) throw new ApiError(`Only ${pairs.length} complete (${x}, ${y}) pairs — at least 5 are required.`, 422);
      const result = simpleLinearRegression(x, y, pairs);
      if (typeof body.predictX === "number" && Number.isFinite(body.predictX)) {
        result.prediction = { input: body.predictX, output: result.intercept + result.slope * body.predictX };
      }
      title = `Linear regression: ${y} ~ ${x}`;
      metrics = { r2: result.r2, adjR2: result.adjR2, rmse: result.rmse, mae: result.mae, mape: result.mape, n: result.n, slope: result.slope, intercept: result.intercept };
      payload = result as unknown as Record<string, unknown>;
      break;
    }

    case "multiple-regression": {
      const target = body.y ?? body.target;
      const features = body.features ?? [];
      if (!target) throw new ApiError("Choose a target column.", 422);
      if (features.length < 2) throw new ApiError("Multiple regression needs at least two predictor columns.", 422);
      assertNumeric(columns, target);
      features.forEach((f) => assertNumeric(columns, f));
      const { matrix, rowIndices } = alignedMatrix(records, columns, [...features, target]);
      if (matrix.length < features.length + 5) throw new ApiError("Not enough complete rows to fit the model.", 422);
      const X = matrix.map((row) => row.slice(0, features.length));
      const yv = matrix.map((row) => row[row.length - 1]);
      const result = multipleLinearRegression(features, X, yv);
      if (!result) throw new ApiError("The design matrix is singular — remove collinear predictors.", 422);
      title = `Multiple regression: ${target} ~ ${features.join(" + ")}`;
      metrics = { r2: result.r2, adjR2: result.adjR2, rmse: result.rmse, n: result.n, features: result.features, conditionNumber: result.conditionNumber };
      payload = {
        ...result,
        rows: rowIndices.slice(0, 400).map((rowIndex, i) => ({ rowIndex, actual: yv[i], predicted: result.intercept + X[i].reduce((acc, v, j) => acc + v * result.coefficients[j], 0) })),
      };
      break;
    }

    case "clustering": {
      const selected = body.columns ?? [];
      if (selected.length < 2) throw new ApiError("Select at least two numeric columns to cluster on.", 422);
      selected.forEach((c) => assertNumeric(columns, c));
      const k = Math.max(2, Math.min(10, body.k ?? 3));
      const { matrix, rowIndices, used } = alignedMatrix(records, columns, selected);
      if (matrix.length < k * 3) throw new ApiError(`Only ${matrix.length} complete rows — k-means with k=${k} needs at least ${k * 3}.`, 422);
      const result = runClustering({ columns: used, matrix, rowIndices, k, seed: 42 });
      title = `k-means clustering (k=${result.k}) on ${used.join(", ")}`;
      metrics = {
        k: result.k,
        silhouette: result.silhouette,
        calinskiHarabasz: result.calinskiHarabasz,
        daviesBouldin: result.daviesBouldin,
        inertia: result.inertia,
        iterations: result.iterations,
        n: matrix.length,
        columns: used,
      };
      payload = result as unknown as Record<string, unknown>;
      break;
    }

    case "classification": {
      const target = body.target ?? body.y;
      if (!target) throw new ApiError("Choose a categorical target column to predict.", 422);
      const targetColumn = columns.find((c) => c.name === target);
      if (!targetColumn) throw new ApiError(`Column "${target}" does not exist.`, 404);
      if (targetColumn.kind !== "categorical" && targetColumn.kind !== "boolean") {
        throw new ApiError(`"${target}" is ${targetColumn.kind}; the classifier needs a categorical target (2–20 classes).`, 422);
      }
      const requestedFeatures = body.features ?? [];
      const numericFeatures = requestedFeatures.length > 0
        ? requestedFeatures.filter((f) => columns.find((c) => c.name === f)?.kind === "numeric")
        : columns.filter((c) => c.kind === "numeric" && c.name !== target).map((c) => c.name).slice(0, 8);
      const categoricalFeatures = requestedFeatures.length > 0
        ? requestedFeatures.filter((f) => {
            const column = columns.find((c) => c.name === f);
            return column && (column.kind === "categorical" || column.kind === "boolean") && f !== target && (column.categorical?.cardinality ?? 99) <= 40;
          })
        : columns
            .filter((c) => (c.kind === "categorical" || c.kind === "boolean") && c.name !== target && (c.categorical?.cardinality ?? 99) <= 40)
            .map((c) => c.name)
            .slice(0, 5);

      if (numericFeatures.length + categoricalFeatures.length === 0) throw new ApiError("No usable feature columns were found.", 422);

      const samples: ClassificationSample[] = records.map((record, rowIndex) => {
        const numeric: Record<string, number | null> = {};
        for (const feature of numericFeatures) numeric[feature] = parseNumeric(record[feature]);
        const categorical: Record<string, string | null> = {};
        for (const feature of categoricalFeatures) {
          categorical[feature] = isMissingToken(record[feature]) ? null : String(record[feature]).trim();
        }
        return { rowIndex, target: isMissingToken(record[target]) ? "" : String(record[target]).trim(), numeric, categorical };
      });
      const result = runClassification(samples, target, numericFeatures, categoricalFeatures);
      if (result.classes.length === 0) throw new ApiError(`"${target}" needs at least two distinct classes and 10 complete rows.`, 422);
      title = `Naive Bayes classification of ${target}`;
      metrics = {
        accuracy: result.accuracy,
        precision: result.precision,
        recall: result.recall,
        f1: result.f1,
        balancedAccuracy: result.balancedAccuracy,
        baselineAccuracy: result.baselineAccuracy,
        trainSize: result.trainSize,
        testSize: result.testSize,
        classes: result.classes,
        topFeature: result.featureImportance[0]?.feature ?? null,
      };
      payload = result as unknown as Record<string, unknown>;
      break;
    }

    case "forecast": {
      const column = body.column ?? body.y;
      if (!column) throw new ApiError("Choose the numeric column to forecast.", 422);
      assertNumeric(columns, column);
      const groupBy = body.groupBy;
      const timeProfile = columns.find((c) => c.kind === "datetime");
      const timeColumn = timeProfile?.name;
      // Aggregate at the granularity the profiler chose, so a two-year daily file
      // forecasts monthly rather than on 700 noisy points.
      const granularity = timeProfile?.datetime?.granularity ?? "day";
      const sliceLength = granularity === "year" ? 4 : granularity === "month" ? 7 : granularity === "hour" ? 13 : 10;

      let series: number[] = [];
      let labels: string[] = [];
      if (timeColumn) {
        const buckets = new Map<string, number[]>();
        for (const record of records) {
          const value = parseNumeric(record[column]);
          if (value === null || isMissingToken(record[timeColumn])) continue;
          const stamp = String(record[timeColumn]).slice(0, sliceLength);
          const key = groupBy ? `${stamp}|${String(record[groupBy])}` : stamp;
          const list = buckets.get(key) ?? [];
          list.push(value);
          buckets.set(key, list);
        }
        const entries = [...buckets.entries()].sort((a, b) => a[0].localeCompare(b[0]));
        labels = entries.map(([key]) => (groupBy ? key : key));
        series = entries.map(([, values]) => mean(values));
      } else {
        series = records.map((record) => parseNumeric(record[column])).filter((v): v is number => v !== null);
        labels = series.map((_, i) => `#${i + 1}`);
      }
      if (series.length < 6) throw new ApiError("At least 6 sequential observations are required to forecast.", 422);

      const options: ForecastOptions = {
        method: body.method ?? "holt",
        horizon: Math.max(1, Math.min(24, body.horizon ?? 6)),
      };
      const result = forecast(series.slice(0, 5000), labels.slice(0, 5000), options);
      result.column = column;
      title = `${result.method.toUpperCase()} forecast of ${column} (+${result.horizon} steps)`;
      metrics = {
        method: result.method,
        horizon: result.horizon,
        alpha: result.alpha,
        mape: result.mape,
        rmse: result.rmse,
        trendDirection: result.trendDirection,
        trendStrength: result.trendStrength,
        mannKendallZ: result.mannKendallZ,
        significant: result.significant,
        points: series.length,
      };
      payload = result as unknown as Record<string, unknown>;
      break;
    }

    case "correlation": {
      const { numeric } = coerceTable(records, columns);
      const names = Object.keys(numeric).filter((name) => columns.find((c) => c.name === name)?.kind === "numeric").slice(0, 20);
      if (names.length < 2) throw new ApiError("At least two numeric columns are required for a correlation matrix.", 422);
      const series: Record<string, number[]> = {};
      for (const name of names) series[name] = (numeric[name] ?? []).map((v) => (v === null ? Number.NaN : v));
      const result = correlationMatrix(series);
      title = `Correlation matrix across ${names.length} numeric columns`;
      metrics = { columns: names.length, strongestPair: result.pairs[0] ?? null, meanAbsR: mean(result.pairs.map((p) => Math.abs(p.pearson))) };
      payload = result as unknown as Record<string, unknown>;
      break;
    }

    case "outliers": {
      const column = body.column ?? body.x;
      if (!column) throw new ApiError("Choose a numeric column to audit.", 422);
      assertNumeric(columns, column);
      const method: OutlierMethod = body.outlierMethod ?? "iqr";
      const values = records.map((record) => parseNumeric(record[column]));
      const result = detectOutliers(values, method);
      title = `${method.toUpperCase()} outlier audit on ${column}`;
      metrics = { method, count: result.count, pct: result.pct, lower: result.lower, upper: result.upper };
      payload = { ...result, description: result.description, column };
      break;
    }

    default:
      throw new ApiError(`Unknown task "${body.task}". Supported: regression, multiple-regression, clustering, classification, forecast, correlation, outliers.`, 422);
  }

  const durationMs = Math.round(performance.now() - started);
  const runId = await saveModelRun({ datasetId: id, userId: user.id, task: body.task, title, config, metrics, payload, durationMs });
  await logActivity(user.id, `algorithm.${body.task}`, id, { title, durationMs });

  return ok({ runId, task: body.task, title, metrics, payload, durationMs, config });
});

function requireColumns(a?: string, b?: string): { x: string; y: string } {
  if (!a || !b) throw new ApiError("Both an X and a Y column must be selected.", 422);
  return { x: a, y: b };
}

function assertNumeric(columns: ColumnProfile[], name: string): void {
  const column = columns.find((c) => c.name === name);
  if (!column) throw new ApiError(`Column "${name}" does not exist in this dataset.`, 404);
  if (column.kind !== "numeric") throw new ApiError(`"${name}" was detected as ${column.kind}; numeric algorithms require a numeric column.`, 422);
}
