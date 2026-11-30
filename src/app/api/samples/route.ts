import { ApiError, handle, logActivity, ok, readJsonBody, requireUser } from "@/lib/api";
import { buildSample, SAMPLE_CATALOGUE } from "@/lib/samples";
import { recordsToTabular, runAnalysis } from "@/lib/analysis-runner";
import { createDataset } from "@/lib/dataset-service";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  return ok({ samples: SAMPLE_CATALOGUE });
});

interface SampleBody {
  key?: string;
  rowCount?: number;
}

export const POST = handle(async (request: Request) => {
  const user = await requireUser();
  const body = await readJsonBody<SampleBody>(request);
  const key = body.key ?? SAMPLE_CATALOGUE[0]?.key;
  if (!key) throw new ApiError("No sample dataset key was provided.", 400);

  const sample = buildSample(key, body.rowCount);
  const data = recordsToTabular(
    sample.rows.map((row) => Object.fromEntries(sample.headers.map((header, index) => [header, row[index] ?? ""]))),
    sample.headers,
  );
  data.fileType = "csv";
  data.delimiter = ",";

  const dataset = await createDataset({
    userId: user.id,
    data,
    name: sample.name,
    fileName: `${sample.key}.csv`,
    sizeBytes: Math.round(sample.rows.join("").length * 1.15),
    description: sample.description,
  });

  await logActivity(user.id, "dataset.sample", dataset.id, { key: sample.key, rows: sample.rows.length });
  const bundle = await runAnalysis(dataset.id, user.id, data.records);

  return ok({ dataset, insightCount: bundle.insights.length, quality: bundle.profile.quality.overall }, { status: 201 });
});
