import { mean, ranks, stdDev } from "./stats";
import type { CorrelationPair, CorrelationResult } from "./types";

/** Pearson product-moment correlation coefficient. */
export function pearson(x: number[], y: number[]): number {
  const n = Math.min(x.length, y.length);
  if (n < 3) return 0;
  const mx = mean(x.slice(0, n));
  const my = mean(y.slice(0, n));
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i += 1) {
    const a = x[i] - mx;
    const b = y[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  if (dx === 0 || dy === 0) return 0;
  const r = num / Math.sqrt(dx * dy);
  return Number.isFinite(r) ? Math.max(-1, Math.min(1, r)) : 0;
}

/** Spearman rank correlation – Pearson on average ranks; robust to non-linearity/monotonic transforms. */
export function spearman(x: number[], y: number[]): number {
  const n = Math.min(x.length, y.length);
  if (n < 3) return 0;
  return pearson(ranks(x.slice(0, n)), ranks(y.slice(0, n)));
}

export function correlationStrength(r: number): string {
  const a = Math.abs(r);
  if (a >= 0.8) return "very strong";
  if (a >= 0.6) return "strong";
  if (a >= 0.4) return "moderate";
  if (a >= 0.2) return "weak";
  return "negligible";
}

/**
 * Builds the full Pearson correlation matrix for all numeric columns and derives
 * the ranked pair list used by the insight engine and the heatmap.
 */
export function correlationMatrix(series: Record<string, number[]>): CorrelationResult {
  const columns = Object.keys(series);
  const matrix: number[][] = columns.map(() => new Array<number>(columns.length).fill(0));
  const pairs: CorrelationPair[] = [];

  for (let i = 0; i < columns.length; i += 1) {
    matrix[i][i] = 1;
    for (let j = i + 1; j < columns.length; j += 1) {
      const a = columns[i];
      const b = columns[j];
      const { x, y } = pairwiseComplete(series[a], series[b]);
      const r = pearson(x, y);
      const rho = spearman(x, y);
      matrix[i][j] = r;
      matrix[j][i] = r;
      pairs.push({
        x: a,
        y: b,
        pearson: r,
        spearman: rho,
        strength: correlationStrength(r),
        direction: r > 0 ? "positive" : r < 0 ? "negative" : "none",
        n: x.length,
      });
    }
  }

  pairs.sort((a, b) => Math.abs(b.pearson) - Math.abs(a.pearson));
  return { columns, matrix, pairs, method: "pearson + spearman (pairwise complete observations)" };
}

/** Keeps only positions where both series have a finite value. */
export function pairwiseComplete(a: number[], b: number[]): { x: number[]; y: number[] } {
  const x: number[] = [];
  const y: number[] = [];
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    if (Number.isFinite(a[i]) && Number.isFinite(b[i])) {
      x.push(a[i]);
      y.push(b[i]);
    }
  }
  return { x, y };
}

/** Coefficient of determination helper for two aligned series. */
export function rSquared(actual: number[], predicted: number[]): number {
  const n = actual.length;
  if (n < 2) return 0;
  const m = mean(actual);
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < n; i += 1) {
    ssTot += (actual[i] - m) ** 2;
    ssRes += (actual[i] - predicted[i]) ** 2;
  }
  if (ssTot === 0) return 0;
  return 1 - ssRes / ssTot;
}

export function describeDispersion(values: number[]): string {
  const s = stdDev(values, true);
  const m = mean(values);
  if (!Number.isFinite(m) || m === 0) return s === 0 ? "constant" : "highly variable";
  const cv = s / Math.abs(m);
  if (cv < 0.1) return "very stable";
  if (cv < 0.3) return "stable";
  if (cv < 0.6) return "moderately variable";
  return "highly variable";
}
