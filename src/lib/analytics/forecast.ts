import { mean, stdDev } from "./stats";
import type { ForecastResult } from "./types";

/** Deterministic PRNG so repeated runs give identical results (important for testing). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Mann–Kendall trend test.
 * S = Σ sign(xⱼ − xᵢ) for all j > i. Under H₀ (no trend),
 * Var(S) = n(n−1)(2n+5)/18 and Z = S / √Var(S) (continuity corrected).
 * |Z| > 1.96 ⇒ monotonic trend at α = 0.05. O(n²) but n is capped at 2 000 here.
 */
export function mannKendall(series: number[]): { s: number; z: number; significant: boolean; variance: number } {
  const n = Math.min(series.length, 2000);
  if (n < 8) return { s: 0, z: 0, significant: false, variance: 0 };
  let s = 0;
  for (let i = 0; i < n - 1; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const diff = series[j] - series[i];
      if (diff > 0) s += 1;
      else if (diff < 0) s -= 1;
    }
  }
  // Tie correction
  const counts = new Map<number, number>();
  for (let i = 0; i < n; i += 1) counts.set(series[i], (counts.get(series[i]) ?? 0) + 1);
  let tieTerm = 0;
  for (const t of counts.values()) if (t > 1) tieTerm += t * (t - 1) * (2 * t + 5);
  const variance = (n * (n - 1) * (2 * n + 5) - tieTerm) / 18;
  let z = 0;
  if (variance > 0) {
    if (s > 0) z = (s - 1) / Math.sqrt(variance);
    else if (s < 0) z = (s + 1) / Math.sqrt(variance);
  }
  return { s, z, significant: Math.abs(z) > 1.96, variance };
}

/** Ordinary least squares slope of value against time index → trend strength via R². */
export function linearTrend(series: number[]): { slope: number; intercept: number; r2: number; direction: "increasing" | "decreasing" | "flat" } {
  const n = series.length;
  if (n < 3) return { slope: 0, intercept: series[0] ?? 0, r2: 0, direction: "flat" };
  const xs = series.map((_, i) => i + 1);
  const xMean = mean(xs);
  const yMean = mean(series);
  let sxy = 0;
  let sxx = 0;
  let sst = 0;
  for (let i = 0; i < n; i += 1) {
    sxy += (xs[i] - xMean) * (series[i] - yMean);
    sxx += (xs[i] - xMean) ** 2;
    sst += (series[i] - yMean) ** 2;
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const intercept = yMean - slope * xMean;
  let sse = 0;
  for (let i = 0; i < n; i += 1) sse += (series[i] - (intercept + slope * xs[i])) ** 2;
  const r2 = sst === 0 ? 0 : Math.max(0, 1 - sse / sst);
  const relativeSlope = yMean === 0 ? 0 : slope / Math.abs(yMean);
  const direction = Math.abs(relativeSlope) < 0.005 || r2 < 0.05 ? "flat" : slope > 0 ? "increasing" : "decreasing";
  return { slope, intercept, r2, direction };
}

export interface ForecastOptions {
  method: "ses" | "holt" | "movingAverage" | "linearTrend";
  horizon: number;
  alpha?: number;
  beta?: number;
  window?: number;
}

/**
 * Time-series forecasting.
 *  • movingAverage  – trailing mean of length w (variance reduction, lags trends)
 *  • ses            – simple exponential smoothing; α selected by grid search that
 *                     minimises in-sample one-step MAPE
 *  • holt           – double exponential smoothing (level + trend), α and β grid searched
 *  • linearTrend    – OLS extrapolation, best for genuinely linear series
 * Prediction intervals use ±1.96·σ of the in-sample one-step residuals.
 */
export function forecast(series: number[], labels: string[], options: ForecastOptions): ForecastResult {
  const n = series.length;
  const horizon = Math.max(1, Math.min(options.horizon, 24));
  if (n < 4) {
    return emptyForecast(labels, horizon, options.method);
  }

  let alpha = options.alpha ?? 0.3;
  let beta = options.beta ?? 0.1;
  const window = Math.max(2, Math.min(options.window ?? 3, n - 1));
  let fitted: number[] = [];
  let future: number[] = [];

  if (options.method === "movingAverage") {
    fitted = series.map((_, i) => {
      const start = Math.max(0, i - window + 1);
      const slice = series.slice(start, i + 1);
      return mean(slice);
    });
    const tail = series.slice(Math.max(0, n - window));
    const last = mean(tail);
    future = new Array(horizon).fill(last);
  } else if (options.method === "ses") {
    const best = gridSearchAlpha(series);
    alpha = best.alpha;
    const run = simpleExponentialSmoothing(series, alpha);
    fitted = run.fitted;
    future = new Array(horizon).fill(run.level);
  } else if (options.method === "holt") {
    const best = gridSearchHolt(series);
    alpha = best.alpha;
    beta = best.beta;
    const run = holtSmoothing(series, alpha, beta);
    fitted = run.fitted;
    future = Array.from({ length: horizon }, (_, h) => run.level + (h + 1) * run.trend);
  } else {
    const trend = linearTrend(series);
    fitted = series.map((_, i) => trend.intercept + trend.slope * (i + 1));
    future = Array.from({ length: horizon }, (_, h) => trend.intercept + trend.slope * (n + h + 1));
  }

  const residuals: number[] = [];
  for (let i = 1; i < n; i += 1) residuals.push(series[i] - fitted[i]);
  const sigma = stdDev(residuals, true) || 0;
  let absPct = 0;
  let pctCount = 0;
  let sq = 0;
  for (const r of residuals) {
    sq += r * r;
    if (Math.abs(r) > 1e-9) pctCount += 1;
  }
  for (let i = 1; i < n; i += 1) {
    if (Math.abs(series[i]) > 1e-9) absPct += Math.abs((series[i] - fitted[i]) / series[i]);
  }

  const trend = linearTrend(series);
  const mk = mannKendall(series);

  return {
    column: labels.length > 0 ? "series" : "series",
    method: options.method,
    horizon,
    alpha,
    seasonalWindow: window,
    history: series.slice(-Math.min(n, 120)).map((value, i) => {
      const offset = n - Math.min(n, 120);
      const idx = offset + i;
      return {
        index: idx + 1,
        label: labels[idx] ?? `#${idx + 1}`,
        actual: value,
        fitted: fitted[idx] ?? value,
      };
    }),
    forecast: future.map((value, h) => {
      const widening = 1 + 0.18 * h;
      return {
        index: n + h + 1,
        label: `t+${h + 1}`,
        predicted: value,
        lower: value - 1.96 * sigma * widening,
        upper: value + 1.96 * sigma * widening,
      };
    }),
    mape: pctCount > 0 ? absPct / pctCount : 0,
    rmse: Math.sqrt(sq / Math.max(1, residuals.length)),
    trendSlope: trend.slope,
    trendDirection: mk.significant ? (mk.z > 0 ? "increasing" : "decreasing") : trend.direction,
    trendStrength: Math.max(trend.r2, Math.min(1, Math.abs(mk.z) / 3)),
    mannKendallS: mk.s,
    mannKendallZ: mk.z,
    significant: mk.significant,
  };
}

function simpleExponentialSmoothing(series: number[], alpha: number): { fitted: number[]; level: number } {
  const fitted: number[] = [series[0]];
  let level = series[0];
  for (let i = 1; i < series.length; i += 1) {
    fitted.push(level);
    level = alpha * series[i] + (1 - alpha) * level;
  }
  return { fitted, level };
}

function holtSmoothing(series: number[], alpha: number, beta: number): { fitted: number[]; level: number; trend: number } {
  const fitted: number[] = [series[0]];
  let level = series[0];
  let trend = series[1] - series[0];
  for (let i = 1; i < series.length; i += 1) {
    fitted.push(level + trend);
    const prevLevel = level;
    level = alpha * series[i] + (1 - alpha) * (level + trend);
    trend = beta * (level - prevLevel) + (1 - beta) * trend;
  }
  return { fitted, level, trend };
}

function gridSearchAlpha(series: number[]): { alpha: number; mape: number } {
  let best = { alpha: 0.3, mape: Number.POSITIVE_INFINITY };
  for (let a = 0.05; a <= 0.95; a += 0.05) {
    const { fitted } = simpleExponentialSmoothing(series, a);
    const mape = inSampleMape(series, fitted);
    if (mape < best.mape) best = { alpha: Number(a.toFixed(2)), mape };
  }
  return best;
}

function gridSearchHolt(series: number[]): { alpha: number; beta: number; mape: number } {
  let best = { alpha: 0.4, beta: 0.1, mape: Number.POSITIVE_INFINITY };
  for (let a = 0.1; a <= 0.9; a += 0.1) {
    for (let b = 0.02; b <= 0.5; b += 0.08) {
      const { fitted } = holtSmoothing(series, a, b);
      const mape = inSampleMape(series, fitted);
      if (mape < best.mape) best = { alpha: Number(a.toFixed(2)), beta: Number(b.toFixed(2)), mape };
    }
  }
  return best;
}

function inSampleMape(series: number[], fitted: number[]): number {
  let acc = 0;
  let count = 0;
  for (let i = 1; i < series.length; i += 1) {
    if (Math.abs(series[i]) < 1e-9) continue;
    acc += Math.abs((series[i] - fitted[i]) / series[i]);
    count += 1;
  }
  return count === 0 ? Number.POSITIVE_INFINITY : acc / count;
}

function emptyForecast(labels: string[], horizon: number, method: string): ForecastResult {
  return {
    column: "series",
    method,
    horizon,
    alpha: 0,
    seasonalWindow: 0,
    history: labels.map((label, i) => ({ index: i + 1, label, actual: 0, fitted: 0 })),
    forecast: [],
    mape: 0,
    rmse: 0,
    trendSlope: 0,
    trendDirection: "flat",
    trendStrength: 0,
    mannKendallS: 0,
    mannKendallZ: 0,
    significant: false,
  };
}
