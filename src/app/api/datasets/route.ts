import { ApiError, handle, logActivity, ok, requireAdmin, requireUser } from "@/lib/api";
import { MAX_UPLOAD_BYTES, parseUpload } from "@/lib/parsers";
import { createDataset, listDatasets } from "@/lib/dataset-service";
import { runAnalysis } from "@/lib/analysis-runner";

export const dynamic = "force-dynamic";

export const GET = handle(async (request: Request) => {
  const user = await requireUser();
  const url = new URL(request.url);
  const all = url.searchParams.get("all") === "1" && user.role === "admin";
  const items = await listDatasets(user.id, { all });
  return ok({ datasets: items });
});

const ALLOWED_EXTENSIONS = [".csv", ".tsv", ".txt", ".xlsx", ".xlsm"];

export const POST = handle(async (request: Request) => {
  const user = await requireUser();
  const form = await request.formData().catch(() => null);
  if (!form) throw new ApiError("Upload must be sent as multipart/form-data.", 400);

  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError("No file was attached to the upload.", 422);
  if (file.size === 0) throw new ApiError("The selected file is empty.", 422);
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ApiError(`File is ${(file.size / 1024 / 1024).toFixed(1)} MB — the limit is ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`, 413);
  }
  const lower = file.name.toLowerCase();
  if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    throw new ApiError("Unsupported file type. Upload a .csv, .tsv, .txt or .xlsx file.", 415);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const sheetName = typeof form.get("sheetName") === "string" ? (form.get("sheetName") as string) : undefined;
  const delimiter = typeof form.get("delimiter") === "string" ? (form.get("delimiter") as string) : undefined;

  const data = parseUpload(file.name, buffer, { sheetName, delimiter });
  if (data.headers.length === 0) throw new ApiError("No columns were detected. Check that the first row contains headers.", 422);
  if (data.records.length === 0) throw new ApiError("The file has a header row but no data rows.", 422);

  const requestedName = typeof form.get("name") === "string" ? (form.get("name") as string).trim() : "";
  const description = typeof form.get("description") === "string" ? (form.get("description") as string).trim() : "";

  const dataset = await createDataset({
    userId: user.id,
    data,
    name: requestedName || file.name.replace(/\.[^.]+$/, ""),
    fileName: file.name,
    sizeBytes: file.size,
    description: description || null,
  });

  await logActivity(user.id, "dataset.upload", dataset.id, { fileName: file.name, rows: data.totalDataRows, columns: data.headers.length });

  const bundle = await runAnalysis(dataset.id, user.id, data.records).catch((error) => {
    console.error("[analysis]", error);
    return null;
  });

  return ok(
    {
      dataset,
      analysis: bundle
        ? {
            quality: bundle.profile.quality,
            timings: bundle.profile.timings,
            durationMs: bundle.profile.totalDurationMs,
            insightCount: bundle.insights.length,
            missingCells: bundle.profile.missingCells,
            duplicates: bundle.profile.duplicate.duplicateRowCount,
          }
        : null,
      sheetNames: data.sheetNames ?? [],
      truncated: dataset.truncated,
      totalDataRows: data.totalDataRows,
    },
    { status: 201 },
  );
});


