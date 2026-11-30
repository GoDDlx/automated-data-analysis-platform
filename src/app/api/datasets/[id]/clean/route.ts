import { handle, logActivity, ok, readJsonBody, requireUser, ApiError } from "@/lib/api";
import { assertDatasetAccess, createDataset, loadColumnProfiles, loadLatestAnalysis, loadRecords } from "@/lib/dataset-service";
import { recordsToTabular, runAnalysis } from "@/lib/analysis-runner";
import { applyCleaning, buildCleaningIssues, DEFAULT_CLEANING_OPTIONS, type CleaningOptions } from "@/lib/analytics/cleaning";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface CleanBody {
  options?: Partial<CleaningOptions>;
  commit?: boolean;
  newName?: string;
}

/**
 * POST with `commit:false` returns a dry-run diff (issues + before/after counts).
 * POST with `commit:true` materialises a cleaned child dataset (version + 1),
 * re-runs the analytical pipeline on it and returns both dataset ids so the UI
 * can offer a side-by-side before/after comparison.
 */
export const POST = handle(async (request: Request, context: RouteContext) => {
  const user = await requireUser();
  const { id } = await context.params;
  const dataset = await assertDatasetAccess(id, user);
  const body = await readJsonBody<CleanBody>(request);

  const options: CleaningOptions = { ...DEFAULT_CLEANING_OPTIONS, ...(body.options ?? {}) };
  const records = await loadRecords(id);
  if (records.length === 0) throw new ApiError("This dataset has no stored rows.", 409);

  const analysis = await loadLatestAnalysis(id);
  const columns = analysis?.columns ?? (await loadColumnProfiles(id));
  if (columns.length === 0) throw new ApiError("Run the analysis once before cleaning this dataset.", 409);

  const issues = buildCleaningIssues(analysis ?? (await profileFallback(id, user.id, records)), records);
  const outcome = applyCleaning(records, columns, options);

  if (outcome.records.length === 0) {
    throw new ApiError("The selected cleaning rules would remove every row. Relax the missing-value or outlier strategy.", 422);
  }

  const response: Record<string, unknown> = {
    dryRun: !body.commit,
    actions: outcome.actions,
    stats: outcome.stats,
    issues,
    headersAfter: outcome.headers,
    preview: outcome.records.slice(0, 25),
  };

  if (body.commit) {
    const data = recordsToTabular(outcome.records, outcome.headers);
    data.fileType = dataset.fileType === "xlsx" ? "xlsx" : "csv";
    const child = await createDataset({
      userId: user.id,
      data,
      name: body.newName?.trim() || `${dataset.name} (cleaned v${dataset.version + 1})`,
      fileName: dataset.fileName.replace(/(\.[^.]+)?$/, "-cleaned$1"),
      sizeBytes: dataset.sizeBytes,
      description: `Cleaned derivative of "${dataset.name}". Actions: ${outcome.actions.join(" ")}`.slice(0, 600),
      parentId: dataset.id,
      version: dataset.version + 1,
    });
    const bundle = await runAnalysis(child.id, user.id, outcome.records);
    await logActivity(user.id, "dataset.clean", child.id, { parentId: dataset.id, stats: outcome.stats });
    response.dataset = child;
    response.qualityBefore = analysis?.quality ?? null;
    response.qualityAfter = bundle.profile.quality;
    response.durationMs = bundle.profile.totalDurationMs;
  }

  return ok(response);
});

async function profileFallback(datasetId: string, userId: string, records: Record<string, string>[]) {
  const bundle = await runAnalysis(datasetId, userId, records);
  return bundle.profile;
}
