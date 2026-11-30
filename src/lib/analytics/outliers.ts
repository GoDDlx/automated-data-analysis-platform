import { mean, medianAbsoluteDeviation, quantile, stdDev } from "./stats";

export type OutlierMethod = "iqr" | "zscore" | "mad";

export interface OutlierHit {
  rowIndex: number;
  value: number;
  score: number;
  method: OutlierMethod;
  deviation: string;
}

export interface OutlierResult {
  method: OutlierMethod;
  lower: number;
  upper: number;
  hits: OutlierHit[];
  count: number;
  pct: number;
  description: string;
}

/**
 * Three complementary outlier detectors.
 *
 * 1. IQR / Tukey fences  → value < Q1 − 1.5·IQR or value > Q3 + 1.5·IQR.
 *    Distribution-free, the classic box-plot rule.
 * 2. Standard z-score    → |x − μ| / σ > 3. Assumes approximate normality and is
 *    itself sensitive to the outliers it is trying to find.
 * 3. Modified z-score    → 0.6745·(x − median) / MAD > 3.5. Robust breakdown point
 *    of 50 %, recommended by Iglewicz & Hoaglin (1993).
 */
export function detectOutliers(values: (number | null)[], method: OutlierMethod = "iqr", rowOffset = 0): OutlierResult {
  const indexed = values
    .map((v, i) => ({ v, i }))
    .filter((entry): entry is { v: number; i: number } => entry.v !== null && Number.isFinite(entry.v));

  const data = indexed.map((e) => e.v);
  if (data.length < 4) {
    return {
      method,
      lower: NaN,
      upper: NaN,
      hits: [],
      count: 0,
      pct: 0,
      description: "Not enough numeric observations to test for outliers.",
    };
  }

  const sorted = [...data].sort((a, b) => a - b);
  const hits: OutlierHit[] = [];
  let lower = 0;
  let upper = 0;
  let description = "";

  if (method === "iqr") {
    const q1 = quantile(sorted, 0.25);
    const q3 = quantile(sorted, 0.75);
    const iqr = q3 - q1;
    lower = q1 - 1.5 * iqr;
    upper = q3 + 1.5 * iqr;
    for (const entry of indexed) {
      if (entry.v < lower || entry.v > upper) {
        hits.push({
          rowIndex: rowOffset + entry.i,
          value: entry.v,
          score: iqr === 0 ? 0 : Math.max(Math.abs(entry.v - q1), Math.abs(entry.v - q3)) / iqr,
          method,
          deviation: entry.v > upper ? `+${((entry.v - q3) / Math.max(iqr, 1e-9)).toFixed(2)} IQR above Q3` : `−${((q1 - entry.v) / Math.max(iqr, 1e-9)).toFixed(2)} IQR below Q1`,
        });
      }
    }
    description = `Tukey fences [${round(lower)}, ${round(upper)}] derived from Q1=${round(q1)}, Q3=${round(q3)}, IQR=${round(iqr)}.`;
  } else if (method === "zscore") {
    const mu = mean(data);
    const sigma = stdDev(data, true);
    lower = mu - 3 * sigma;
    upper = mu + 3 * sigma;
    for (const entry of indexed) {
      const z = sigma === 0 ? 0 : (entry.v - mu) / sigma;
      if (Math.abs(z) > 3) {
        hits.push({
          rowIndex: rowOffset + entry.i,
          value: entry.v,
          score: Math.abs(z),
          method,
          deviation: `${z > 0 ? "+" : "−"}${Math.abs(z).toFixed(2)}σ from the mean`,
        });
      }
    }
    description = `Z-score rule |z| > 3 with μ=${round(mu)}, σ=${round(sigma)}.`;
  } else {
    const med = sorted[Math.floor(sorted.length / 2)];
    const mad = medianAbsoluteDeviation(data);
    const scaled = mad === 0 ? stdDev(data, true) * 0.6745 : mad;
    lower = med - 3.5 * (scaled / 0.6745);
    upper = med + 3.5 * (scaled / 0.6745);
    for (const entry of indexed) {
      const mz = scaled === 0 ? 0 : (0.6745 * (entry.v - med)) / scaled;
      if (Math.abs(mz) > 3.5) {
        hits.push({
          rowIndex: rowOffset + entry.i,
          value: entry.v,
          score: Math.abs(mz),
          method,
          deviation: `modified z = ${mz.toFixed(2)} (median=${round(med)}, MAD=${round(mad)})`,
        });
      }
    }
    description = `Modified z-score 0.6745·(x − median)/MAD with threshold 3.5 (robust to masking).`;
  }

  hits.sort((a, b) => b.score - a.score);
  return {
    method,
    lower,
    upper,
    hits: hits.slice(0, 500),
    count: hits.length,
    pct: hits.length / data.length,
    description,
  };
}

/** Winsorising: clamps extreme values to a percentile instead of deleting them. */
export function winsorise(values: number[], lowerPct = 0.01, upperPct = 0.99): number[] {
  if (values.length === 0) return values;
  const sorted = [...values].sort((a, b) => a - b);
  const lo = quantile(sorted, lowerPct);
  const hi = quantile(sorted, upperPct);
  return values.map((v) => Math.min(hi, Math.max(lo, v)));
}

function round(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return Math.abs(value) >= 100 ? value.toFixed(0) : value.toFixed(2);
}
