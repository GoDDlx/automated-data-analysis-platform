import { mean, stdDev } from "./stats";
import { pearson } from "./correlation";
import type { RegressionResult } from "./types";

/**
 * Ordinary Least Squares linear regression implemented directly from the normal
 * equations — no scikit-learn, no matrix library.
 *
 * Simple (one predictor):  β = Σ(x−x̄)(y−ȳ) / Σ(x−x̄)² ,  α = ȳ − β·x̄
 * Multiple (p predictors): β̂ = (XᵀX)⁻¹ Xᵀy  solved with Gaussian elimination and
 *                          partial pivoting for numerical stability.
 */

export interface ObservedPair {
  x: number;
  y: number;
  rowIndex: number;
}

export function simpleLinearRegression(xColumn: string, yColumn: string, pairs: ObservedPair[]): RegressionResult {
  const n = pairs.length;
  if (n < 3) {
    return emptyRegression(xColumn, yColumn, n);
  }
  const xs = pairs.map((p) => p.x);
  const ys = pairs.map((p) => p.y);
  const xMean = mean(xs);
  const yMean = mean(ys);

  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i += 1) {
    sxy += (xs[i] - xMean) * (ys[i] - yMean);
    sxx += (xs[i] - xMean) ** 2;
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const intercept = yMean - slope * xMean;

  let sse = 0;
  let sst = 0;
  let absErr = 0;
  let pctErr = 0;
  let pctCount = 0;
  const points = pairs.map((p) => {
    const predicted = intercept + slope * p.x;
    const residual = p.y - predicted;
    sse += residual ** 2;
    sst += (p.y - yMean) ** 2;
    absErr += Math.abs(residual);
    if (Math.abs(p.y) > 1e-9) {
      pctErr += Math.abs(residual / p.y);
      pctCount += 1;
    }
    return { x: p.x, y: p.y, predicted, residual, rowIndex: p.rowIndex };
  });
  const ssr = sst - sse;
  const r2 = sst === 0 ? 0 : Math.max(0, 1 - sse / sst);
  const adjR2 = n - 2 > 0 ? 1 - ((1 - r2) * (n - 1)) / (n - 2) : r2;
  const rmse = Math.sqrt(sse / n);
  const r = pearson(xs, ys);

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const line = [minX, xMean, maxX].map((x) => ({ x, predicted: intercept + slope * x }));

  const mseResidual = n - 2 > 0 ? sse / (n - 2) : 0;
  const dfRegression = 1;
  const dfResidual = Math.max(1, n - 2);
  const fStat = mseResidual === 0 ? 0 : (ssr / dfRegression) / mseResidual;

  return {
    slope,
    intercept,
    equation: `y = ${round(intercept)} ${slope >= 0 ? "+" : "−"} ${round(Math.abs(slope))}·x`,
    r,
    r2,
    adjR2,
    rmse,
    mae: absErr / n,
    mape: pctCount > 0 ? pctErr / pctCount : 0,
    n,
    xColumn,
    yColumn,
    xMean,
    yMean,
    sst,
    sse,
    ssr,
    points: points.slice(0, 3000),
    line,
    prediction: null,
    anova: [
      { source: "Regression", df: dfRegression, sumSquares: ssr, meanSquare: ssr / dfRegression, f: fStat },
      { source: "Residual", df: dfResidual, sumSquares: sse, meanSquare: mseResidual, f: 0 },
      { source: "Total", df: n - 1, sumSquares: sst, meanSquare: 0, f: 0 },
    ],
  };
}

export function predict(regression: RegressionResult, x: number): number {
  return regression.intercept + regression.slope * x;
}

export interface MultipleRegressionResult {
  coefficients: number[];
  intercept: number;
  r2: number;
  adjR2: number;
  rmse: number;
  n: number;
  features: string[];
  standardised: number[];
  conditionNumber: number;
}

/**
 * Multiple linear regression via the normal equations.
 * X is augmented with a leading column of ones so the intercept is estimated
 * together with the slopes.
 */
export function multipleLinearRegression(features: string[], X: number[][], y: number[]): MultipleRegressionResult | null {
  const n = X.length;
  const p = features.length;
  if (n < p + 2 || p === 0) return null;

  const augmented: number[][] = X.map((row) => [1, ...row]);
  const k = p + 1;

  // Build XᵀX and Xᵀy
  const xtx: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const xty: number[] = new Array<number>(k).fill(0);
  for (let i = 0; i < n; i += 1) {
    const row = augmented[i];
    for (let a = 0; a < k; a += 1) {
      xty[a] += row[a] * y[i];
      for (let b = 0; b < k; b += 1) xtx[a][b] += row[a] * row[b];
    }
  }

  // Tiny ridge term keeps singular designs (perfect collinearity) solvable.
  const lambda = 1e-8 * (xtx[0][0] || 1);
  for (let a = 0; a < k; a += 1) xtx[a][a] += lambda;

  const solution = solveLinearSystem(xtx, xty);
  if (!solution) return null;

  const intercept = solution[0];
  const coefficients = solution.slice(1);

  let sse = 0;
  let sst = 0;
  const yMean = mean(y);
  for (let i = 0; i < n; i += 1) {
    let pred = intercept;
    for (let j = 0; j < p; j += 1) pred += coefficients[j] * X[i][j];
    sse += (y[i] - pred) ** 2;
    sst += (y[i] - yMean) ** 2;
  }
  const r2 = sst === 0 ? 0 : Math.max(0, 1 - sse / sst);
  const adjR2 = n - k > 0 ? 1 - ((1 - r2) * (n - 1)) / (n - k) : r2;

  // Standardised (beta) coefficients make predictors comparable across units.
  const standardised = coefficients.map((c, j) => {
    const col = X.map((row) => row[j]);
    const sx = stdDev(col, true);
    const sy = stdDev(y, true);
    return sx === 0 || sy === 0 ? 0 : c * (sx / sy);
  });

  return {
    coefficients,
    intercept,
    r2,
    adjR2,
    rmse: Math.sqrt(sse / n),
    n,
    features,
    standardised,
    conditionNumber: estimateCondition(xtx),
  };
}

/** Gauss–Jordan elimination with partial pivoting; returns null for singular systems. */
export function solveLinearSystem(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m: number[][] = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) {
      if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row;
    }
    if (Math.abs(m[pivot][col]) < 1e-12) return null;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    const pv = m[col][col];
    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const factor = m[row][col] / pv;
      if (factor === 0) continue;
      for (let k = col; k <= n; k += 1) m[row][k] -= factor * m[col][k];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

function estimateCondition(matrix: number[][]): number {
  const n = matrix.length;
  let maxRow = 0;
  let minDiag = Number.POSITIVE_INFINITY;
  for (let i = 0; i < n; i += 1) {
    let rowSum = 0;
    for (let j = 0; j < n; j += 1) rowSum += Math.abs(matrix[i][j]);
    maxRow = Math.max(maxRow, rowSum);
    minDiag = Math.min(minDiag, Math.abs(matrix[i][i]) || 1e-12);
  }
  return Number.isFinite(maxRow / minDiag) ? maxRow / minDiag : 0;
}

function emptyRegression(xColumn: string, yColumn: string, n: number): RegressionResult {
  return {
    slope: 0,
    intercept: 0,
    equation: "insufficient data",
    r: 0,
    r2: 0,
    adjR2: 0,
    rmse: 0,
    mae: 0,
    mape: 0,
    n,
    xColumn,
    yColumn,
    xMean: 0,
    yMean: 0,
    sst: 0,
    sse: 0,
    ssr: 0,
    points: [],
    line: [],
    prediction: null,
    anova: [],
  };
}

function round(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const abs = Math.abs(value);
  if (abs >= 1000) return value.toFixed(0);
  if (abs >= 1) return value.toFixed(3);
  return value.toPrecision(3);
}
