"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, formatBytes, shortNumber, timeAgo } from "@/lib/client";
import { AppShell, PageHeading, type SessionUser } from "@/components/shell";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Icon, ProgressBar, Skeleton, Stat, severityTone, useToast } from "@/components/ui";
import { CategoryBarChart, ChartFrame, Gauge, SharePieChart } from "@/components/charts";

interface StatsResponse {
  stats: {
    totalDatasets: number;
    totalRows: number;
    totalColumns: number;
    totalInsights: number;
    totalModelRuns: number;
    totalReports: number;
    avgQuality: number;
    storageBytes: number;
    missingCells: number;
    duplicateRows: number;
    recentActivity: { id: string; action: string; entity: string | null; createdAt: string }[];
  };
  recentDatasets: { id: string; name: string; fileName: string; rowCount: number; columnCount: number; status: string; fileType: string; createdAt: string; analyzedAt: string | null }[];
  topInsights: { id: string; title: string; severity: string; category: string; datasetId: string; confidence: number; datasetName: string }[];
}

export function DashboardView({ user }: { user: SessionUser }) {
  const toast = useToast();
  const [data, setData] = useState<StatsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingSample, setLoadingSample] = useState<string | null>(null);

  async function load() {
    try {
      setError(null);
      setData(await api<StatsResponse>("/api/stats"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load dashboard statistics.");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function loadSample(key: string, label: string) {
    setLoadingSample(key);
    try {
      const result = await api<{ dataset: { id: string } }>("/api/samples", { method: "POST", body: JSON.stringify({ key }) });
      toast.push(`${label} loaded and analysed.`, "signal");
      window.location.href = `/datasets/${result.dataset.id}`;
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not load the sample dataset.", "rose");
    } finally {
      setLoadingSample(null);
    }
  }

  const stats = data?.stats ?? {
    totalDatasets: 0,
    totalRows: 0,
    totalColumns: 0,
    totalInsights: 0,
    totalModelRuns: 0,
    totalReports: 0,
    avgQuality: 0,
    storageBytes: 0,
    missingCells: 0,
    duplicateRows: 0,
    recentActivity: [] as { id: string; action: string; entity: string | null; createdAt: string }[],
  };
  const sizeData = (data?.recentDatasets ?? []).map((d) => ({ name: d.name.length > 18 ? `${d.name.slice(0, 17)}…` : d.name, value: d.rowCount }));
  const severityCounts = ["critical", "warning", "positive", "info"].map((severity) => ({
    name: severity,
    value: (data?.topInsights ?? []).filter((i) => i.severity === severity).length,
  })).filter((entry) => entry.value > 0);

  return (
    <AppShell
      user={user}
      breadcrumb={
        <div>
          <p className="text-[10.5px] uppercase tracking-[0.16em] text-mist-500">Overview</p>
          <p className="heading truncate text-sm font-semibold text-mist-100">Analyst dashboard</p>
        </div>
      }
    >
      <PageHeading
        title={`Good ${greeting()}, ${user.name.split(" ")[0]}`}
        description="Everything your datasets produced so far: volume, quality, findings and the models you have run."
        actions={
          <>
            <Button variant="outline" size="sm" icon="refresh" onClick={() => void load()}>Refresh</Button>
            <Link href="/datasets/upload"><Button size="sm" icon="upload">Upload dataset</Button></Link>
          </>
        }
      />

      {error ? <Alert tone="rose" title="Dashboard unavailable">{error}</Alert> : null}

      {!data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <Skeleton key={index} className="h-[104px]" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Total records" value={shortNumber(stats.totalRows)} hint={`Across ${stats.totalDatasets} dataset${stats.totalDatasets === 1 ? "" : "s"}`} icon="table" tone="signal" />
            <Stat label="Columns ingested" value={shortNumber(stats.totalColumns)} hint={`${stats.storageBytes > 0 ? formatBytes(stats.storageBytes) : "0 B"} of source data`} icon="layers" tone="sky" />
            <Stat label="Missing values" value={shortNumber(stats.missingCells)} hint={stats.missingCells === 0 ? "No gaps detected in the latest profiles" : "Impute or drop before modelling"} icon="alert" tone={stats.missingCells > 0 ? "amber" : "lime"} />
            <Stat label="Duplicate records" value={shortNumber(stats.duplicateRows)} hint={stats.duplicateRows === 0 ? "Datasets are de-duplicated" : "Inflate every aggregate — clean first"} icon="refresh" tone={stats.duplicateRows > 0 ? "rose" : "lime"} />
            <Stat label="Generated insights" value={shortNumber(stats.totalInsights)} hint="Plain-language findings from the rule engine" icon="spark" tone="violet" />
            <Stat label="Algorithm runs" value={shortNumber(stats.totalModelRuns)} hint="Regression · clustering · classification · forecast" icon="brain" tone="lime" />
            <Stat label="Reports saved" value={shortNumber(stats.totalReports)} hint="Print-ready analysis documents" icon="doc" tone="sky" />
            <Stat label="Avg. data quality" value={`${stats.avgQuality.toFixed(1)}`} hint="Composite score across latest analyses" icon="gauge" tone={stats.avgQuality >= 80 ? "signal" : stats.avgQuality >= 60 ? "amber" : "rose"} progress={stats.avgQuality} />
          </div>

          {stats.totalDatasets === 0 ? (
            <Card className="mt-6">
              <EmptyState
                icon="upload"
                title="No datasets yet — start in under a minute"
                description="Upload a CSV or Excel file, or load one of the seeded demonstration datasets below. Every dataset is profiled, quality-scored and turned into plain-language insights automatically."
                action={
                  <div className="mt-2 flex flex-wrap justify-center gap-2">
                    <Link href="/datasets/upload"><Button icon="upload" size="sm">Upload a file</Button></Link>
                    <Button variant="outline" size="sm" icon="spark" loading={loadingSample === "retail-sales"} onClick={() => void loadSample("retail-sales", "Retail sales sample")}>Load retail sales sample</Button>
                  </div>
                }
              />
            </Card>
          ) : null}

          <div className="mt-6 grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader icon="table" title="Recent datasets" subtitle="Open any dataset to inspect, clean, model and report on it." action={<Link href="/datasets" className="text-[11px] font-medium text-signal hover:underline">View all</Link>} />
              {data.recentDatasets.length === 0 ? (
                <EmptyState icon="layers" title="Nothing uploaded yet" description="Your datasets will appear here with their row counts and analysis status." />
              ) : (
                <ul className="divide-y divide-line-soft">
                  {data.recentDatasets.map((dataset) => (
                    <li key={dataset.id}>
                      <Link href={`/datasets/${dataset.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-white/3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line bg-ink-850 text-[10px] font-bold uppercase text-signal">
                          {dataset.fileType === "xlsx" ? "xls" : "csv"}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-mist-100">{dataset.name}</span>
                          <span className="num mt-0.5 block truncate text-[11px] text-mist-500">
                            {shortNumber(dataset.rowCount)} rows · {dataset.columnCount} columns · {timeAgo(dataset.createdAt)}
                          </span>
                        </span>
                        <Badge tone={dataset.status === "analysed" ? "signal" : "amber"}>{dataset.status === "analysed" ? "analysed" : "pending"}</Badge>
                        <Icon name="arrow" className="h-4 w-4 shrink-0 text-mist-600" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <div className="space-y-4">
              <Card>
                <CardHeader icon="gauge" title="Data quality" subtitle="Mean composite score of the latest analyses." />
                <div className="flex flex-col items-center px-5 py-5">
                  <Gauge value={stats.avgQuality} label="out of 100" />
                  <div className="mt-4 w-full space-y-2">
                    <QualityRow label="Completeness" value={stats.totalRows > 0 ? 100 - Math.min(100, (stats.missingCells / Math.max(1, stats.totalRows * Math.max(1, stats.totalColumns / Math.max(1, stats.totalDatasets)))) * 100) : 0} />
                    <QualityRow label="Uniqueness" value={stats.totalRows > 0 ? 100 - Math.min(100, (stats.duplicateRows / stats.totalRows) * 100) : 100} />
                    <QualityRow label="Coverage" value={stats.totalDatasets > 0 ? Math.min(100, (stats.totalInsights / stats.totalDatasets) * 12) : 0} />
                  </div>
                </div>
              </Card>

              <Card>
                <CardHeader icon="clock" title="Activity" subtitle="Your most recent platform actions." />
                {stats.recentActivity.length === 0 ? (
                  <p className="px-5 py-6 text-center text-[11.5px] text-mist-500">No activity recorded yet.</p>
                ) : (
                  <ul className="max-h-64 space-y-0.5 overflow-y-auto px-3 py-3">
                    {stats.recentActivity.map((entry) => (
                      <li key={entry.id} className="flex items-start gap-2.5 rounded-lg px-2 py-1.5 hover:bg-white/3">
                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-signal/70" />
                        <span className="min-w-0 flex-1">
                          <span className="num block truncate text-[11.5px] text-mist-200">{entry.action.replace(/\./g, " · ")}</span>
                          <span className="block text-[10px] text-mist-500">{timeAgo(entry.createdAt)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            {sizeData.length > 0 ? (
              <ChartFrame title="Dataset volume" subtitle="Row count per recent dataset." height={230}>
                <CategoryBarChart data={sizeData} />
              </ChartFrame>
            ) : null}
            {severityCounts.length > 0 ? (
              <ChartFrame title="Findings by severity" subtitle="Distribution of the latest generated insights." height={230}>
                <SharePieChart data={severityCounts} />
              </ChartFrame>
            ) : null}
          </div>

          {data.topInsights.length > 0 ? (
            <Card className="mt-6">
              <CardHeader icon="spark" title="Top findings across your data" subtitle="Highest-confidence results from the automated insight engine." />
              <div className="grid gap-3 p-5 md:grid-cols-2">
                {data.topInsights.map((insight) => (
                  <Link key={insight.id} href={`/datasets/${insight.datasetId}?tab=insights`} className="surface-flat group flex gap-3 p-3.5 transition-colors hover:border-signal/40">
                    <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border ${toneBorder(insight.severity)}`}>
                      <Icon name={insight.severity === "critical" || insight.severity === "warning" ? "alert" : "spark"} className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold text-mist-100 group-hover:text-signal">{insight.title}</span>
                      <span className="mt-0.5 flex items-center gap-2 text-[10.5px] text-mist-500">
                        <Badge tone={severityTone(insight.severity)}>{insight.severity}</Badge>
                        <span className="truncate">{insight.datasetName}</span>
                        <span className="num ml-auto shrink-0">{(insight.confidence * 100).toFixed(0)}%</span>
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </Card>
          ) : null}
        </>
      )}
    </AppShell>
  );
}

function QualityRow({ label, value }: { label: string; value: number }) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-[11px] text-mist-400">{label}</span>
        <span className="num text-[11px] text-mist-200">{clamped.toFixed(0)}%</span>
      </div>
      <ProgressBar value={clamped} tone={clamped >= 85 ? "signal" : clamped >= 60 ? "sky" : "amber"} />
    </div>
  );
}

function toneBorder(severity: string): string {
  switch (severity) {
    case "critical":
      return "border-rose/35 bg-rose/10 text-rose";
    case "warning":
      return "border-amber/35 bg-amber/10 text-amber";
    case "positive":
      return "border-signal/35 bg-signal/10 text-signal";
    default:
      return "border-sky/35 bg-sky/10 text-sky";
  }
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}
