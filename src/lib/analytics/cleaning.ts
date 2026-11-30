import { isMissingToken, parseDate, parseNumeric } from "./coerce";
import { mean, median, modeOfStrings, quantile } from "./stats";
import { winsorise } from "./outliers";
import type { ColumnProfile, CleaningIssue, DatasetProfile } from "./types";

export interface CleaningOptions {
  removeDuplicates: boolean;
  removeEmptyRows: boolean;
  dropConstantColumns: boolean;
  dropColumnMissingAbove: number; // 0..1, 1 disables the rule
  missingStrategy: "none" | "drop-rows" | "mean" | "median" | "mode" | "zero" | "forward-fill";
  outlierStrategy: "none" | "drop" | "winsorise" | "cap-iqr";
  trimWhitespace: boolean;
  caseMode: "none" | "lower" | "upper" | "title";
  standardiseDates: boolean;
  roundDecimals: number | null;
}

export const DEFAULT_CLEANING_OPTIONS: CleaningOptions = {
  removeDuplicates: true,
  removeEmptyRows: true,
  dropConstantColumns: false,
  dropColumnMissingAbove: 0.6,
  missingStrategy: "median",
  outlierStrategy: "none",
  trimWhitespace: true,
  caseMode: "none",
  standardiseDates: true,
  roundDecimals: null,
};

export interface CleaningOutcome {
  records: Record<string, string>[];
  headers: string[];
  actions: string[];
  stats: {
    rowsBefore: number;
    rowsAfter: number;
    rowsRemoved: number;
    columnsBefore: number;
    columnsAfter: number;
    columnsRemoved: string[];
    duplicatesRemoved: number;
    outliersTreated: number;
    cellsImputed: number;
    cellsNormalised: number;
  };
}

/** Rule-based audit that turns the profile into an actionable issue list. */
export function buildCleaningIssues(profile: DatasetProfile, records: Record<string, string>[]): CleaningIssue[] {
  const issues: CleaningIssue[] = [];

  if (profile.duplicate.duplicateRowCount > 0) {
    issues.push({
      type: "duplicate",
      count: profile.duplicate.duplicateRowCount,
      pct: profile.duplicate.duplicatePct,
      severity: profile.duplicate.duplicatePct > 0.1 ? "high" : "medium",
      recommendation: `Remove ${profile.duplicate.duplicateRowCount} fully repeated row(s); they bias every aggregate.`,
      affectedRows: profile.duplicate.firstIndexes.slice(0, 50),
    });
  }

  for (const column of profile.columns) {
    if (column.missing > 0) {
      issues.push({
        type: "missing",
        column: column.name,
        count: column.missing,
        pct: column.missingPct,
        severity: column.missingPct > 0.4 ? "high" : column.missingPct > 0.1 ? "medium" : "low",
        recommendation:
          column.missingPct > 0.6
            ? `Drop "${column.name}" — only ${((1 - column.missingPct) * 100).toFixed(0)}% of values survive.`
            : column.kind === "numeric"
              ? `Impute "${column.name}" with the median (${column.numeric ? round(column.numeric.median) : "n/a"}); the median resists the outliers present in this column.`
              : `Impute "${column.name}" with the mode ("${column.categorical?.topValue ?? "n/a"}") or an explicit "Unknown" level.`,
      });
    }
    if (column.invalidCount > 0) {
      issues.push({
        type: "type",
        column: column.name,
        count: column.invalidCount,
        pct: column.invalidCount / Math.max(1, profile.rowCount),
        severity: "medium",
        recommendation: `${column.invalidCount} value(s) in "${column.name}" do not parse as ${column.kind}; they are treated as missing until corrected at source.`,
      });
    }
    if (column.unique <= 1 && column.count > 1) {
      issues.push({
        type: "constant",
        column: column.name,
        count: column.count,
        pct: 1,
        severity: "low",
        recommendation: `"${column.name}" is constant — safe to drop for modelling.`,
      });
    }
    if (column.numeric && column.numeric.iqrOutlierCount > 0) {
      issues.push({
        type: "outlier",
        column: column.name,
        count: column.numeric.iqrOutlierCount,
        pct: column.numeric.iqrOutlierPct,
        severity: column.numeric.iqrOutlierPct > 0.05 ? "medium" : "low",
        recommendation: `${column.numeric.iqrOutlierCount} value(s) fall outside [${round(column.numeric.iqrLowerFence)}, ${round(column.numeric.iqrUpperFence)}]. Winsorise (clamp) rather than delete unless they are proven errors.`,
        affectedRows: column.numeric.outliers.slice(0, 30).map((o) => o.rowIndex),
      });
    }
  }

  let whitespace = 0;
  for (const record of records.slice(0, 3000)) {
    for (const column of profile.columns) {
      const raw = record[column.name];
      if (typeof raw === "string" && raw !== raw.trim()) whitespace += 1;
    }
  }
  if (whitespace > 0) {
    issues.push({
      type: "whitespace",
      count: whitespace,
      pct: whitespace / Math.max(1, records.length * profile.columns.length),
      severity: "low",
      recommendation: "Trim leading/trailing whitespace so that grouping keys match exactly.",
    });
  }

  return issues.sort((a, b) => severityRank(b.severity) - severityRank(a.severity) || b.count - a.count);
}

function severityRank(severity: CleaningIssue["severity"]): number {
  return severity === "high" ? 3 : severity === "medium" ? 2 : 1;
}

/**
 * Applies the selected transformations and returns a brand-new record set.
 * The original dataset is never mutated — cleaning produces a versioned child
 * dataset so the analyst can always compare before/after.
 */
export function applyCleaning(
  records: Record<string, string>[],
  columns: ColumnProfile[],
  options: CleaningOptions,
): CleaningOutcome {
  const actions: string[] = [];
  let working = records.map((record) => ({ ...record }));
  let headers = columns.map((c) => c.name);
  const rowsBefore = working.length;
  const columnsBefore = headers.length;
  let duplicatesRemoved = 0;
  let cellsImputed = 0;
  let cellsNormalised = 0;
  let outliersTreated = 0;
  const columnsRemoved: string[] = [];

  // 1. Trim whitespace / unify casing -------------------------------------
  if (options.trimWhitespace || options.caseMode !== "none") {
    for (const record of working) {
      for (const header of headers) {
        const raw = record[header];
        if (typeof raw !== "string") continue;
        let value = options.trimWhitespace ? raw.trim().replace(/\s{2,}/g, " ") : raw;
        if (options.caseMode === "lower") value = value.toLowerCase();
        else if (options.caseMode === "upper") value = value.toUpperCase();
        else if (options.caseMode === "title") {
          value = value.replace(/\w\S*/g, (token) => token.charAt(0).toUpperCase() + token.slice(1).toLowerCase());
        }
        if (value !== raw) cellsNormalised += 1;
        record[header] = value;
      }
    }
    if (options.trimWhitespace) actions.push("Trimmed leading/trailing whitespace and collapsed repeated inner spaces.");
    if (options.caseMode !== "none") actions.push(`Applied ${options.caseMode}-case normalisation to all text values.`);
  }

  // 2. Standardise dates ----------------------------------------------------
  if (options.standardiseDates) {
    const dateColumns = columns.filter((c) => c.kind === "datetime");
    for (const column of dateColumns) {
      let changed = 0;
      for (const record of working) {
        const raw = record[column.name];
        if (isMissingToken(raw)) continue;
        const parsed = parseDate(raw);
        if (!parsed) continue;
        const iso = parsed.toISOString().slice(0, 10);
        if (iso !== raw) {
          record[column.name] = iso;
          changed += 1;
        }
      }
      if (changed > 0) {
        cellsNormalised += changed;
        actions.push(`Converted ${changed} value(s) in "${column.name}" to ISO-8601 (YYYY-MM-DD).`);
      }
    }
  }

  // 3. Drop empty rows ------------------------------------------------------
  if (options.removeEmptyRows) {
    const before = working.length;
    working = working.filter((record) => headers.some((header) => !isMissingToken(record[header])));
    const removed = before - working.length;
    if (removed > 0) actions.push(`Deleted ${removed} completely empty row(s).`);
  }

  // 4. Remove duplicates ----------------------------------------------------
  if (options.removeDuplicates) {
    const seen = new Set<string>();
    const before = working.length;
    working = working.filter((record) => {
      const signature = headers.map((header) => String(record[header] ?? "").trim().toLowerCase()).join("\u0001");
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    });
    duplicatesRemoved = before - working.length;
    if (duplicatesRemoved > 0) actions.push(`Removed ${duplicatesRemoved} exact duplicate row(s), keeping the first occurrence of each.`);
  }

  // 5. Drop sparse / constant columns ---------------------------------------
  if (options.dropColumnMissingAbove < 1) {
    for (const column of columns) {
      if (column.missingPct > options.dropColumnMissingAbove) {
        columnsRemoved.push(column.name);
        actions.push(`Dropped "${column.name}" — ${(column.missingPct * 100).toFixed(1)}% missing exceeds the ${(options.dropColumnMissingAbove * 100).toFixed(0)}% threshold.`);
      }
    }
  }
  if (options.dropConstantColumns) {
    for (const column of columns) {
      if (column.unique <= 1 && column.count > 1 && !columnsRemoved.includes(column.name)) {
        columnsRemoved.push(column.name);
        actions.push(`Dropped constant column "${column.name}".`);
      }
    }
  }
  if (columnsRemoved.length > 0) {
    headers = headers.filter((header) => !columnsRemoved.includes(header));
    working = working.map((record) => {
      const next: Record<string, string> = {};
      for (const header of headers) next[header] = record[header];
      return next;
    });
  }

  const remainingColumns = columns.filter((c) => headers.includes(c.name));

  // 6. Outlier treatment ----------------------------------------------------
  if (options.outlierStrategy !== "none") {
    for (const column of remainingColumns.filter((c) => c.kind === "numeric" && c.numeric && c.numeric.iqrOutlierCount > 0)) {
      const values = working.map((record) => parseNumeric(record[column.name]));
      if (options.outlierStrategy === "drop") {
        const stats = column.numeric;
        if (!stats) continue;
        const before = working.length;
        working = working.filter((record, index) => {
          const value = values[index];
          if (value === null) return true;
          return !(value < stats.iqrLowerFence || value > stats.iqrUpperFence);
        });
        const removed = before - working.length;
        outliersTreated += removed;
        if (removed > 0) actions.push(`Deleted ${removed} row(s) whose "${column.name}" value is an IQR outlier.`);
      } else if (options.outlierStrategy === "winsorise") {
        const present = values.filter((v): v is number => v !== null);
        const clamped = winsorise(present, 0.01, 0.99);
        let cursor = 0;
        working.forEach((record, index) => {
          if (values[index] === null) return;
          const newValue = clamped[cursor];
          cursor += 1;
          if (newValue !== undefined && newValue !== values[index]) {
            record[column.name] = String(round(newValue));
            outliersTreated += 1;
          }
        });
        actions.push(`Winsorised "${column.name}" to its 1st/99th percentile (${outliersTreated} value(s) clamped).`);
      } else {
        const stats = column.numeric;
        if (!stats) continue;
        working.forEach((record, index) => {
          const value = values[index];
          if (value === null) return;
          const capped = Math.min(stats.iqrUpperFence, Math.max(stats.iqrLowerFence, value));
          if (capped !== value) {
            record[column.name] = String(round(capped));
            outliersTreated += 1;
          }
        });
        actions.push(`Capped "${column.name}" at the Tukey fences [${round(stats.iqrLowerFence)}, ${round(stats.iqrUpperFence)}].`);
      }
    }
  }

  // 7. Missing-value handling ----------------------------------------------
  if (options.missingStrategy !== "none") {
    if (options.missingStrategy === "drop-rows") {
      const targetColumns = remainingColumns.filter((c) => c.missing > 0).map((c) => c.name);
      if (targetColumns.length > 0) {
        const before = working.length;
        working = working.filter((record) => targetColumns.every((name) => !isMissingToken(record[name])));
        const removed = before - working.length;
        if (removed > 0) actions.push(`Listwise deletion: removed ${removed} row(s) with any missing value in ${targetColumns.length} column(s).`);
      }
    } else {
      for (const column of remainingColumns) {
        if (column.missing === 0) continue;
        const values = working.map((record) => record[column.name]);
        let replacement = "";
        if (options.missingStrategy === "zero") {
          replacement = "0";
        } else if (column.kind === "numeric") {
          const numbers = values.map((v) => parseNumeric(v)).filter((v): v is number => v !== null);
          if (numbers.length === 0) continue;
          if (options.missingStrategy === "mean") replacement = String(round(mean(numbers)));
          else if (options.missingStrategy === "median") replacement = String(round(median(numbers)));
          else if (options.missingStrategy === "mode") {
            const { mode } = modeOfStrings(numbers.map((n) => String(n)));
            replacement = mode ?? String(round(median(numbers)));
          } else {
            // forward-fill: carry the last observed value down the column
            let last: string | null = null;
            for (const record of working) {
              const raw = record[column.name];
              if (isMissingToken(raw)) {
                if (last !== null) {
                  record[column.name] = last;
                  cellsImputed += 1;
                }
              } else {
                last = raw;
              }
            }
            continue;
          }
        } else {
          const present = values.filter((v) => !isMissingToken(v)).map((v) => String(v).trim());
          if (present.length === 0) continue;
          const { mode } = modeOfStrings(present);
          replacement = mode ?? present[0];
        }
        if (replacement === "") continue;
        let changed = 0;
        for (const record of working) {
          if (isMissingToken(record[column.name])) {
            record[column.name] = replacement;
            changed += 1;
          }
        }
        if (changed > 0) {
          cellsImputed += changed;
          actions.push(`${strategyLabel(options.missingStrategy)} imputation filled ${changed} gap(s) in "${column.name}" with ${replacement}.`);
        }
      }
    }
  }

  // 8. Rounding -------------------------------------------------------------
  if (options.roundDecimals !== null && Number.isFinite(options.roundDecimals)) {
    for (const column of remainingColumns.filter((c) => c.kind === "numeric")) {
      for (const record of working) {
        const value = parseNumeric(record[column.name]);
        if (value === null) continue;
        const rounded = Number(value.toFixed(options.roundDecimals));
        if (rounded !== value) {
          record[column.name] = String(rounded);
          cellsNormalised += 1;
        }
      }
    }
    actions.push(`Rounded numeric columns to ${options.roundDecimals} decimal place(s).`);
  }

  if (actions.length === 0) actions.push("No transformations were selected — the dataset is returned unchanged.");

  return {
    records: working,
    headers,
    actions,
    stats: {
      rowsBefore,
      rowsAfter: working.length,
      rowsRemoved: rowsBefore - working.length,
      columnsBefore,
      columnsAfter: headers.length,
      columnsRemoved,
      duplicatesRemoved,
      outliersTreated,
      cellsImputed,
      cellsNormalised,
    },
  };
}

function strategyLabel(strategy: CleaningOptions["missingStrategy"]): string {
  switch (strategy) {
    case "mean":
      return "Mean";
    case "median":
      return "Median";
    case "mode":
      return "Mode";
    case "zero":
      return "Zero";
    case "forward-fill":
      return "Forward-fill";
    default:
      return "Value";
  }
}

function round(value: number): number {
  return Math.round(value * 100000) / 100000;
}

/** Quantile helper re-exported for the cleaning UI previews. */
export function fenceFor(values: number[]): { lower: number; upper: number } {
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  return { lower: q1 - 1.5 * iqr, upper: q3 + 1.5 * iqr };
}
