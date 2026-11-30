import type { TabularData } from "./parsers";
import { profileDataset } from "./analytics/pipeline";
import { generateInsights } from "./analytics/insights";
import { buildCleaningIssues } from "./analytics/cleaning";
import { loadRecords, persistAnalysis, assertDatasetAccess } from "./dataset-service";
import type { DatasetProfile, Insight } from "./analytics/types";

/** Turns stored rows back into the TabularData shape the profiler expects. */
export function recordsToTabular(records: Record<string, string>[], headers: string[]): TabularData {
  return {
    headers,
    rows: records.map((record) => headers.map((h) => record[h] ?? "")),
    records,
    totalDataRows: records.length,
    storedRows: records.length,
    truncated: false,
    fileType: "csv",
    blankLines: 0,
  };
}

export interface AnalysisBundle {
  profile: DatasetProfile;
  insights: Insight[];
  cleaningIssues: ReturnType<typeof buildCleaningIssues>;
}

/**
 * Runs the whole analytical pipeline for a dataset and persists the outcome
 * (column profiles, analysis run with stage timings, generated insights).
 */
export async function runAnalysis(datasetId: string, userId: string, recordsOverride?: Record<string, string>[]): Promise<AnalysisBundle> {
  const dataset = await assertDatasetAccess(datasetId, { id: userId, role: "analyst" });
  const records = recordsOverride ?? (await loadRecords(datasetId));
  if (records.length === 0) throw new Error("This dataset contains no stored rows to analyse.");

  const headers = Object.keys(records[0]);
  const data = recordsToTabular(records, headers.length > 0 ? headers : []);
  const profile = profileDataset(data);
  const insights = generateInsights(profile, records);
  const cleaningIssues = buildCleaningIssues(profile, records);

  await persistAnalysis({ datasetId, userId, profile, insights });
  void dataset;

  return { profile, insights, cleaningIssues };
}
