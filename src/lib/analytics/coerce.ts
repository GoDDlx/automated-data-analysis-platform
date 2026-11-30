import type { ColumnKind } from "./types";

/** Values that should be treated as "no data" rather than as text. */
export const MISSING_TOKENS = new Set([
  "",
  "na",
  "n/a",
  "nan",
  "null",
  "none",
  "nil",
  "-",
  "--",
  "?",
  "missing",
  "unknown",
  "not available",
  "undefined",
  "#n/a",
  "#value!",
  "#ref!",
  "#div/0!",
]);

export function isMissingToken(raw: unknown): boolean {
  if (raw === null || raw === undefined) return true;
  const value = String(raw).trim().toLowerCase();
  return MISSING_TOKENS.has(value);
}

const NUMERIC_RE = /^[+-]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?([eE][+-]?\d+)?$/;
const CURRENCY_RE = /^[+-]?[$€£¥₹]\s?-?\d{1,3}(,\d{3})*(\.\d+)?$/;
const PERCENT_RE = /^[+-]?\d+(\.\d+)?\s?%$/;
const BOOL_TRUE = new Set(["true", "yes", "y", "t", "1", "on"]);
const BOOL_FALSE = new Set(["false", "no", "n", "f", "0", "off"]);
const DATE_PATTERNS: { regex: RegExp; parse: (s: string) => Date | null }[] = [
  { regex: /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/, parse: (s) => safeDate(s.replace(" ", "T")) },
  { regex: /^\d{2}\/\d{2}\/\d{4}$/, parse: (s) => { const [m, d, y] = s.split("/").map(Number); return safeDate(new Date(y, m - 1, d).toISOString()); } },
  { regex: /^\d{1,2}-[A-Za-z]{3}-\d{4}$/, parse: (s) => safeDate(s) },
  { regex: /^[A-Za-z]{3,9} \d{1,2},? \d{4}$/, parse: (s) => safeDate(s) },
  { regex: /^\d{4}\/\d{2}\/\d{2}$/, parse: (s) => safeDate(s) },
];

function safeDate(input: string): Date | null {
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Removes currency symbols, thousands separators, percentage signs and stray whitespace. */
export function parseNumeric(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  let value = String(raw).trim();
  if (value.length === 0) return null;
  const negative = /^\(.*\)$/.test(value);
  value = value.replace(/[()]/g, "");
  if (PERCENT_RE.test(value)) {
    const parsed = Number(value.replace(/[%\s]/g, ""));
    return Number.isFinite(parsed) ? parsed / 100 : null;
  }
  value = value.replace(/[$€£¥₹\s]/g, "");
  if (CURRENCY_RE.test(String(raw).trim()) || /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(value)) {
    value = value.replace(/,/g, "");
  }
  if (!NUMERIC_RE.test(value) && !/^[+-]?\d*\.?\d+([eE][+-]?\d+)?$/.test(value)) return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return negative ? -Math.abs(num) : num;
}

export function parseBoolean(raw: unknown): boolean | null {
  if (isMissingToken(raw)) return null;
  const value = String(raw).trim().toLowerCase();
  if (BOOL_TRUE.has(value)) return true;
  if (BOOL_FALSE.has(value)) return false;
  return null;
}

export function parseDate(raw: unknown): Date | null {
  if (isMissingToken(raw)) return null;
  const value = String(raw).trim();
  for (const pattern of DATE_PATTERNS) {
    if (pattern.regex.test(value)) {
      const date = pattern.parse(value);
      if (date) return date;
    }
  }
  // Excel serial date numbers (1900 date system) frequently survive ingestion as plain numbers.
  const numeric = parseNumeric(value);
  if (numeric !== null && numeric > 20000 && numeric < 60000 && Number.isInteger(numeric)) {
    const ms = Math.round((numeric - 25569) * 86400 * 1000);
    const date = new Date(ms);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return null;
}

/**
 * Column type detection.
 *
 * Strategy: sample up to `sampleSize` non-missing cells, classify each one, then
 * accept a type only when at least `threshold` of the sample agrees. The order of
 * testing matters — numeric before boolean before datetime before categorical —
 * because "0/1" columns are valid numbers *and* valid booleans.
 */
const IDENTIFIER_NAME = /(^|_)(id|ids|no|num|number|code|key|ref|sku|sn|index|serial|account|invoice|order_id)(_|$)|_id$/i;

export function detectColumnKind(
  values: unknown[],
  uniqueRatio: number,
  rowCount: number,
  meta: { name?: string; position?: number } = {},
): { kind: ColumnKind; confidence: number } {
  const sample = values.filter((v) => !isMissingToken(v)).slice(0, 400);
  if (sample.length === 0) return { kind: "text", confidence: 0 };

  let numeric = 0;
  let bool = 0;
  let date = 0;
  for (const v of sample) {
    if (parseBoolean(v) !== null) bool += 1;
    if (parseNumeric(v) !== null) numeric += 1;
    if (parseDate(v) !== null) date += 1;
  }
  const n = sample.length;
  const numericRatio = numeric / n;
  const boolRatio = bool / n;
  const dateRatio = date / n;
  const threshold = 0.9;

  if (dateRatio >= threshold) return { kind: "datetime", confidence: dateRatio };
  if (boolRatio >= threshold && numericRatio < 1) return { kind: "boolean", confidence: boolRatio };
  if (numericRatio >= threshold) {
    const parsed = sample.map((v) => parseNumeric(v)) as number[];
    const distinct = new Set(parsed).size;
    const allIntegers = parsed.every((v) => Number.isInteger(v));
    const looksLikeKey = Boolean(meta.name && IDENTIFIER_NAME.test(meta.name)) || meta.position === 0;
    // An identifier must be integer-valued, essentially unique, AND named/positioned like
    // a key. High-cardinality measures such as `price` or `revenue` stay numeric.
    if (distinct === sample.length && allIntegers && sample.length >= 20 && uniqueRatio > 0.98 && rowCount > 30 && looksLikeKey) {
      return { kind: "identifier", confidence: numericRatio * 0.8 };
    }
    return { kind: "numeric", confidence: numericRatio };
  }
  if (uniqueRatio <= 0.05 || distinct(sample) <= 25) return { kind: "categorical", confidence: 0.85 };
  if (averageLength(sample) > 60) return { kind: "text", confidence: 0.7 };
  return { kind: "categorical", confidence: 0.6 };
}

function distinct(values: unknown[]): number {
  return new Set(values.map((v) => String(v).trim().toLowerCase())).size;
}

function averageLength(values: unknown[]): number {
  const total = values.reduce<number>((acc, v) => acc + String(v).length, 0);
  return total / Math.max(1, values.length);
}

/** Coerces a raw cell into the canonical JS value for a detected column kind. */
export function coerceValue(raw: unknown, kind: ColumnKind): string | number | boolean | null {
  if (isMissingToken(raw)) return null;
  switch (kind) {
    case "numeric":
    case "identifier":
      return parseNumeric(raw);
    case "boolean":
      return parseBoolean(raw);
    case "datetime": {
      const date = parseDate(raw);
      return date ? date.toISOString() : null;
    }
    default:
      return String(raw).trim();
  }
}

export function formatNumber(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${(value / 1000).toFixed(1)}k`;
  if (abs >= 100) return value.toFixed(Math.min(digits, 1));
  if (abs >= 1) return value.toFixed(digits);
  return value.toPrecision(3);
}

export function formatPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}
