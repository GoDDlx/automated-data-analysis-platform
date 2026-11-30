import { handle, ok, requireUser } from "@/lib/api";
import { assertDatasetAccess, loadRowsPage } from "@/lib/dataset-service";
import { isMissingToken } from "@/lib/analytics/coerce";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** Paged, searchable preview of the raw stored rows. */
export const GET = handle(async (request: Request, context: RouteContext) => {
  const user = await requireUser();
  const { id } = await context.params;
  const dataset = await assertDatasetAccess(id, user);

  const url = new URL(request.url);
  const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0) || 0);
  const limit = Math.min(500, Math.max(1, Number(url.searchParams.get("limit") ?? 25) || 25));
  const search = (url.searchParams.get("q") ?? "").trim().toLowerCase();

  const { rows, total } = await loadRowsPage(id, search ? 0 : offset, search ? 500 : limit);
  const filtered = search
    ? rows.filter((row) => Object.values(row.data).some((value) => String(value ?? "").toLowerCase().includes(search)))
    : rows;

  const paged = search ? filtered.slice(offset, offset + limit) : filtered;

  return ok({
    rows: paged.map((row) => ({
      rowIndex: row.rowIndex,
      data: row.data,
      missingCells: Object.values(row.data).filter((value) => isMissingToken(value)).length,
    })),
    total: search ? filtered.length : total,
    offset,
    limit,
    datasetName: dataset.name,
    searching: Boolean(search),
  });
});
