import { detectColumnKind, coerceValue, isMissingToken, parseDate, parseNumeric } from "./coerce";
import {
  entropy,
  gini,
  histogram,
  kurtosis,
  mean,
  medianAbsoluteDeviation,
  modeOfStrings,
  modeValues,
  quantile,
  skewness,
  stdDev,
  sum,
  variance,
} from "./stats";
import { detectOutliers } from "./outliers";
import type { CategoryStats, ColumnProfile, NumericStats } from "./types";

/**
 * Column profiler: turns one raw column (array of strings) into a rich
 * ColumnProfile with descriptive statistics, cardinality, missingness,
 * outlier counts, histogram bins and human-readable warnings.
 */
export function profileColumn(name: string, position: number, rawValues: string[], rowCount: number): ColumnProfile {
  const missing = rawValues.filter((v) => isMissingToken(v)).length;
  const present = rawValues.filter((v) => !isMissingToken(v));
  const trimmed = present.map((v) => String(v).trim());
  const uniqueSet = new Set(trimmed.map((v) => v.toLowerCase()));
  const unique = uniqueSet.size;
  const uniqueRatio = rowCount > 0 ? unique / rowCount : 0;

  const { kind, confidence } = detectColumnKind(present, uniqueRatio, rowCount, { name, position });
  const warnings: string[] = [];
  let invalidCount = 0;

  const samples = present.slice(0, 6).map((v) => String(v).trim());

  const base: ColumnProfile = {
    name,
    position,
    kind,
    rawType: `${kind} (${(confidence * 100).toFixed(0)}% agreement)`,
    count: present.length,
    missing,
    missingPct: rowCount > 0 ? missing / rowCount : 0,
    unique,
    uniquePct: uniqueRatio,
    completeness: rowCount > 0 ? present.length / rowCount : 1,
    invalidCount: 0,
    samples,
    warnings,
  };

  if (kind === "numeric" || kind === "identifier") {
    const numbers: number[] = [];
    for (const value of trimmed) {
      const parsed = parseNumeric(value);
      if (parsed === null) invalidCount += 1;
      else numbers.push(parsed);
    }
    base.invalidCount = invalidCount;
    if (numbers.length > 0) base.numeric = numericStats(numbers, rowCount, kind === "identifier");
    if (invalidCount > 0) warnings.push(`${invalidCount} value(s) look numeric but could not be parsed and are treated as missing.`);
  } else if (kind === "boolean") {
    base.categorical = categoryStats(trimmed.map((v) => v.toLowerCase()), rowCount);
    warnings.push("Boolean column — encoded as TRUE/FALSE for analysis.");
  } else if (kind === "datetime") {
    const dates: Date[] = [];
    for (const value of trimmed) {
      const parsed = parseDate(value);
      if (!parsed) invalidCount += 1;
      else dates.push(parsed);
    }
    base.invalidCount = invalidCount;
    if (dates.length > 1) {
      const times = dates.map((d) => d.getTime()).sort((a, b) => a - b);
      const minTime = times[0];
      const maxTime = times[times.length - 1];
      const spanDays = (maxTime - minTime) / 86400000;
      const hasTimeComponent = dates.some((d) => d.getUTCHours() !== 0 || d.getUTCMinutes() !== 0);
      // Buckets are chosen so the series stays readable: multi-year data rolls up to
      // months, sub-week data keeps its time-of-day resolution.
      const granularity = spanDays > 3650 ? "year" : spanDays > 180 ? "month" : spanDays > 3 ? (hasTimeComponent ? "hour" : "day") : hasTimeComponent ? "minute" : "second";
      const buckets = new Map<string, number>();
      for (const d of dates) {
        const key =
          granularity === "year"
            ? `${d.getUTCFullYear()}`
            : granularity === "month"
              ? `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`
              : `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
        buckets.set(key, (buckets.get(key) ?? 0) + 1);
      }
      const series = [...buckets.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([label, count]) => ({ label, count }));
      let monotonic = true;
      for (let i = 1; i < dates.length; i += 1) {
        if (dates[i].getTime() < dates[i - 1].getTime()) {
          monotonic = false;
          break;
        }
      }
      base.datetime = {
        min: new Date(minTime).toISOString(),
        max: new Date(maxTime).toISOString(),
        spanDays,
        granularity,
        monotonic,
        series: series.slice(0, 365),
      };
    }
    if (invalidCount > 0) warnings.push(`${invalidCount} value(s) could not be parsed as dates.`);
  } else {
    base.categorical = categoryStats(trimmed, rowCount);
    if (kind === "categorical" && unique > Math.max(30, rowCount * 0.8)) {
      warnings.push("Very high cardinality for a categorical column — grouping or binning is recommended before charting.");
    }
  }

  if (base.missingPct > 0.4) warnings.push(`${(base.missingPct * 100).toFixed(1)}% of values are missing — imputation may bias results.`);
  else if (base.missingPct > 0.05) warnings.push(`${(base.missingPct * 100).toFixed(1)}% of values are missing.`);
  if (unique === 1 && present.length > 1) warnings.push("Constant column — carries no analytical information.");
  if (kind === "identifier") warnings.push("Looks like a unique identifier; excluded from statistical modelling by default.");

  return base;
}

function pad(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

export function numericStats(numbers: number[], rowCount: number, isIdentifier = false): NumericStats {
  const sorted = [...numbers].sort((a, b) => a - b);
  const n = numbers.length;
  const m = mean(numbers);
  const sd = stdDev(numbers, true);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const modes = modeValues(numbers);
  const mad = medianAbsoluteDeviation(numbers);
  const { bins, method } = histogram(numbers);
  const iqrOutliers = detectOutliers(numbers, "iqr");
  const zOutliers = detectOutliers(numbers, "zscore");
  const madOutliers = detectOutliers(numbers, "mad");

  return {
    count: n,
    min: sorted[0],
    max: sorted[n - 1],
    sum: sum(numbers),
    mean: m,
    median: quantile(sorted, 0.5),
    mode: modes.mode,
    modes: modes.modes,
    range: sorted[n - 1] - sorted[0],
    variance: variance(numbers, true),
    stdDev: sd,
    stdErr: sd / Math.sqrt(Math.max(1, n)),
    cv: m === 0 ? 0 : sd / Math.abs(m),
    skewness: skewness(numbers),
    kurtosis: kurtosis(numbers),
    q1,
    q3,
    iqr,
    p5: quantile(sorted, 0.05),
    p95: quantile(sorted, 0.95),
    mad,
    iqrOutlierCount: iqrOutliers.count,
    iqrOutlierPct: iqrOutliers.pct,
    zScoreOutlierCount: zOutliers.count,
    madOutlierCount: madOutliers.count,
    iqrLowerFence: iqrOutliers.lower,
    iqrUpperFence: iqrOutliers.upper,
    histogram: bins,
    binMethod: method,
    outliers: (isIdentifier ? [] : iqrOutliers.hits.slice(0, 100).map((hit) => ({
      rowIndex: hit.rowIndex,
      value: hit.value,
      zScore: sd === 0 ? 0 : (hit.value - m) / sd,
      method: `IQR · ${hit.deviation}`,
    }))),
  };
}

export function categoryStats(values: string[], rowCount: number): CategoryStats {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  const total = values.length || 1;
  const categories = [...counts.entries()]
    .map(([value, count]) => ({ value, count, pct: count / total }))
    .sort((a, b) => b.count - a.count);
  const distribution = categories.map((c) => c.count);
  const cardinality = categories.length;
  const h = entropy(distribution);
  const rare = categories.filter((c) => c.pct < 0.01).length;
  const { mode } = modeOfStrings(values);

  return {
    cardinality,
    categories: categories.slice(0, 30),
    entropy: h,
    normalisedEntropy: cardinality > 1 ? h / Math.log2(cardinality) : 0,
    gini: gini(distribution),
    topShare: categories[0]?.pct ?? 0,
    topValue: mode,
    rareValueCount: rare,
  };
}

/** Coerces a whole table into typed values (used by algorithms & cleaning). */
export function coerceTable(
  records: Record<string, string>[],
  columns: ColumnProfile[],
): { numeric: Record<string, (number | null)[]>; categorical: Record<string, (string | null)[]> } {
  const numeric: Record<string, (number | null)[]> = {};
  const categorical: Record<string, (string | null)[]> = {};
  for (const column of columns) {
    if (column.kind === "numeric") {
      numeric[column.name] = records.map((record) => {
        const value = coerceValue(record[column.name], "numeric");
        return typeof value === "number" ? value : null;
      });
    } else if (column.kind === "categorical" || column.kind === "boolean") {
      categorical[column.name] = records.map((record) => {
        const value = coerceValue(record[column.name], column.kind);
        return value === null ? null : String(value);
      });
    }
  }
  return { numeric, categorical };
}


