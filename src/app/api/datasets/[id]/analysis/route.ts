import { handle, logActivity, ok, requireUser } from "@/lib/api";
import { assertDatasetAccess, loadAnalysisHistory, loadLatestAnalysis, loadInsights } from "@/lib/dataset-service";
import { runAnalysis } from "@/lib/analysis-runner";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const GET = handle(async (_request: Request, context: RouteContext) => {
  const user = await requireUser();
  const { id } = await context.params;
  await assertDatasetAccess(id, user);
  const [analysis, insights, history] = await Promise.all([loadLatestAnalysis(id), loadInsights(id), loadAnalysisHistory(id)]);
  return ok({ analysis, insights, history });
});

/** Re-runs the whole profiling + insight pipeline (idempotent, replaces previous run). */
export const POST = handle(async (_request: Request, context: RouteContext) => {
  const user = await requireUser();
  const { id } = await context.params;
  await assertDatasetAccess(id, user);
  const started = performance.now();
  const bundle = await runAnalysis(id, user.id);
  await logActivity(user.id, "dataset.analyse", id, { insights: bundle.insights.length, durationMs: bundle.profile.totalDurationMs });
  return ok({
    analysis: bundle.profile,
    insights: bundle.insights,
    cleaningIssues: bundle.cleaningIssues,
    wallClockMs: Math.round(performance.now() - started),
  });
});
