/**
 * Dependency-free XLSX reader.
 *
 * An .xlsx file is a ZIP archive (OPC package) containing XML parts. Instead of
 * pulling in a heavyweight spreadsheet library we implement the two pieces we
 * actually need:
 *   1. a minimal ZIP reader (central directory walk + `inflateRawSync` for deflate)
 *   2. a streaming-ish spreadsheetML reader for `sharedStrings.xml`, `workbook.xml`
 *      and `worksheets/sheetN.xml`
 *
 * This keeps the whole ingestion path auditable, which matters for a final-year
 * project that has to explain its own algorithms.
 */
import { inflateRawSync } from "node:zlib";

export interface XlsxSheet {
  name: string;
  path: string;
}

export interface XlsxWorkbook {
  sheets: XlsxSheet[];
  entries: string[];
}

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

/** Walks the ZIP central directory and returns every entry name. */
function readCentralDirectory(buf: Buffer): { name: string; offset: number; method: number; compSize: number; size: number }[] {
  let eocd = -1;
  const min = Math.max(0, buf.length - 22);
  for (let i = buf.length - 22; i >= min; i -= 1) {
    if (buf.readUInt32LE(i) === EOCD_SIGNATURE) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Not a valid XLSX archive (end-of-central-directory record missing).");

  const count = buf.readUInt16LE(eocd + 10);
  let cursor = buf.readUInt32LE(eocd + 16);
  const entries: { name: string; offset: number; method: number; compSize: number; size: number }[] = [];

  for (let i = 0; i < count; i += 1) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== CENTRAL_SIGNATURE) break;
    const method = buf.readUInt16LE(cursor + 10);
    const compSize = buf.readUInt32LE(cursor + 20);
    const size = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localOffset = buf.readUInt32LE(cursor + 42);
    const name = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString("utf8");
    entries.push({ name, offset: localOffset, method, compSize, size });
    cursor += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function readEntry(buf: Buffer, entry: { offset: number; method: number; compSize: number; size: number }): Buffer {
  const local = entry.offset;
  if (buf.readUInt32LE(local) !== LOCAL_SIGNATURE) throw new Error(`Corrupt local header for entry at ${local}`);
  const nameLen = buf.readUInt16LE(local + 26);
  const extraLen = buf.readUInt16LE(local + 28);
  const start = local + 30 + nameLen + extraLen;
  const data = buf.subarray(start, start + entry.compSize);
  if (entry.method === 0) return data;
  if (entry.method === 8) return inflateRawSync(data);
  throw new Error(`Unsupported ZIP compression method ${entry.method}`);
}

export function openXlsx(buf: Buffer): XlsxWorkbook {
  const central = readCentralDirectory(buf);
  const byName = new Map(central.map((e) => [e.name, e]));

  const workbookEntry = byName.get("xl/workbook.xml");
  if (!workbookEntry) throw new Error("XLSX archive does not contain xl/workbook.xml");
  const workbookXml = readEntry(buf, workbookEntry).toString("utf8");

  const relsEntry = byName.get("xl/_rels/workbook.xml.rels");
  const rels = new Map<string, string>();
  if (relsEntry) {
    const relsXml = readEntry(buf, relsEntry).toString("utf8");
    const relRegex = /<Relationship\b[^>]*>/g;
    let match: RegExpExecArray | null;
    while ((match = relRegex.exec(relsXml)) !== null) {
      const id = /Id="([^"]+)"/.exec(match[0])?.[1];
      const target = /Target="([^"]+)"/.exec(match[0])?.[1];
      if (id && target) rels.set(id, target.replace(/^\/?xl\//, "").replace(/^\//, ""));
    }
  }

  const sheets: XlsxSheet[] = [];
  const sheetRegex = /<sheet\b[^>]*>/g;
  let match: RegExpExecArray | null;
  while ((match = sheetRegex.exec(workbookXml)) !== null) {
    const tag = match[0];
    const name = decodeXmlEntities(/name="([^"]*)"/.exec(tag)?.[1] ?? `Sheet${sheets.length + 1}`);
    const rid = /r:id="([^"]+)"/.exec(tag)?.[1];
    const target = rid ? rels.get(rid) : undefined;
    const path = target ? (target.startsWith("xl/") ? target : `xl/${target}`) : `xl/worksheets/sheet${sheets.length + 1}.xml`;
    if (byName.has(path)) sheets.push({ name, path });
  }

  return { sheets, entries: central.map((c) => c.name) };
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, "&");
}

/** Converts an Excel cell reference such as "AB12" to a zero-based column index. */
export function columnIndexFromRef(ref: string): number {
  const letters = ref.replace(/[0-9]/g, "").toUpperCase();
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, index - 1);
}

function readSharedStrings(buf: Buffer, byName: Map<string, { offset: number; method: number; compSize: number; size: number }>): string[] {
  const entry = byName.get("xl/sharedStrings.xml");
  if (!entry) return [];
  const xml = readEntry(buf, entry).toString("utf8");
  const strings: string[] = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let match: RegExpExecArray | null;
  while ((match = siRegex.exec(xml)) !== null) {
    const inner = match[1] ?? "";
    const parts: string[] = [];
    const tRegex = /<t[^>]*>([\s\S]*?)<\/t>/g;
    let t: RegExpExecArray | null;
    while ((t = tRegex.exec(inner)) !== null) parts.push(decodeXmlEntities(t[1] ?? ""));
    strings.push(parts.join(""));
  }
  return strings;
}

export interface XlsxGrid {
  headers: string[];
  rows: string[][];
  totalDataRows: number;
  truncated: boolean;
}

export function readXlsxSheet(buf: Buffer, sheetPath: string, maxRows = Number.POSITIVE_INFINITY): XlsxGrid {
  const central = readCentralDirectory(buf);
  const byName = new Map(central.map((e) => [e.name, e]));
  const entry = byName.get(sheetPath);
  if (!entry) throw new Error(`Worksheet part "${sheetPath}" not found inside the workbook.`);

  const shared = readSharedStrings(buf, byName);
  const xml = readEntry(buf, entry).toString("utf8");

  const grid: string[][] = [];
  const rowRegex = /<row\b([^>]*)>([\s\S]*?)<\/row>|<row\b([^>]*)\/>/g;
  let rowMatch: RegExpExecArray | null;
  let totalDataRows = 0;
  let truncated = false;

  while ((rowMatch = rowRegex.exec(xml)) !== null) {
    const inner = rowMatch[2] ?? "";
    const cells: string[] = [];
    const cellRegex = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRegex.exec(inner)) !== null) {
      const attrs = cellMatch[1] ?? "";
      const body = cellMatch[2] ?? "";
      const ref = /r="([A-Z]+[0-9]+)"/.exec(attrs)?.[1];
      const colIndex = ref ? columnIndexFromRef(ref) : cells.length;
      const type = /t="([^"]+)"/.exec(attrs)?.[1] ?? "n";
      let value = "";
      if (type === "inlineStr") {
        const parts: string[] = [];
        const tRegex = /<t[^>]*>([\s\S]*?)<\/t>/g;
        let t: RegExpExecArray | null;
        while ((t = tRegex.exec(body)) !== null) parts.push(decodeXmlEntities(t[1] ?? ""));
        value = parts.join("");
      } else if (type === "s") {
        const raw = /<v[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1];
        const idx = raw === undefined ? NaN : Number(raw);
        value = Number.isFinite(idx) ? (shared[idx] ?? "") : "";
      } else if (type === "b") {
        const raw = /<v[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "";
        value = raw.trim() === "1" ? "TRUE" : "FALSE";
      } else if (type === "e") {
        value = "";
      } else {
        const raw = /<v[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1];
        value = raw === undefined ? "" : decodeXmlEntities(raw);
      }
      while (cells.length < colIndex) cells.push("");
      cells[colIndex] = value;
    }
    if (cells.every((c) => c === "" || c === undefined)) continue;
    if (grid.length === 0) {
      grid.push(cells.map((c) => (c ?? "").trim()));
      continue;
    }
    totalDataRows += 1;
    if (grid.length - 1 < maxRows) grid.push(cells.map((c) => c ?? ""));
    else truncated = true;
  }

  const headers = (grid.shift() ?? []).map((h, i) => (h.length > 0 ? h : `column_${i + 1}`));
  const width = headers.length;
  const rows = grid.map((r) => {
    if (r.length === width) return r;
    if (r.length < width) return r.concat(new Array(width - r.length).fill(""));
    return r.slice(0, width);
  });

  return { headers, rows, totalDataRows, truncated };
}
