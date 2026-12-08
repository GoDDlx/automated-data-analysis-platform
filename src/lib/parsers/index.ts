import { parseDelimited, toRecords, type ParseResult } from "./csv";
import { openXlsx, readXlsxSheet } from "./xlsx";
import { MAX_ROWS } from "../upload-limits";

export { MAX_ROWS, MAX_UPLOAD_BYTES } from "../upload-limits";

export interface TabularData {
  headers: string[];
  rows: string[][];
  records: Record<string, string>[];
  totalDataRows: number;
  storedRows: number;
  truncated: boolean;
  fileType: "csv" | "xlsx";
  delimiter?: string;
  sheetName?: string;
  sheetNames?: string[];
  blankLines: number;
}

export function detectFileType(fileName: string, buffer?: Buffer): "csv" | "xlsx" {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".xlsx") || lower.endsWith(".xlsm")) return "xlsx";
  if (buffer && buffer.length > 2 && buffer[0] === 0x50 && buffer[1] === 0x4b) return "xlsx";
  return "csv";
}

/** Parses an uploaded file (CSV/TSV or XLSX) into a uniform tabular structure. */
export function parseUpload(
  fileName: string,
  buffer: Buffer,
  options: { sheetName?: string; delimiter?: string; maxRows?: number } = {},
): TabularData {
  const maxRows = options.maxRows ?? MAX_ROWS;
  const fileType = detectFileType(fileName, buffer);

  if (fileType === "xlsx") {
    const workbook = openXlsx(buffer);
    if (workbook.sheets.length === 0) throw new Error("The workbook does not contain any readable worksheet.");
    const sheet =
      workbook.sheets.find((s) => s.name === options.sheetName) ?? workbook.sheets[0];
    const grid = readXlsxSheet(buffer, sheet.path, maxRows);
    return {
      headers: grid.headers,
      rows: grid.rows,
      records: toRecords(grid.headers, grid.rows),
      totalDataRows: grid.totalDataRows,
      storedRows: grid.rows.length,
      truncated: grid.truncated,
      fileType: "xlsx",
      sheetName: sheet.name,
      sheetNames: workbook.sheets.map((s) => s.name),
      blankLines: 0,
    };
  }

  const text = buffer.toString("utf8");
  if (text.trim().length === 0) throw new Error("The uploaded file is empty.");
  const parsed: ParseResult = parseDelimited(text, { delimiter: options.delimiter, maxRows });
  if (parsed.headers.length === 0) throw new Error("No header row could be detected in the file.");
  return {
    headers: parsed.headers,
    rows: parsed.rows,
    records: toRecords(parsed.headers, parsed.rows),
    totalDataRows: parsed.totalDataRows,
    storedRows: parsed.rows.length,
    truncated: parsed.truncated,
    fileType: "csv",
    delimiter: parsed.delimiter,
    blankLines: parsed.blankLines,
  };
}

/** Serialises records back to CSV (used by report / cleaned-data downloads). */
export function toCsv(headers: string[], rows: Record<string, unknown>[]): string {
  const escape = (value: unknown): string => {
    const s = value === null || value === undefined ? "" : String(value);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(escape).join(",")];
  for (const row of rows) lines.push(headers.map((h) => escape(row[h])).join(","));
  return lines.join("\r\n");
}
