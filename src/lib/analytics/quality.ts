import { isMissingToken } from "./coerce";
import type { DuplicateReport } from "./types";

/**
 * Duplicate detection.
 *
 * Exact duplicates  → FNV-1a hash of the concatenated, trimmed cell values. Hashing
 *   keeps memory at O(n) instead of storing n full row strings.
 * Key duplicates    → same idea but only over the user-chosen business key columns.
 * Near duplicates   → pairwise Jaccard similarity of token sets on a bounded sample,
 *   which catches rows that differ only by casing/punctuation/whitespace.
 */

export function fnv1aHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 16777619) >>> 0;
    h2 = Math.imul(h2 + code + i, 2246822519) >>> 0;
  }
  return `${h1.toString(36)}${h2.toString(36)}`;
}

export function rowSignature(record: Record<string, unknown>, headers: string[]): string {
  const parts: string[] = [];
  for (const h of headers) {
    const v = record[h];
    parts.push(v === null || v === undefined ? "" : String(v).trim().toLowerCase());
  }
  return fnv1aHash(parts.join("\u0001"));
}

export function findDuplicates(records: Record<string, unknown>[], headers: string[], keyColumns?: string[]): DuplicateReport {
  const keyHeaders = keyColumns && keyColumns.length > 0 ? keyColumns.filter((c) => headers.includes(c)) : headers;
  const groups = new Map<string, number[]>();
  records.forEach((record, index) => {
    const signature = rowSignature(record, keyHeaders);
    const list = groups.get(signature);
    if (list) list.push(index);
    else groups.set(signature, [index]);
  });

  const duplicateGroups = [...groups.values()].filter((list) => list.length > 1);
  const duplicateRowCount = duplicateGroups.reduce((acc, list) => acc + list.length - 1, 0);
  const firstIndexes = duplicateGroups.map((list) => list[0]).slice(0, 200);

  return {
    duplicateRowCount,
    duplicateGroups: duplicateGroups.length,
    duplicatePct: records.length > 0 ? duplicateRowCount / records.length : 0,
    firstIndexes,
    keyColumns: keyHeaders,
    nearDuplicates: countNearDuplicates(records, headers),
  };
}

/** Jaccard similarity over token sets, evaluated on a bounded sample of row pairs. */
export function countNearDuplicates(records: Record<string, unknown>[], headers: string[]): number {
  const sample = records.slice(0, 800);
  const tokenSets = sample.map((record) => {
    const tokens = new Set<string>();
    for (const h of headers) {
      const v = record[h];
      if (isMissingToken(v)) continue;
      for (const token of String(v).toLowerCase().split(/[\s,;:/\\-]+/)) if (token.length > 1) tokens.add(token);
    }
    return tokens;
  });

  const signatureBuckets = new Map<string, number[]>();
  tokenSets.forEach((tokens, index) => {
    const sorted = [...tokens].sort();
    const key = fnv1aHash(sorted.filter((_, i) => i % 3 === 0).join("|"));
    const list = signatureBuckets.get(key) ?? [];
    list.push(index);
    signatureBuckets.set(key, list);
  });

  let near = 0;
  for (const bucket of signatureBuckets.values()) {
    if (bucket.length < 2 || bucket.length > 12) continue;
    for (let i = 0; i < bucket.length; i += 1) {
      for (let j = i + 1; j < bucket.length; j += 1) {
        const a = tokenSets[bucket[i]];
        const b = tokenSets[bucket[j]];
        if (!a || !b) continue;
        let intersection = 0;
        for (const token of a) if (b.has(token)) intersection += 1;
        const union = a.size + b.size - intersection;
        if (union > 0 && intersection / union >= 0.92) near += 1;
      }
    }
  }
  return near;
}

export interface MissingMatrixCell {
  column: string;
  missing: number;
  pct: number;
  pattern?: string;
}

/** Per-column missing counts plus the most common "missingness pattern" across rows. */
export function missingMatrix(records: Record<string, unknown>[], headers: string[]): { cells: MissingMatrixCell[]; patternCounts: { pattern: string; count: number; columns: string[] }[]; fullyEmptyRows: number } {
  const cells: MissingMatrixCell[] = headers.map((column) => {
    let missing = 0;
    for (const record of records) if (isMissingToken(record[column])) missing += 1;
    return { column, missing, pct: records.length > 0 ? missing / records.length : 0 };
  });

  const patternCounts = new Map<string, { count: number; columns: string[] }>();
  let fullyEmptyRows = 0;
  for (const record of records) {
    const missingColumns = headers.filter((h) => isMissingToken(record[h]));
    if (missingColumns.length === headers.length) fullyEmptyRows += 1;
    if (missingColumns.length === 0) continue;
    const key = missingColumns.join(" + ");
    const existing = patternCounts.get(key) ?? { count: 0, columns: missingColumns };
    existing.count += 1;
    patternCounts.set(key, existing);
  }

  return {
    cells,
    patternCounts: [...patternCounts.entries()]
      .map(([pattern, value]) => ({ pattern, ...value }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
    fullyEmptyRows,
  };
}

/** Detects inconsistent casing/whitespace inside a categorical column (a common dirty-data smell). */
export function detectFormattingIssues(values: string[]): { whitespace: number; caseVariants: number; examples: string[] } {
  let whitespace = 0;
  const normalised = new Map<string, Set<string>>();
  for (const raw of values) {
    if (raw === null || raw === undefined) continue;
    if (raw !== raw.trim()) whitespace += 1;
    const key = raw.trim().toLowerCase();
    if (key.length === 0) continue;
    const set = normalised.get(key) ?? new Set<string>();
    set.add(raw.trim());
    normalised.set(key, set);
  }
  const examples: string[] = [];
  let caseVariants = 0;
  for (const [, variants] of normalised) {
    if (variants.size > 1) {
      caseVariants += variants.size - 1;
      if (examples.length < 5) examples.push([...variants].join(" / "));
    }
  }
  return { whitespace, caseVariants, examples };
}
