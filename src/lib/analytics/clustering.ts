import { mean, stdDev } from "./stats";
import { mulberry32 } from "./forecast";
import type { ClusterResult } from "./types";

/**
 * k-means clustering with k-means++ seeding and Lloyd's iterations.
 *
 * Objective: minimise within-cluster sum of squares (inertia)
 *   J = Σₖ Σ_{x∈Cₖ} ‖x − μₖ‖²
 *
 * Quality is reported with three internal validity indices:
 *   • Silhouette s = (b − a)/max(a,b) ∈ [−1,1]  (cohesion vs. separation)
 *   • Calinski–Harabasz = [SSB/(k−1)] / [SSW/(n−k)]  (higher is better)
 *   • Davies–Bouldin = (1/k) Σ max_{j≠i} (σᵢ+σⱼ)/d(μᵢ,μⱼ)  (lower is better)
 *
 * Everything runs on z-scored features so a column measured in millions cannot
 * dominate a column measured in units.
 */

export interface ClusterInput {
  columns: string[];
  matrix: number[][]; // rows × columns, already aligned & complete
  rowIndices: number[];
  k: number;
  seed?: number;
}

function squaredDistance(a: number[], b: number[]): number {
  let acc = 0;
  for (let i = 0; i < a.length; i += 1) acc += (a[i] - b[i]) ** 2;
  return acc;
}

/** Rayleigh quotient λ = vᵀ M v / vᵀv — the eigenvalue estimate for power iteration. */
function rayleigh(matrix: number[][], vector: number[]): number {
  const dim = vector.length;
  let num = 0;
  let den = 0;
  for (let a = 0; a < dim; a += 1) {
    let acc = 0;
    for (let b = 0; b < dim; b += 1) acc += matrix[a][b] * vector[b];
    num += vector[a] * acc;
    den += vector[a] * vector[a];
  }
  return den === 0 ? 0 : num / den;
}

function kMeansPlusPlus(matrix: number[][], k: number, rand: () => number): number[][] {
  const first = Math.floor(rand() * matrix.length);
  const centroids: number[][] = [matrix[first].slice()];
  while (centroids.length < k) {
    const distances = matrix.map((point) => Math.min(...centroids.map((c) => squaredDistance(point, c))));
    const total = distances.reduce((a, b) => a + b, 0);
    if (total === 0) {
      centroids.push(matrix[Math.floor(rand() * matrix.length)].slice());
      continue;
    }
    let target = rand() * total;
    let index = 0;
    for (let i = 0; i < distances.length; i += 1) {
      target -= distances[i];
      if (target <= 0) {
        index = i;
        break;
      }
      index = i;
    }
    centroids.push(matrix[index].slice());
  }
  return centroids;
}

export function kMeans(input: ClusterInput, maxIterations = 100): { assignments: number[]; centroids: number[][]; iterations: number; inertia: number } {
  const { matrix, k, seed = 42 } = input;
  const n = matrix.length;
  const effectiveK = Math.max(2, Math.min(k, Math.max(2, n - 1)));
  const rand = mulberry32(seed);
  let centroids = kMeansPlusPlus(matrix, effectiveK, rand);
  let assignments = new Array<number>(n).fill(0);
  let iterations = 0;

  for (let iter = 0; iter < maxIterations; iter += 1) {
    iterations = iter + 1;
    let changed = false;
    for (let i = 0; i < n; i += 1) {
      let best = 0;
      let bestDist = Number.POSITIVE_INFINITY;
      for (let c = 0; c < centroids.length; c += 1) {
        const d = squaredDistance(matrix[i], centroids[c]);
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
      if (assignments[i] !== best) changed = true;
      assignments[i] = best;
    }
    if (!changed) break;

    const dim = matrix[0]?.length ?? 0;
    const sums: number[][] = Array.from({ length: effectiveK }, () => new Array<number>(dim).fill(0));
    const counts = new Array<number>(effectiveK).fill(0);
    for (let i = 0; i < n; i += 1) {
      counts[assignments[i]] += 1;
      for (let d = 0; d < dim; d += 1) sums[assignments[i]][d] += matrix[i][d];
    }
    centroids = sums.map((s, c) => (counts[c] === 0 ? centroids[c] : s.map((v) => v / counts[c])));
  }

  let inertia = 0;
  for (let i = 0; i < n; i += 1) inertia += squaredDistance(matrix[i], centroids[assignments[i]]);
  return { assignments, centroids, iterations, inertia };
}

/** Mean silhouette over all points. Distance matrices are capped at 4 000 points for speed. */
export function silhouetteScore(matrix: number[][], assignments: number[], sampleLimit = 4000): number {
  const n = matrix.length;
  if (n < 3) return 0;
  const rand = mulberry32(7);
  const idx = n <= sampleLimit ? matrix.map((_, i) => i) : Array.from({ length: sampleLimit }, () => Math.floor(rand() * n));
  const k = Math.max(...assignments) + 1;
  if (k < 2) return 0;

  let total = 0;
  for (const i of idx) {
    const clusterSizes = new Array<number>(k).fill(0);
    const clusterDist = new Array<number>(k).fill(0);
    for (let j = 0; j < n; j += 1) {
      if (j === i) continue;
      const d = Math.sqrt(squaredDistance(matrix[i], matrix[j]));
      clusterDist[assignments[j]] += d;
      clusterSizes[assignments[j]] += 1;
    }
    const own = assignments[i];
    const a = clusterSizes[own] > 0 ? clusterDist[own] / clusterSizes[own] : 0;
    let b = Number.POSITIVE_INFINITY;
    for (let c = 0; c < k; c += 1) {
      if (c === own || clusterSizes[c] === 0) continue;
      b = Math.min(b, clusterDist[c] / clusterSizes[c]);
    }
    if (!Number.isFinite(b)) continue;
    total += (b - a) / Math.max(a, b, 1e-9);
  }
  return idx.length > 0 ? total / idx.length : 0;
}

export function calinskiHarabasz(matrix: number[][], assignments: number[], centroids: number[][], inertia: number): number {
  const n = matrix.length;
  const k = centroids.length;
  if (k < 2 || n <= k || inertia === 0) return 0;
  const globalCentroid = matrix[0].map((_, d) => mean(matrix.map((row) => row[d])));
  let ssb = 0;
  const counts = new Array<number>(k).fill(0);
  for (const a of assignments) counts[a] += 1;
  for (let c = 0; c < k; c += 1) ssb += counts[c] * squaredDistance(centroids[c], globalCentroid);
  return (ssb / (k - 1)) / (inertia / (n - k));
}

export function daviesBouldin(matrix: number[][], assignments: number[], centroids: number[][]): number {
  const k = centroids.length;
  if (k < 2) return 0;
  const spreads = centroids.map((centroid, c) => {
    const members = matrix.filter((_, i) => assignments[i] === c);
    if (members.length === 0) return 0;
    return mean(members.map((m) => Math.sqrt(squaredDistance(m, centroid))));
  });
  let total = 0;
  for (let i = 0; i < k; i += 1) {
    let worst = 0;
    for (let j = 0; j < k; j += 1) {
      if (i === j) continue;
      const d = Math.sqrt(squaredDistance(centroids[i], centroids[j]));
      if (d === 0) continue;
      worst = Math.max(worst, (spreads[i] + spreads[j]) / d);
    }
    total += worst;
  }
  return total / k;
}

/**
 * Principal Component Analysis via the covariance matrix + deflated power iteration.
 * Gives a faithful 2-D picture of high-dimensional clusters without any library.
 */
export function projectTo2d(matrix: number[][]): { points: { x: number; y: number }[]; explained: [number, number] } {
  const n = matrix.length;
  const dim = matrix[0]?.length ?? 0;
  if (n === 0 || dim === 0) return { points: [], explained: [0, 0] };

  const means = new Array<number>(dim).fill(0);
  for (let d = 0; d < dim; d += 1) means[d] = mean(matrix.map((row) => row[d]));
  const centred = matrix.map((row) => row.map((v, d) => v - means[d]));

  const cov: number[][] = Array.from({ length: dim }, () => new Array<number>(dim).fill(0));
  const denom = Math.max(1, n - 1);
  for (let i = 0; i < n; i += 1) {
    for (let a = 0; a < dim; a += 1) {
      for (let b = a; b < dim; b += 1) {
        cov[a][b] += centred[i][a] * centred[i][b];
      }
    }
  }
  for (let a = 0; a < dim; a += 1) {
    for (let b = a; b < dim; b += 1) {
      cov[a][b] /= denom;
      cov[b][a] = cov[a][b];
    }
  }

  const totalVariance = cov.reduce((acc, row, i) => acc + (row[i] ?? 0), 0) || 1;
  const rand = mulberry32(11);
  const components: number[][] = [];
  const work = cov.map((row) => row.slice());
  for (let c = 0; c < Math.min(2, dim); c += 1) {
    let vector = new Array<number>(dim).fill(0).map(() => rand() + 0.1);
    for (let iter = 0; iter < 200; iter += 1) {
      const next = new Array<number>(dim).fill(0);
      for (let a = 0; a < dim; a += 1) {
        let acc = 0;
        for (let b = 0; b < dim; b += 1) acc += work[a][b] * vector[b];
        next[a] = acc;
      }
      const norm = Math.sqrt(next.reduce((acc, v) => acc + v * v, 0)) || 1;
      vector = next.map((v) => v / norm);
    }
    components.push(vector);
    // Rayleigh quotient λ = vᵀCv gives the eigenvalue; deflate C ← C − λvvᵀ
    const lambda = rayleigh(work, vector);
    for (let a = 0; a < dim; a += 1) {
      for (let b = 0; b < dim; b += 1) work[a][b] -= lambda * vector[a] * vector[b];
    }
  }

  const ev: number[] = [];
  for (let c = 0; c < Math.min(2, dim); c += 1) {
    const vector = components[c];
    let acc = 0;
    for (let a = 0; a < dim; a += 1) {
      let inner = 0;
      for (let b = 0; b < dim; b += 1) inner += cov[a][b] * vector[b];
      acc += vector[a] * inner;
    }
    ev.push(acc / totalVariance);
  }

  const points = centred.map((row) => {
    const pc1 = components[0] ? row.reduce((acc, v, d) => acc + v * components[0][d], 0) : 0;
    const pc2 = components[1] ? row.reduce((acc, v, d) => acc + v * components[1][d], 0) : 0;
    return { x: pc1, y: pc2 };
  });

  return { points, explained: [ev[0] ?? 0, ev[1] ?? 0] };
}

/** Full clustering pipeline: scale → k-means → validate → elbow sweep → PCA view. */
export function runClustering(input: ClusterInput): ClusterResult {
  const { columns, matrix, rowIndices } = input;
  const n = matrix.length;
  if (n < 4 || columns.length === 0) {
    return {
      k: input.k,
      columns,
      iterations: 0,
      inertia: 0,
      silhouette: 0,
      calinskiHarabasz: 0,
      daviesBouldin: 0,
      centroids: [],
      clusters: [],
      points: [],
      elbow: [],
      scaledColumns: columns,
    };
  }

  const scaled = columns.map((_, d) => {
    const col = matrix.map((row) => row[d]);
    const m = mean(col);
    const s = stdDev(col, true);
    return col.map((v) => (s === 0 ? 0 : (v - m) / s));
  });
  const scaledMatrix = scaled[0].map((_, i) => columns.map((_, d) => scaled[d][i]));

  const run = kMeans({ ...input, matrix: scaledMatrix }, 100);
  const k = run.centroids.length;
  const silhouette = silhouetteScore(scaledMatrix, run.assignments, n > 2500 ? 1200 : 4000);
  const ch = calinskiHarabasz(scaledMatrix, run.assignments, run.centroids, run.inertia);
  const db = daviesBouldin(scaledMatrix, run.assignments, run.centroids);
  const projection = projectTo2d(scaledMatrix);

  const clusters = run.centroids.map((centroid, id) => {
    const members = rowIndices.filter((_, i) => run.assignments[i] === id);
    const originalCentroid: Record<string, number> = {};
    columns.forEach((col, d) => {
      const values = matrix.map((row) => row[d]).filter((_, i) => run.assignments[i] === id);
      originalCentroid[col] = values.length > 0 ? mean(values) : 0;
    });
    return {
      id,
      size: members.length,
      pct: members.length / n,
      centroid: originalCentroid,
      members: members.slice(0, 200),
    };
  });

  const elbow: { k: number; inertia: number; silhouette: number }[] = [];
  const maxK = Math.min(8, Math.max(3, Math.floor(n / 8)));
  for (let kk = 2; kk <= maxK; kk += 1) {
    const trial = kMeans({ ...input, matrix: scaledMatrix, k: kk }, 60);
    elbow.push({
      k: kk,
      inertia: trial.inertia,
      silhouette: silhouetteScore(scaledMatrix, trial.assignments, n > 1500 ? 600 : 2000),
    });
  }

  const points = rowIndices.slice(0, 3000).map((rowIndex, i) => ({
    rowIndex,
    cluster: run.assignments[i] ?? 0,
    x: projection.points[i]?.x ?? 0,
    y: projection.points[i]?.y ?? 0,
    label: `row ${rowIndex + 1}`,
    features: Object.fromEntries(columns.map((col, d) => [col, matrix[i][d]])),
  }));

  return {
    k,
    columns,
    iterations: run.iterations,
    inertia: run.inertia,
    silhouette,
    calinskiHarabasz: ch,
    daviesBouldin: db,
    centroids: clusters.map((c) => c.centroid),
    clusters,
    points,
    elbow,
    scaledColumns: columns,
  };
}
