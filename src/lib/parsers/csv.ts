/**
 * Hand-written delimited-text parser (CSV / TSV / semicolon separated).
 *
 * Why not a library? The parser below is a small deterministic state machine that
 * demonstrates exactly how tabular text becomes records:
 *   • RFC-4180 style quoting ("a,b" stays one field, "" is an escaped quote)
 *   • CR, LF and CRLF line endings, UTF-8 BOM stripping
 *   • delimiter sniffing based on the header line (commas, semicolons, tabs, pipes)
 *   • ragged-row padding so every record has the same width as the header
 */

export interface ParseResult {
  headers: string[];
  rows: string[][];
  totalDataRows: number;
  truncated: boolean;
  delimiter: string;
  blankLines: number;
}

const BOM = "\uFEFF";

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** Counts candidate delimiters outside of quoted regions and picks the most consistent one. */
export function detectDelimiter(text: string): string {
  const candidates = [",", ";", "\t", "|"];
  const lines: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < text.length && lines.length < 12; i += 1) {
    const ch = text[i];
    if (ch === '"') inQuotes = !inQuotes;
    if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (current.trim().length > 0) lines.push(current);
      current = "";
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      continue;
    }
    current += ch;
  }
  if (current.trim().length > 0) lines.push(current);

  let best = ",";
  let bestScore = -1;
  for (const d of candidates) {
    const counts = lines.map((line) => countOutsideQuotes(line, d));
    if (counts[0] === 0) continue;
    const consistent = counts.filter((c) => c === counts[0]).length;
    const score = consistent * 100 + counts[0];
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

function countOutsideQuotes(line: string, needle: string): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === needle && !inQuotes) count += 1;
  }
  return count;
}

export function parseDelimited(
  rawText: string,
  options: { delimiter?: string; maxRows?: number } = {},
): ParseResult {
  const text = stripBom(rawText);
  const delimiter = options.delimiter && options.delimiter.length > 0 ? options.delimiter : detectDelimiter(text);
  const maxRows = options.maxRows ?? Number.POSITIVE_INFINITY;

  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let inQuotes = false;
  let blankLines = 0;
  let totalDataRows = 0;
  let truncated = false;

  const endField = () => {
    record.push(field);
    field = "";
  };
  const endRecord = () => {
    endField();
    if (record.length === 1 && record[0].trim() === "") {
      blankLines += 1;
      record = [];
      return;
    }
    if (records.length === 0) {
      records.push(record);
    } else {
      totalDataRows += 1;
      if (records.length - 1 < maxRows) records.push(record);
      else truncated = true;
    }
    record = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === delimiter) {
      endField();
      continue;
    }
    if (ch === "\r") {
      if (text[i + 1] === "\n") i += 1;
      endRecord();
      continue;
    }
    if (ch === "\n") {
      endRecord();
      continue;
    }
    field += ch;
  }
  if (field.length > 0 || record.length > 0) endRecord();

  const headers = dedupeHeaders((records.shift() ?? []).map(normalizeHeader));
  const width = headers.length;
  const rows = records.map((r) => {
    if (r.length === width) return r;
    if (r.length < width) return r.concat(new Array(width - r.length).fill(""));
    return r.slice(0, width);
  });

  return { headers, rows, totalDataRows, truncated, delimiter, blankLines };
}

export function normalizeHeader(value: string): string {
  const cleaned = value.trim().replace(/\s+/g, " ");
  return cleaned.length > 0 ? cleaned : "column";
}

export function dedupeHeaders(headers: string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((h, i) => {
    let name = h.length > 0 ? h : `column_${i + 1}`;
    const count = seen.get(name.toLowerCase()) ?? 0;
    seen.set(name.toLowerCase(), count + 1);
    if (count > 0) name = `${name}_${count + 1}`;
    return name;
  });
}

/** Converts parallel arrays into keyed records (used by the analytics pipeline). */
export function toRecords(headers: string[], rows: string[][]): Record<string, string>[] {
  return rows.map((row) => {
    const record: Record<string, string> = {};
    for (let i = 0; i < headers.length; i += 1) record[headers[i]] = row[i] ?? "";
    return record;
  });
}
