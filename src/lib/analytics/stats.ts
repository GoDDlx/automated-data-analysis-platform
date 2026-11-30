import type { HistogramBin } from "./types";

/**
 * Descriptive statistics implemented from first principles.
 * All moments use the unbiased (n-1) sample estimators unless stated otherwise.
 */

export function cleanNumbers(values: (number | null | undefined)[]): number[] {
  const out: number[] = [];
  for (const v of values) if (v !== null && v !== undefined && Number.isFinite(v)) out.push(v);
  return out;
}

export function mean(values: number[]): number {
  if (values.length === 0) return NaN;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

export function sum(values: number[]): number {
  let total = 0;
  for (const v of values) total += v;
  return total;
}

export function variance(values: number[], sample = true): number {
  const n = values.length;
  if (n < 2) return 0;
  const m = mean(values);
  let acc = 0;
  for (const v of values) acc += (v - m) ** 2;
  return acc / (sample ? n - 1 : n);
}

export function stdDev(values: number[], sample = true): number {
  return Math.sqrt(variance(values, sample));
}

/** Type-7 quantile (linear interpolation) – the same definition used by R and NumPy. */
export function quantile(sortedAsc: number[], p: number): number {
  const n = sortedAsc.length;
  if (n === 0) return NaN;
  if (n === 1) return sortedAsc[0];
  const clamped = Math.min(1, Math.max(0, p));
  const pos = (n - 1) * clamped;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = sortedAsc[base + 1];
  if (next === undefined) return sortedAsc[base];
  return sortedAsc[base] + rest * (next - sortedAsc[base]);
}

export function median(values: number[]): number {
  if (values.length === 0) return NaN;
  return quantile([...values].sort((a, b) => a - b), 0.5);
}

export function modeValues(values: number[]): { mode: number | null; modes: number[] } {
  if (values.length === 0) return { mode: null, modes: [] };
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let maxCount = 0;
  for (const c of counts.values()) if (c > maxCount) maxCount = c;
  if (maxCount <= 1) return { mode: null, modes: [] };
  const modes = [...counts.entries()].filter(([, c]) => c === maxCount).map(([v]) => v).sort((a, b) => a - b);
  return { mode: modes[0] ?? null, modes: modes.slice(0, 8) };
}

export function modeOfStrings(values: string[]): { mode: string | null; count: number } {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: string | null = null;
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return { mode: best, count: bestCount };
}

/** Median absolute deviation – a robust scale estimator used for modified z-scores. */
export function medianAbsoluteDeviation(values: number[]): number {
  if (values.length === 0) return 0;
  const m = median(values);
  return median(values.map((v) => Math.abs(v - m)));
}

/** Fisher–Pearson standardised moment coefficient (adjusted, G1). */
export function skewness(values: number[]): number {
  const n = values.length;
  if (n < 3) return 0;
  const s = stdDev(values, true);
  if (s === 0) return 0;
  const m = mean(values);
  let acc = 0;
  for (const v of values) acc += ((v - m) / s) ** 3;
  return (n / ((n - 1) * (n - 2))) * acc;
}

/** Excess kurtosis (G2); 0 = mesokurtic, >0 = heavy tailed, <0 = light tailed. */
export function kurtosis(values: number[]): number {
  const n = values.length;
  if (n < 4) return 0;
  const s = stdDev(values, true);
  if (s === 0) return 0;
  const m = mean(values);
  let acc = 0;
  for (const v of values) acc += ((v - m) / s) ** 4;
  const g2 = acc / n;
  const denom = (n - 2) * (n - 3);
  if (denom === 0) return 0;
  return ((n + 1) * (g2 - 3) + 6) * (n - 1) / denom;
}

export function covariance(x: number[], y: number[]): number {
  const n = Math.min(x.length, y.length);
  if (n < 2) return 0;
  const mx = mean(x.slice(0, n));
  const my = mean(y.slice(0, n));
  let acc = 0;
  for (let i = 0; i < n; i += 1) acc += (x[i] - mx) * (y[i] - my);
  return acc / (n - 1);
}

/**
 * Histogram binning.
 * Primary rule: Freedman–Diaconis (bin width = 2·IQR·n^(-1/3)) which is robust to
 * outliers. Falls back to Scott's rule then Sturges' rule for degenerate spreads.
 */
export function histogram(values: number[], preferredBins?: number): { bins: HistogramBin[]; method: string } {
  const data = cleanNumbers(values);
  if (data.length === 0) return { bins: [], method: "none" };
  const sorted = [...data].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const n = data.length;
  const iqr = quantile(sorted, 0.75) - quantile(sorted, 0.25);

  let binCount: number;
  let method: string;
  if (preferredBins && preferredBins > 0) {
    binCount = preferredBins;
    method = "manual";
  } else if (iqr > 0) {
    const width = 2 * iqr * Math.pow(n, -1 / 3);
    binCount = Math.ceil((max - min) / width);
    method = "freedman-diaconis";
  } else {
    const s = stdDev(data, true);
    if (s > 0) {
      const width = 3.49 * s * Math.pow(n, -1 / 3);
      binCount = Math.ceil((max - min) / width);
      method = "scott";
    } else {
      binCount = Math.ceil(Math.log2(n) + 1);
      method = "sturges";
    }
  }
  binCount = Math.max(1, Math.min(60, Number.isFinite(binCount) ? binCount : 10));

  const span = max - min;
  const width = span === 0 ? Math.max(Math.abs(max), 1) : span / binCount;
  const bins: HistogramBin[] = [];
  for (let i = 0; i < binCount; i += 1) {
    const binStart = min + i * width;
    const binEnd = i === binCount - 1 ? max : min + (i + 1) * width;
    bins.push({
      label: span === 0 ? shortLabel(min) : `${shortLabel(binStart)}–${shortLabel(binEnd)}`,
      binStart,
      binEnd,
      count: 0,
      density: 0,
    });
  }
  for (const v of data) {
    let idx = Math.floor((v - min) / width);
    if (!Number.isFinite(idx)) idx = 0;
    if (idx >= binCount) idx = binCount - 1;
    if (idx < 0) idx = 0;
    const bin = bins[idx];
    if (bin) bin.count += 1;
  }
  for (const bin of bins) bin.density = bin.count / n;
  return { bins, method };
}

export function shortLabel(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1000) return value.toFixed(0);
  if (abs >= 10) return value.toFixed(1);
  if (abs >= 1) return value.toFixed(2);
  if (abs === 0) return "0";
  return value.toPrecision(2);
}

/** z-score standardisation: (x - μ) / σ  → zero mean, unit variance. */
export function zScoreNormalise(column: number[]): number[] {
  const m = mean(column);
  const s = stdDev(column, true);
  if (s === 0) return column.map(() => 0);
  return column.map((v) => (v - m) / s);
}

/** min-max scaling to [0,1] – used when feature magnitudes differ wildly. */
export function minMaxNormalise(column: number[]): number[] {
  if (column.length === 0) return [];
  const min = Math.min(...column);
  const max = Math.max(...column);
  if (max === min) return column.map(() => 0);
  return column.map((v) => (v - min) / (max - min));
}

/** Shannon entropy in bits – used to flag near-constant or highly random columns. */
export function entropy(counts: number[]): number {
  const total = sum(counts);
  if (total === 0) return 0;
  let h = 0;
  for (const c of counts) {
    if (c <= 0) continue;
    const p = c / total;
    h -= p * Math.log2(p);
  }
  return h;
}

/** Gini impurity – the splitting criterion used by CART decision trees. */
export function gini(counts: number[]): number {
  const total = sum(counts);
  if (total === 0) return 0;
  let acc = 0;
  for (const c of counts) acc += (c / total) ** 2;
  return 1 - acc;
}

/** Average ranks with ties handled by mean-rank (needed for Spearman's ρ). */
export function ranks(values: number[]): number[] {
  const indexed = values.map((v, i) => ({ v, i }));
  indexed.sort((a, b) => a.v - b.v);
  const result = new Array<number>(values.length).fill(0);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) j += 1;
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k += 1) {
      const entry = indexed[k];
      if (entry) result[entry.i] = avgRank;
    }
    i = j + 1;
  }
  return result;
}
