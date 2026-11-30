"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, downloadText, formatBytes, shortNumber, timeAgo } from "@/lib/client";
import { AppShell, PageHeading, type SessionUser } from "@/components/shell";
import {
  Alert, Badge, Button, Card, CardHeader, EmptyState, Explainer, Field, Icon, Input,
  KeyValue, ProgressBar, Select, Skeleton, Stat, Tabs, Textarea, Toggle, cn, severityTone, useToast,
} from "@/components/ui";
import { CategoryBarChart as Bar, ChartFrame, Gauge, HistogramChart, QualityBars, ScatterFitChart, SharePieChart, TrendChart } from "@/components/charts";
import { AlgorithmsPanel, EdaPanel } from "./workspace-models";
import type { CleaningIssue, DatasetProfile, Insight } from "@/lib/analytics/types";

interface DatasetRow {
  id: string;
  name: string;
  fileName: string;
  fileType: string;
  sheetName: string | null;
  delimiter: string | null;
  rowCount: number;
  columnCount: number;
  sizeBytes: number;
  storedRows: number;
  truncated: boolean;
  status: string;
  version: number;
  parentId: string | null;
  description: string | null;
  createdAt: string;
  analyzedAt: string | null;
}

interface DetailResponse {
  dataset: DatasetRow;
  analysis: DatasetProfile | null;
  insights: Insight[];
  modelRuns: { id: string; task: string; title: string; metrics: Record<string, unknown>; durationMs: number; createdAt: string }[];
  versions: { id: string; name: string; version: number; rowCount: number; createdAt: string }[];
}

type TabKey = "overview" | "preview" | "cleaning" | "eda" | "algorithms" | "insights" | "report";

export function Workspace({ user, datasetId }: { user: SessionUser; datasetId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [detail, setDetail] = useState<DetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("overview");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      setDetail(await api<DetailResponse>(`/api/datasets/${datasetId}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this dataset.");
    }
  }, [datasetId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("tab") as TabKey | null;
    if (requested && ["overview", "preview", "cleaning", "eda", "algorithms", "insights", "report"].includes(requested)) {
      setTab(requested);
    }
  }, []);

  async function rerunAnalysis() {
    setBusy(true);
    try {
      const result = await api<{ wallClockMs: number; insights: Insight[] }>(`/api/datasets/${datasetId}/analysis`, { method: "POST" });
      toast.push(`Pipeline re-run: ${result.insights.length} findings in ${result.wallClockMs} ms.`, "signal");
      await load();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Analysis failed.", "rose");
    } finally {
      setBusy(false);
    }
  }

  async function removeDataset() {
    setBusy(true);
    try {
      await api(`/api/datasets/${datasetId}`, { method: "DELETE" });
      toast.push("Dataset deleted.", "signal");
      router.push("/datasets");
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Delete failed.", "rose");
      setBusy(false);
    }
  }

  if (error) {
    return (
      <AppShell user={user} breadcrumb={<span className="text-sm text-mist-400">Dataset</span>}>
        <Alert tone="rose" title="Cannot open this dataset">{error}</Alert>
        <div className="mt-4"><Link href="/datasets"><Button variant="outline" icon="arrow">Back to library</Button></Link></div>
      </AppShell>
    );
  }

  if (!detail) {
    return (
      <AppShell user={user} breadcrumb={<span className="text-sm text-mist-400">Loading dataset…</span>}>
        <div className="space-y-4">
          <Skeleton className="h-24" />
          <div className="grid gap-4 lg:grid-cols-3"><Skeleton className="h-64" /><Skeleton className="h-64" /><Skeleton className="h-64" /></div>
        </div>
      </AppShell>
    );
  }

  const { dataset, analysis, insights, modelRuns, versions } = detail;

  return (
    <AppShell
      user={user}
      breadcrumb={
        <div className="flex items-center gap-2">
          <Link href="/datasets" className="text-[11px] text-mist-500 hover:text-signal">Datasets</Link>
          <Icon name="arrow" className="h-3 w-3 text-mist-600" />
          <span className="heading truncate text-sm font-semibold text-mist-100">{dataset.name}</span>
        </div>
      }
    >
      <PageHeading
        title={dataset.name}
        description={dataset.description ?? `${dataset.fileName} · ${shortNumber(dataset.rowCount)} records · ${dataset.columnCount} columns`}
        badge={
          <>
            <Badge tone={dataset.status === "analysed" ? "signal" : "amber"}>{dataset.status === "analysed" ? "analysed" : "not analysed yet"}</Badge>
            {dataset.version > 1 ? <Badge tone="violet">v{dataset.version} · cleaned derivative</Badge> : null}
            {dataset.truncated ? <Badge tone="amber">row cap reached</Badge> : null}
          </>
        }
        actions={
          <>
            <Button variant="outline" size="sm" icon="refresh" loading={busy} onClick={() => void rerunAnalysis()}>Re-run analysis</Button>
            <Button variant="danger" size="sm" icon="trash" onClick={() => { if (window.confirm(`Delete "${dataset.name}" and all derived analyses?`)) void removeDataset(); }}>Delete</Button>
          </>
        }
      />

      {dataset.parentId ? (
        <Alert tone="sky" title="Cleaned derivative">
          This dataset was produced by the cleaning module. <Link className="underline decoration-signal/60" href={`/datasets/${dataset.parentId}`}>Open the original version</Link> to compare before and after.
        </Alert>
      ) : null}

      <Tabs<TabKey>
        className="mt-5"
        value={tab}
        onChange={setTab}
        items={[
          { value: "overview", label: "Overview", icon: "gauge" },
          { value: "preview", label: "Preview", icon: "table" },
          { value: "cleaning", label: "Cleaning", icon: "broom", badge: analysis ? analysis.columns.filter((c) => c.missing > 0).length + (analysis.duplicate.duplicateRowCount > 0 ? 1 : 0) : undefined },
          { value: "eda", label: "EDA", icon: "chart" },
          { value: "algorithms", label: "Algorithms", icon: "brain", badge: modelRuns.length },
          { value: "insights", label: "Insights", icon: "spark", badge: insights.length },
          { value: "report", label: "Report", icon: "doc" },
        ]}
      />

      <div className="mt-5">
        {tab === "overview" ? <OverviewPanel dataset={dataset} analysis={analysis} insights={insights} versions={versions} /> : null}
        {tab === "preview" ? <PreviewPanel datasetId={datasetId} headers={analysis?.columns.map((c) => c.name) ?? []} kinds={Object.fromEntries((analysis?.columns ?? []).map((c) => [c.name, c.kind]))} /> : null}
        {tab === "cleaning" ? <CleaningPanel dataset={dataset} analysis={analysis} onCreated={(id) => router.push(`/datasets/${id}`)} /> : null}
        {tab === "eda" ? <EdaPanel datasetId={datasetId} profiles={analysis?.columns ?? []} analysis={analysis} /> : null}
        {tab === "algorithms" ? <AlgorithmsPanel datasetId={datasetId} profiles={analysis?.columns ?? []} runs={modelRuns} /> : null}
        {tab === "insights" ? <InsightsPanel insights={insights} analysis={analysis} onRefresh={() => void rerunAnalysis()} busy={busy} /> : null}
        {tab === "report" ? <ReportPanel datasetId={datasetId} dataset={dataset} analysis={analysis} insightCount={insights.length} /> : null}
      </div>
    </AppShell>
  );
}

/* -------------------------------------------------------------- overview */

function OverviewPanel({ dataset, analysis, insights, versions }: { dataset: DatasetRow; analysis: DatasetProfile | null; insights: Insight[]; versions: DetailResponse["versions"] }) {
  if (!analysis) {
    return (
      <Card>
        <EmptyState
          icon="gauge"
          title="This dataset has not been profiled yet"
          description="Press “Re-run analysis” in the header to execute the full pipeline: type detection, descriptive statistics, duplicate audit, correlation matrix and the insight engine."
        />
      </Card>
    );
  }

  const typeCounts = analysis.columns.reduce<Record<string, number>>((acc, column) => {
    acc[column.kind] = (acc[column.kind] ?? 0) + 1;
    return acc;
  }, {});
  const severityCounts = ["critical", "warning", "positive", "info"].map((severity) => ({ name: severity, value: insights.filter((i) => i.severity === severity).length })).filter((entry) => entry.value > 0);
  const timings = Object.entries(analysis.timings);
  const maxTiming = Math.max(1, ...timings.map(([, value]) => value));

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total records" value={shortNumber(analysis.rowCount)} hint={`${dataset.storedRows.toLocaleString()} stored for row-level inspection`} icon="table" tone="signal" />
        <Stat label="Columns" value={shortNumber(analysis.columnCount)} hint={`${analysis.numericColumns.length} numeric · ${analysis.categoricalColumns.length} categorical · ${analysis.datetimeColumns.length} datetime`} icon="grid" tone="sky" />
        <Stat label="Missing values" value={shortNumber(analysis.missingCells)} hint={`${(analysis.missingPct * 100).toFixed(2)}% of all cells`} icon="alert" tone={analysis.missingCells > 0 ? "amber" : "lime"} />
        <Stat label="Duplicate records" value={shortNumber(analysis.duplicate.duplicateRowCount)} hint={`${analysis.duplicate.duplicateGroups} repeated group(s)${analysis.duplicate.nearDuplicates > 0 ? ` · ${analysis.duplicate.nearDuplicates} near-duplicate pair(s)` : ""}`} icon="refresh" tone={analysis.duplicate.duplicateRowCount > 0 ? "rose" : "lime"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader icon="gauge" title="Data quality" subtitle="Composite score across six classic dimensions." />
          <div className="flex flex-col items-center gap-5 p-5">
            <Gauge value={analysis.quality.overall} label="quality score" size={150} />
            <div className="w-full"><QualityBars breakdown={analysis.quality.breakdown} /></div>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader icon="clock" title="Performance evaluation" subtitle={`${analysis.totalDurationMs} ms end-to-end for ${shortNumber(analysis.rowCount)} rows · ${analysis.totalDurationMs > 0 ? shortNumber(Math.round((analysis.rowCount / analysis.totalDurationMs) * 1000)) : 0} rows/second.`} />
          <div className="space-y-4 p-5">
            <div className="space-y-2">
              {timings.map(([stage, ms]) => (
                <div key={stage} className="flex items-center gap-3">
                  <span className="num w-32 shrink-0 text-[11px] text-mist-400">{stage}</span>
                  <ProgressBar value={ms} max={maxTiming} tone={stage === "total" ? "signal" : "sky"} className="flex-1" />
                  <span className="num w-20 shrink-0 text-right text-[11px] text-mist-200">{ms.toFixed(2)} ms</span>
                </div>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <MiniStat label="In-memory footprint" value={`${analysis.memoryFootprintKb.toFixed(0)} KB`} hint="Approximate parsed table size" />
              <MiniStat label="Throughput" value={`${analysis.totalDurationMs > 0 ? shortNumber(Math.round((analysis.rowCount / analysis.totalDurationMs) * 1000)) : 0}/s`} hint="Rows profiled per second" />
              <MiniStat label="Source file" value={formatBytes(dataset.sizeBytes)} hint={dataset.fileType.toUpperCase()} />
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartFrame title="Column type distribution" subtitle="Automatic detection sampled up to 400 cells per column." height={240}>
          <SharePieChart data={Object.entries(typeCounts).map(([name, value]) => ({ name, value }))} />
        </ChartFrame>
        <ChartFrame title="Missing values by column" subtitle="Only columns with at least one gap are shown." height={240}>
          {analysis.columns.some((c) => c.missing > 0) ? (
            <Bar data={analysis.columns.filter((c) => c.missing > 0).slice(0, 10).map((c) => ({ name: c.name.length > 16 ? `${c.name.slice(0, 15)}…` : c.name, value: c.missing }))} horizontal />
          ) : (
            <div className="flex h-full items-center justify-center text-[12px] text-mist-500">No missing values — every cell is populated.</div>
          )}
        </ChartFrame>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader icon="table" title="Dataset metadata" />
          <div className="p-5">
            <KeyValue
              items={[
                { label: "File name", value: dataset.fileName },
                { label: "Format", value: `${dataset.fileType.toUpperCase()}${dataset.delimiter ? ` · delimiter "${dataset.delimiter === "\t" ? "TAB" : dataset.delimiter}"` : ""}` },
                { label: "Worksheet", value: dataset.sheetName ?? "—" },
                { label: "Version", value: `v${dataset.version}${dataset.parentId ? " (cleaned derivative)" : ""}` },
                { label: "Uploaded", value: timeAgo(dataset.createdAt) },
                { label: "Last analysed", value: dataset.analyzedAt ? timeAgo(dataset.analyzedAt) : "never" },
              ]}
            />
          </div>
        </Card>

        <Card>
          <CardHeader icon="layers" title="Version lineage" subtitle="Cleaning never mutates the source — it creates a child version." />
          {versions.length === 0 ? (
            <p className="px-5 py-6 text-center text-[11.5px] text-mist-500">No cleaned derivatives yet. Open the Cleaning tab to create one.</p>
          ) : (
            <ul className="divide-y divide-line-soft">
              {versions.map((version) => (
                <li key={version.id}>
                  <Link href={`/datasets/${version.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-white/3">
                    <Badge tone="violet">v{version.version}</Badge>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-mist-200">{version.name}</span>
                    <span className="num text-[11px] text-mist-500">{shortNumber(version.rowCount)} rows · {timeAgo(version.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function MiniStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="surface-flat px-3.5 py-3">
      <p className="text-[10px] uppercase tracking-[0.12em] text-mist-500">{label}</p>
      <p className="num mt-1 text-[15px] font-semibold text-mist-50">{value}</p>
      {hint ? <p className="mt-0.5 text-[10.5px] text-mist-500">{hint}</p> : null}
    </div>
  );
}

/* --------------------------------------------------------------- preview */

interface PreviewRow {
  rowIndex: number;
  data: Record<string, unknown>;
  missingCells: number;
}

function PreviewPanel({ datasetId, headers, kinds }: { datasetId: string; headers: string[]; kinds: Record<string, string> }) {
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ offset: String(offset), limit: String(pageSize) });
      if (search) params.set("q", search);
      const result = await api<{ rows: PreviewRow[]; total: number }>(`/api/datasets/${datasetId}/rows?${params.toString()}`);
      setRows(result.rows);
      setTotal(result.total);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [datasetId, offset, pageSize, search]);

  useEffect(() => { void load(); }, [load]);

  const columns = headers.length > 0 ? headers : Object.keys(rows[0]?.data ?? {});
  const page = Math.floor(offset / pageSize) + 1;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <Card>
      <CardHeader
        icon="table"
        title="Raw data preview"
        subtitle={`${shortNumber(total)} stored row(s) · missing cells are highlighted in amber.`}
        action={
          <div className="flex items-center gap-2">
            <Select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setOffset(0); }} className="h-8 w-24 text-xs" aria-label="Rows per page">
              {[10, 25, 50, 100].map((size) => <option key={size} value={size}>{size} / page</option>)}
            </Select>
          </div>
        }
      />
      <div className="flex flex-col gap-2 border-b border-line-soft p-3 sm:flex-row">
        <div className="relative flex-1">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mist-500" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { setSearch(query.trim()); setOffset(0); } }} placeholder="Search inside the first 500 stored rows and press Enter…" className="h-9 pl-9 text-xs" aria-label="Search rows" />
        </div>
        {search ? <Button variant="ghost" size="sm" icon="close" onClick={() => { setSearch(""); setQuery(""); setOffset(0); }}>Clear “{search}”</Button> : null}
      </div>

      {loading ? (
        <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-9" />)}</div>
      ) : rows.length === 0 ? (
        <EmptyState icon="table" title="No rows to show" description={search ? "No stored row matches that search term." : "This dataset has no stored rows."} />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-[11.5px]">
              <thead className="sticky top-0 bg-ink-850/95 backdrop-blur">
                <tr className="border-b border-line text-left">
                  <th className="num px-3 py-2.5 font-medium text-mist-500">#</th>
                  {columns.map((column) => (
                    <th key={column} className="px-3 py-2.5 font-medium text-mist-200">
                      <span className="block max-w-[190px] truncate" title={column}>{column}</span>
                      <span className={cn("mt-0.5 block text-[9.5px] uppercase tracking-[0.1em]", kindColor(kinds[column]))}>{kinds[column] ?? "value"}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.rowIndex} className="border-b border-line-soft/50 hover:bg-white/3">
                    <td className="num px-3 py-2 text-mist-600">{row.rowIndex + 1}</td>
                    {columns.map((column) => {
                      const raw = row.data[column];
                      const empty = raw === null || raw === undefined || String(raw).trim() === "";
                      return (
                        <td key={column} className={cn("max-w-[220px] truncate px-3 py-2", empty ? "bg-amber/8 text-amber" : "text-mist-300")} title={empty ? "missing value" : String(raw)}>
                          {empty ? <span className="text-[10px] uppercase tracking-wider">missing</span> : String(raw)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col items-center justify-between gap-3 border-t border-line-soft p-3 sm:flex-row">
            <p className="num text-[11px] text-mist-500">Page {page} of {pages} · showing {rows.length} of {shortNumber(total)}</p>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - pageSize))}>Previous</Button>
              <Button size="sm" variant="outline" disabled={offset + pageSize >= total} onClick={() => setOffset(offset + pageSize)}>Next</Button>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}

function kindColor(kind?: string): string {
  switch (kind) {
    case "numeric": return "text-signal";
    case "categorical": return "text-sky";
    case "boolean": return "text-lime";
    case "datetime": return "text-violet";
    case "identifier": return "text-amber";
    default: return "text-mist-500";
  }
}

/* -------------------------------------------------------------- cleaning */

interface CleaningOptions {
  removeDuplicates: boolean;
  removeEmptyRows: boolean;
  dropConstantColumns: boolean;
  dropColumnMissingAbove: number;
  missingStrategy: "none" | "drop-rows" | "mean" | "median" | "mode" | "zero" | "forward-fill";
  outlierStrategy: "none" | "drop" | "winsorise" | "cap-iqr";
  trimWhitespace: boolean;
  caseMode: "none" | "lower" | "upper" | "title";
  standardiseDates: boolean;
  roundDecimals: number | null;
}

const DEFAULTS: CleaningOptions = {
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

interface CleaningResponse {
  actions: string[];
  stats: { rowsBefore: number; rowsAfter: number; rowsRemoved: number; columnsBefore: number; columnsAfter: number; columnsRemoved: string[]; duplicatesRemoved: number; outliersTreated: number; cellsImputed: number; cellsNormalised: number };
  issues: CleaningIssue[];
  preview: Record<string, string>[];
  dataset?: { id: string; name: string };
  qualityAfter?: { overall: number; breakdown: { label: string; score: number; detail: string }[] };
  qualityBefore?: { overall: number } | null;
}

function CleaningPanel({ dataset, analysis, onCreated }: { dataset: DatasetRow; analysis: DatasetProfile | null; onCreated: (id: string) => void }) {
  const toast = useToast();
  const [options, setOptions] = useState<CleaningOptions>(DEFAULTS);
  const [result, setResult] = useState<CleaningResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [committed, setCommitted] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const issues = analysis ? buildIssues(analysis) : [];

  async function run(commit: boolean) {
    setBusy(true);
    setError(null);
    try {
      const payload = await api<CleaningResponse>(`/api/datasets/${dataset.id}/clean`, { method: "POST", body: JSON.stringify({ options, commit }) });
      setResult(payload);
      if (commit && payload.dataset) {
        setCommitted(payload.dataset.id);
        toast.push(`Cleaned version created: ${payload.dataset.name}`, "signal");
      } else {
        toast.push(`Dry run complete — ${payload.actions.length} transformation(s) would apply.`, "sky");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Cleaning failed.";
      setError(message);
      toast.push(message, "rose");
    } finally {
      setBusy(false);
    }
  }

  if (!analysis) {
    return <Card><EmptyState icon="broom" title="Run the analysis first" description="Cleaning rules are derived from the column profiles produced by the analysis pipeline." /></Card>;
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
      <div className="space-y-4">
        <Card>
          <CardHeader icon="broom" title="Cleaning rules" subtitle="Choose the transformations, preview the diff, then materialise a new version." />
          <div className="space-y-3.5 p-4">
            <RuleRow label="Remove duplicate rows" hint="Keeps the first occurrence of each identical record." checked={options.removeDuplicates} onChange={(v) => setOptions({ ...options, removeDuplicates: v })} />
            <RuleRow label="Delete fully empty rows" hint="Rows where every cell is missing." checked={options.removeEmptyRows} onChange={(v) => setOptions({ ...options, removeEmptyRows: v })} />
            <RuleRow label="Trim whitespace" hint="Strips leading/trailing spaces and collapses repeats." checked={options.trimWhitespace} onChange={(v) => setOptions({ ...options, trimWhitespace: v })} />
            <RuleRow label="Standardise dates to ISO-8601" hint="Rewrites 12/03/2024 as 2024-03-12." checked={options.standardiseDates} onChange={(v) => setOptions({ ...options, standardiseDates: v })} />
            <RuleRow label="Drop constant columns" hint="Columns with a single distinct value." checked={options.dropConstantColumns} onChange={(v) => setOptions({ ...options, dropConstantColumns: v })} />

            <Field label="Missing-value strategy" hint="Median and mode are robust; mean is sensitive to the outliers in these very columns.">
              <Select value={options.missingStrategy} onChange={(event) => setOptions({ ...options, missingStrategy: event.target.value as CleaningOptions["missingStrategy"] })}>
                <option value="none">Leave missing values alone</option>
                <option value="median">Impute numeric with median / text with mode</option>
                <option value="mean">Impute numeric with mean / text with mode</option>
                <option value="mode">Impute everything with the mode</option>
                <option value="zero">Impute numeric with zero</option>
                <option value="forward-fill">Forward-fill from the previous row</option>
                <option value="drop-rows">Listwise deletion (drop incomplete rows)</option>
              </Select>
            </Field>

            <Field label="Outlier treatment" hint="Winsorising clamps extremes; deleting them loses genuine information.">
              <Select value={options.outlierStrategy} onChange={(event) => setOptions({ ...options, outlierStrategy: event.target.value as CleaningOptions["outlierStrategy"] })}>
                <option value="none">Keep outliers (recommended first pass)</option>
                <option value="winsorise">Winsorise to the 1st/99th percentile</option>
                <option value="cap-iqr">Cap at the Tukey fences</option>
                <option value="drop">Delete rows containing IQR outliers</option>
              </Select>
            </Field>

            <Field label="Text case normalisation">
              <Select value={options.caseMode} onChange={(event) => setOptions({ ...options, caseMode: event.target.value as CleaningOptions["caseMode"] })}>
                <option value="none">Leave case as-is</option>
                <option value="lower">lowercase</option>
                <option value="upper">UPPERCASE</option>
                <option value="title">Title Case</option>
              </Select>
            </Field>

            <Field label={`Drop columns missing more than ${(options.dropColumnMissingAbove * 100).toFixed(0)}%`}>
              <input type="range" min={20} max={100} step={5} value={options.dropColumnMissingAbove * 100} onChange={(event) => setOptions({ ...options, dropColumnMissingAbove: Number(event.target.value) / 100 })} className="w-full accent-[#2fe0c0]" aria-label="Missing-value column threshold" />
            </Field>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="outline" size="sm" icon="search" loading={busy} onClick={() => void run(false)}>Preview changes</Button>
              <Button size="sm" icon="check" loading={busy} onClick={() => void run(true)}>Apply &amp; create v{dataset.version + 1}</Button>
              <Button variant="ghost" size="sm" icon="refresh" onClick={() => { setOptions(DEFAULTS); setResult(null); setError(null); }}>Reset</Button>
            </div>
            {error ? <Alert tone="rose">{error}</Alert> : null}
          </div>
        </Card>

        <Explainer title="Why create a new version instead of editing in place?">
          Cleaning is destructive and often judgemental. InsightForge keeps the original rows untouched and stores the result as a child dataset linked by <span className="num">parent_id</span>, so you can always diff the before/after quality scores, re-run a different strategy, or prove in your report exactly which transformation changed which number.
        </Explainer>
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader icon="alert" title="Detected data-quality issues" subtitle={`${issues.length} issue(s) found by the audit rules.`} />
          {issues.length === 0 ? (
            <EmptyState icon="check" title="No issues detected" description="This dataset passes every audit rule: no missing cells, no duplicates, no outliers and no constant columns." />
          ) : (
            <ul className="divide-y divide-line-soft">
              {issues.slice(0, 25).map((issue, index) => (
                <li key={`${issue.type}-${issue.column ?? "table"}-${index}`} className="flex gap-3 px-4 py-3">
                  <span className={cn("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border", issue.severity === "high" ? "border-rose/35 bg-rose/10 text-rose" : issue.severity === "medium" ? "border-amber/35 bg-amber/10 text-amber" : "border-sky/35 bg-sky/10 text-sky")}>
                    <Icon name="alert" className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[12.5px] font-semibold text-mist-100">{issueLabel(issue)}</p>
                      {issue.column ? <Badge tone="neutral">{issue.column}</Badge> : null}
                      <Badge tone={issue.severity === "high" ? "rose" : issue.severity === "medium" ? "amber" : "sky"}>{issue.severity}</Badge>
                      <span className="num ml-auto text-[11px] text-mist-400">{shortNumber(issue.count)} · {(issue.pct * 100).toFixed(1)}%</span>
                    </div>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-mist-400">{issue.recommendation}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {result ? (
          <Card className="animate-rise">
            <CardHeader icon="check" title={committed ? "Cleaned version created" : "Dry-run preview"} subtitle="The original dataset is unchanged until you commit." />
            <div className="space-y-4 p-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <MiniStat label="Rows" value={`${shortNumber(result.stats.rowsBefore)} → ${shortNumber(result.stats.rowsAfter)}`} hint={`${result.stats.rowsRemoved} removed`} />
                <MiniStat label="Columns" value={`${result.stats.columnsBefore} → ${result.stats.columnsAfter}`} hint={result.stats.columnsRemoved.length > 0 ? `dropped: ${result.stats.columnsRemoved.join(", ")}` : "all retained"} />
                <MiniStat label="Cells imputed" value={shortNumber(result.stats.cellsImputed)} hint={`${result.stats.cellsNormalised} normalised`} />
                <MiniStat label="Outliers treated" value={shortNumber(result.stats.outliersTreated)} hint={`${result.stats.duplicatesRemoved} duplicates removed`} />
              </div>

              {result.qualityAfter && result.qualityBefore ? (
                <div className="surface-flat flex flex-col items-center gap-4 p-4 sm:flex-row">
                  <div className="text-center"><Gauge value={result.qualityBefore.overall} label="before" size={112} /><p className="mt-1 text-[10.5px] text-mist-500">original</p></div>
                  <Icon name="arrow" className="hidden h-5 w-5 text-mist-600 sm:block" />
                  <div className="text-center"><Gauge value={result.qualityAfter.overall} label="after" size={112} /><p className="mt-1 text-[10.5px] text-mist-500">cleaned</p></div>
                  <div className="flex-1">
                    <p className="text-[12.5px] font-semibold text-mist-100">
                      Quality {result.qualityAfter.overall > result.qualityBefore.overall ? "improved" : result.qualityAfter.overall < result.qualityBefore.overall ? "decreased" : "unchanged"} by{" "}
                      <span className={cn("num", result.qualityAfter.overall >= result.qualityBefore.overall ? "text-signal" : "text-rose")}>
                        {(result.qualityAfter.overall - result.qualityBefore.overall).toFixed(1)} points
                      </span>
                    </p>
                    <div className="mt-3"><QualityBars breakdown={result.qualityAfter.breakdown} /></div>
                  </div>
                </div>
              ) : null}

              <div>
                <p className="mb-2 text-[11px] uppercase tracking-[0.12em] text-mist-500">Transformations applied</p>
                <ul className="space-y-1.5">
                  {result.actions.map((action) => (
                    <li key={action} className="flex items-start gap-2 text-[11.5px] leading-relaxed text-mist-300">
                      <Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-signal" strokeWidth={2.4} />
                      {action}
                    </li>
                  ))}
                </ul>
              </div>

              {result.preview.length > 0 ? (
                <div>
                  <p className="mb-2 text-[11px] uppercase tracking-[0.12em] text-mist-500">First cleaned rows</p>
                  <div className="max-h-64 overflow-auto rounded-lg border border-line-soft">
                    <table className="w-full text-[11px]">
                      <thead className="sticky top-0 bg-ink-850">
                        <tr>{Object.keys(result.preview[0]).map((key) => <th key={key} className="max-w-[170px] truncate px-2.5 py-2 text-left font-medium text-mist-300">{key}</th>)}</tr>
                      </thead>
                      <tbody>
                        {result.preview.slice(0, 12).map((row, index) => (
                          <tr key={index} className="border-t border-line-soft/60">
                            {Object.keys(result.preview[0]).map((key) => <td key={key} className="max-w-[170px] truncate px-2.5 py-1.5 text-mist-400">{String(row[key] ?? "")}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              {committed ? (
                <div className="flex flex-wrap gap-2">
                  <Button icon="arrow" onClick={() => onCreated(committed)}>Open cleaned dataset</Button>
                  <Button variant="outline" icon="refresh" onClick={() => { setCommitted(null); setResult(null); }}>Clean again</Button>
                </div>
              ) : null}
            </div>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

function RuleRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-line-soft bg-ink-850/40 px-3 py-2.5">
      <span className="min-w-0">
        <span className="block text-[12px] font-medium text-mist-100">{label}</span>
        <span className="mt-0.5 block text-[10.5px] leading-relaxed text-mist-500">{hint}</span>
      </span>
      <Toggle checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

function issueLabel(issue: CleaningIssue): string {
  switch (issue.type) {
    case "missing": return "Missing values";
    case "duplicate": return "Duplicate records";
    case "outlier": return "Outliers (Tukey fences)";
    case "type": return "Type-validation failures";
    case "whitespace": return "Whitespace inconsistency";
    default: return "Constant column";
  }
}

/** Client-side mirror of the server audit so issues render before any dry run. */
function buildIssues(analysis: DatasetProfile): CleaningIssue[] {
  const issues: CleaningIssue[] = [];
  if (analysis.duplicate.duplicateRowCount > 0) {
    issues.push({
      type: "duplicate",
      count: analysis.duplicate.duplicateRowCount,
      pct: analysis.duplicate.duplicatePct,
      severity: analysis.duplicate.duplicatePct > 0.1 ? "high" : "medium",
      recommendation: `Remove ${analysis.duplicate.duplicateRowCount} repeated row(s); they inflate every aggregate by ${(analysis.duplicate.duplicatePct * 100).toFixed(1)}%.`,
    });
  }
  for (const column of analysis.columns) {
    if (column.missing > 0) {
      issues.push({
        type: "missing",
        column: column.name,
        count: column.missing,
        pct: column.missingPct,
        severity: column.missingPct > 0.4 ? "high" : column.missingPct > 0.1 ? "medium" : "low",
        recommendation: column.missingPct > 0.6 ? `Drop this column — only ${((1 - column.missingPct) * 100).toFixed(0)}% of values survive.` : column.kind === "numeric" ? `Impute with the median (${column.numeric ? column.numeric.median.toFixed(2) : "n/a"}).` : `Impute with the mode ("${column.categorical?.topValue ?? "n/a"}").`,
      });
    }
    if (column.numeric && column.numeric.iqrOutlierCount > 0) {
      issues.push({
        type: "outlier",
        column: column.name,
        count: column.numeric.iqrOutlierCount,
        pct: column.numeric.iqrOutlierPct,
        severity: column.numeric.iqrOutlierPct > 0.05 ? "medium" : "low",
        recommendation: `${column.numeric.iqrOutlierCount} value(s) outside [${column.numeric.iqrLowerFence.toFixed(2)}, ${column.numeric.iqrUpperFence.toFixed(2)}]. Winsorise rather than delete unless they are proven errors.`,
      });
    }
    if (column.unique <= 1 && column.count > 1) {
      issues.push({ type: "constant", column: column.name, count: column.count, pct: 1, severity: "low", recommendation: "Constant column — safe to drop for modelling." });
    }
    if (column.invalidCount > 0) {
      issues.push({ type: "type", column: column.name, count: column.invalidCount, pct: column.invalidCount / Math.max(1, analysis.rowCount), severity: "medium", recommendation: `${column.invalidCount} value(s) do not parse as ${column.kind} and are treated as missing.` });
    }
  }
  return issues.sort((a, b) => rank(b.severity) - rank(a.severity) || b.count - a.count);
}

function rank(severity: CleaningIssue["severity"]): number {
  return severity === "high" ? 3 : severity === "medium" ? 2 : 1;
}

/* -------------------------------------------------------------- insights */

function InsightsPanel({ insights, analysis, onRefresh, busy }: { insights: Insight[]; analysis: DatasetProfile | null; onRefresh: () => void; busy: boolean }) {
  const [filter, setFilter] = useState<"all" | Insight["severity"]>("all");
  const filtered = useMemo(() => (filter === "all" ? insights : insights.filter((insight) => insight.severity === filter)), [insights, filter]);

  if (insights.length === 0) {
    return <Card><EmptyState icon="spark" title="No findings yet" description="Run the automated analysis to generate insights from this dataset." action={<Button icon="refresh" size="sm" loading={busy} onClick={onRefresh}>Run analysis</Button>} /></Card>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["all", "critical", "warning", "positive", "info"] as const).map((option) => {
          const count = option === "all" ? insights.length : insights.filter((i) => i.severity === option).length;
          return (
            <button key={option} onClick={() => setFilter(option)} className={cn("rounded-full border px-3 py-1 text-[11.5px] font-medium capitalize transition-colors", filter === option ? "border-signal/50 bg-signal/12 text-signal" : "border-line bg-ink-850/50 text-mist-400 hover:text-mist-100")}>
              {option} <span className="num ml-1 text-mist-500">{count}</span>
            </button>
          );
        })}
        <Button variant="ghost" size="sm" icon="refresh" className="ml-auto" loading={busy} onClick={onRefresh}>Regenerate</Button>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {filtered.map((insight) => (
          <Card key={insight.id} className="animate-rise flex flex-col">
            <div className="flex items-start gap-3 p-4">
              <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border", severityBorder(insight.severity))}>
                <Icon name={insight.severity === "critical" || insight.severity === "warning" ? "alert" : insight.category === "correlation" ? "link" : insight.category === "trend" ? "chart" : "spark"} className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={severityTone(insight.severity)}>{insight.severity}</Badge>
                  <Badge tone="neutral">{insight.category}</Badge>
                  <span className="num ml-auto text-[10.5px] text-mist-500">{(insight.confidence * 100).toFixed(0)}% confidence</span>
                </div>
                <h4 className="heading mt-1.5 text-[13.5px] font-semibold leading-snug text-mist-50">{insight.title}</h4>
                <p className="mt-1.5 text-[12px] leading-relaxed text-mist-400">{insight.detail}</p>
                <ProgressBar value={insight.confidence * 100} tone={severityTone(insight.severity)} className="mt-2.5" />
              </div>
            </div>
            {insight.chart && insight.chart.data.length > 0 ? (
              <div className="border-t border-line-soft p-3">
                <p className="mb-2 px-1 text-[10.5px] uppercase tracking-[0.12em] text-mist-500">{insight.chart.title}</p>
                <div className="h-44">
                  {insight.chart.type === "line" ? <TrendChart data={insight.chart.data.map((point) => ({ label: String(point.x), actual: point.y }))} /> : null}
                  {insight.chart.type === "bar" ? <Bar data={insight.chart.data.map((point) => ({ name: String(point.x), value: point.y }))} /> : null}
                  {insight.chart.type === "histogram" ? <HistogramChart bins={insight.chart.data.map((point, index) => ({ label: String(point.x), count: point.y, density: 0, binStart: index, binEnd: index + 1 }))} /> : null}
                  {insight.chart.type === "pie" ? <SharePieChart data={insight.chart.data.map((point) => ({ name: String(point.x), value: point.y }))} /> : null}
                  {insight.chart.type === "scatter" ? <ScatterFitChart points={insight.chart.data.map((point) => ({ x: Number(point.x), y: point.y }))} xLabel={insight.chart.x} yLabel={insight.chart.y} /> : null}
                </div>
              </div>
            ) : null}
          </Card>
        ))}
      </div>

      {analysis ? (
        <Explainer title="How these findings are produced">
          The insight engine is a deterministic rule set, not a language model. Each rule inspects the computed profile — for example “|skewness| &gt; 1 ⇒ distribution insight”, “|Pearson r| ≥ 0.6 ⇒ correlation insight”, “Mann–Kendall |Z| &gt; 1.96 ⇒ trend insight” — writes a sentence from a template filled with the actual statistics, attaches a confidence derived from the effect size, and finally the whole list is sorted by severity × confidence.
        </Explainer>
      ) : null}
    </div>
  );
}

function severityBorder(severity: string): string {
  switch (severity) {
    case "critical": return "border-rose/35 bg-rose/10 text-rose";
    case "warning": return "border-amber/35 bg-amber/10 text-amber";
    case "positive": return "border-signal/35 bg-signal/10 text-signal";
    default: return "border-sky/35 bg-sky/10 text-sky";
  }
}

/* ---------------------------------------------------------------- report */

function ReportPanel({ datasetId, dataset, analysis, insightCount }: { datasetId: string; dataset: DatasetRow; analysis: DatasetProfile | null; insightCount: number }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState(`Analysis Report — ${dataset.name}`);
  const [notes, setNotes] = useState("");
  const [existing, setExisting] = useState<{ id: string; title: string; createdAt: string; datasetId: string }[]>([]);

  useEffect(() => {
    api<{ reports: { id: string; title: string; createdAt: string; datasetId: string }[] }>("/api/reports")
      .then((result) => setExisting(result.reports.filter((report) => report.datasetId === datasetId)))
      .catch(() => undefined);
  }, [datasetId]);

  async function generate() {
    setBusy(true);
    try {
      const result = await api<{ id: string }>("/api/reports", { method: "POST", body: JSON.stringify({ datasetId, title, notes }) });
      toast.push("Report generated.", "signal");
      router.push(`/reports/${result.id}`);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Report generation failed.", "rose");
    } finally {
      setBusy(false);
    }
  }

  async function exportProfile() {
    if (!analysis) return;
    const lines = [
      "column,type,completeness,unique,missing,summary",
      ...analysis.columns.map((column) => [
        column.name,
        column.kind,
        (column.completeness * 100).toFixed(2) + "%",
        column.unique,
        column.missing,
        column.numeric ? `mean=${column.numeric.mean.toFixed(4)};median=${column.numeric.median.toFixed(4)};sd=${column.numeric.stdDev.toFixed(4)};min=${column.numeric.min};max=${column.numeric.max}` : column.categorical ? `cardinality=${column.categorical.cardinality};top=${column.categorical.topValue}` : "",
      ].map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")),
    ];
    downloadText(`${dataset.name.replace(/\s+/g, "-").toLowerCase()}-profile.csv`, lines.join("\n"));
    toast.push("Column profile exported as CSV.", "signal");
  }

  if (!analysis) {
    return <Card><EmptyState icon="doc" title="Nothing to report yet" description="Run the automated analysis first — the report is assembled from its results." /></Card>;
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <Card>
        <CardHeader icon="doc" title="Generate analysis report" subtitle="A print-ready document assembled from the stored profile, insights and algorithm runs." />
        <div className="space-y-4 p-5">
          <Field label="Report title" required><Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} /></Field>
          <Field label="Analyst notes (optional)" hint="Included verbatim in the report's methodology section.">
            <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Data extracted from the ERP on 12 March. Revenue figures exclude VAT…" maxLength={1200} />
          </Field>

          <div className="grid gap-2 sm:grid-cols-2">
            {[
              ["Dataset information", "name, format, size, version, timestamps"],
              ["Cleaning results", "quality score across six dimensions, missing & duplicate audit"],
              ["Statistical results", "per-column descriptive statistics, warnings and summaries"],
              ["Correlation analysis", "full matrix plus the ten strongest pairs"],
              ["Visualisations", "histograms, category charts, trend lines and scatter plots"],
              ["Algorithm results", "every persisted model run with its metrics"],
              ["Key findings", `all ${insightCount} ranked insights with confidence scores`],
              ["Performance evaluation", "per-stage timings, throughput and memory footprint"],
            ].map(([heading, body]) => (
              <div key={heading} className="surface-flat px-3.5 py-2.5">
                <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-mist-100"><Icon name="check" className="h-3.5 w-3.5 text-signal" strokeWidth={2.4} />{heading}</p>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-mist-500">{body}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button icon="doc" loading={busy} onClick={() => void generate()}>Generate report</Button>
            <Button variant="outline" icon="download" onClick={() => void exportProfile()}>Export column profile CSV</Button>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader icon="clock" title="Saved reports" subtitle={`${existing.length} report(s) for this dataset.`} />
        {existing.length === 0 ? (
          <p className="px-5 py-6 text-center text-[11.5px] text-mist-500">No reports generated yet.</p>
        ) : (
          <ul className="divide-y divide-line-soft">
            {existing.map((report) => (
              <li key={report.id}>
                <Link href={`/reports/${report.id}`} className="block px-5 py-3 hover:bg-white/3">
                  <p className="truncate text-[12.5px] font-medium text-mist-100">{report.title}</p>
                  <p className="num mt-0.5 text-[10.5px] text-mist-500">{timeAgo(report.createdAt)}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t border-line-soft p-4">
          <Link href="/reports"><Button variant="ghost" size="sm" icon="arrow" className="w-full">Open report library</Button></Link>
        </div>
      </Card>
    </div>
  );
}
