"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { downloadText, formatDateTime } from "@/lib/client";
import { Alert, Badge, Button, Card, Icon, ProgressBar, cn, severityTone, useToast } from "@/components/ui";
import { CategoryBarChart, ChartFrame, CorrelationHeatmap, Gauge, HistogramChart, QualityBars, SharePieChart, TrendChart, ScatterFitChart } from "@/components/charts";

export interface ReportSections {
  generatedAt: string;
  notes: string;
  datasetInfo: { name: string; fileName: string; fileType: string; rows: number; columns: number; sizeBytes: number; createdAt: string; analyzedAt: string | null; version: number };
  quality: {
    score: number;
    breakdown: { label: string; score: number; detail: string }[];
    missingCells: number;
    missingPct: number;
    duplicates: { duplicateRowCount: number; duplicateGroups: number; duplicatePct: number; nearDuplicates: number };
    columnsWithMissing: { column: string; missing: number; pct: number; recommendation: string }[];
  };
  statistics: {
    column: string;
    type: string;
    completeness: number;
    unique: number;
    summary: string;
    numeric: { mean: number; median: number; mode: number | null; stdDev: number; variance: number; min: number; max: number; q1: number; q3: number; iqr: number; skewness: number; kurtosis: number; cv: number; outliers: number } | null;
    categorical: { cardinality: number; entropy: number; gini: number; top: { value: string; count: number; pct: number }[] } | null;
    warnings: string[];
  }[];
  correlations: { columns: string[]; matrix: number[][]; topPairs: { x: string; y: string; pearson: number; spearman: number; strength: string; direction: string; n: number }[] };
  visualisations: { type: string; title: string; x: string; y: string; data: { x: string | number; y: number }[]; r?: number }[];
  algorithms: { task: string; title: string; metrics: Record<string, unknown>; createdAt: string; durationMs: number }[];
  findings: { category: string; severity: string; title: string; detail: string; confidence: number }[];
  performance: { rowsProcessed: number; totalDurationMs: number; timings: Record<string, number>; throughputRowsPerSecond: number; memoryFootprintKb: number; modelRuns: { task: string; durationMs: number }[] };
}

export function ReportDocument({ report, authorName }: { report: { id: string; title: string; summary: string | null; createdAt: string; sections: ReportSections }; authorName: string }) {
  const router = useRouter();
  const toast = useToast();
  const s = report.sections;

  function print() {
    window.print();
  }

  function downloadHtml() {
    const html = buildStandaloneHtml(report.title, report.summary ?? "", s);
    downloadText(`${report.title.replace(/[^\w\-]+/g, "-").toLowerCase()}.html`, html, "text/html;charset=utf-8");
    toast.push("Self-contained HTML report downloaded.", "signal");
  }

  return (
    <div className="min-h-screen bg-ink-900">
      <div className="no-print sticky top-0 z-30 border-b border-line-soft bg-ink-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 py-3">
          <Button variant="ghost" size="sm" icon="arrow" onClick={() => router.back()}>Back</Button>
          <Link href="/reports"><Button variant="ghost" size="sm" icon="doc">Library</Button></Link>
          <span className="heading ml-1 hidden truncate text-[13px] font-semibold text-mist-200 sm:block">{report.title}</span>
          <span className="ml-auto flex items-center gap-2">
            <Button variant="outline" size="sm" icon="download" onClick={downloadHtml}>Download HTML</Button>
            <Button size="sm" icon="doc" onClick={print}>Print / Save as PDF</Button>
          </span>
        </div>
      </div>

      <article className="print-sheet mx-auto max-w-5xl px-4 py-8 sm:px-8">
        {/* Cover */}
        <header className="border-b border-line pb-7">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-signal to-sky/80 text-ink-950"><Icon name="spark" className="h-4.5 w-4.5" strokeWidth={2.1} /></span>
            <span>
              <span className="heading block text-[15px] font-bold text-mist-50">InsightForge</span>
              <span className="block text-[10px] uppercase tracking-[0.18em] text-mist-500">automated data analysis report</span>
            </span>
          </div>
          <h1 className="heading mt-6 text-3xl font-bold leading-tight text-mist-50">{report.title}</h1>
          <p className="mt-3 max-w-3xl text-[13px] leading-relaxed text-mist-300">{report.summary}</p>
          <dl className="mt-6 grid gap-x-8 gap-y-2 text-[11.5px] sm:grid-cols-3">
            <Meta label="Dataset" value={`${s.datasetInfo.name} (v${s.datasetInfo.version})`} />
            <Meta label="Source file" value={`${s.datasetInfo.fileName} · ${s.datasetInfo.fileType.toUpperCase()}`} />
            <Meta label="Records × columns" value={`${s.datasetInfo.rows.toLocaleString()} × ${s.datasetInfo.columns}`} />
            <Meta label="Generated" value={formatDateTime(report.createdAt)} />
            <Meta label="Analyst" value={authorName} />
            <Meta label="Pipeline runtime" value={`${s.performance.totalDurationMs} ms`} />
          </dl>
          {s.notes ? (
            <div className="mt-5 rounded-lg border border-line bg-ink-850/50 px-4 py-3">
              <p className="text-[10px] uppercase tracking-[0.14em] text-mist-500">Analyst notes</p>
              <p className="mt-1 text-[12px] leading-relaxed text-mist-300">{s.notes}</p>
            </div>
          ) : null}
        </header>

        <Section index={1} title="Dataset information" description="Provenance of the data being reported on.">
          <table className="w-full text-[12px]">
            <tbody>
              {[
                ["Dataset name", s.datasetInfo.name],
                ["Version", `v${s.datasetInfo.version}${s.datasetInfo.version > 1 ? " (cleaned derivative)" : " (original upload)"}`],
                ["Original file", `${s.datasetInfo.fileName} (${s.datasetInfo.fileType.toUpperCase()})`],
                ["Records", s.datasetInfo.rows.toLocaleString()],
                ["Columns", String(s.datasetInfo.columns)],
                ["Uploaded", formatDateTime(s.datasetInfo.createdAt)],
                ["Last analysed", s.datasetInfo.analyzedAt ? formatDateTime(s.datasetInfo.analyzedAt) : "—"],
              ].map(([label, value]) => (
                <tr key={label} className="border-b border-line-soft/70">
                  <th className="w-44 py-2 text-left text-[10.5px] font-medium uppercase tracking-[0.12em] text-mist-500">{label}</th>
                  <td className="py-2 text-mist-200">{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section index={2} title="Cleaning & data-quality results" description="Six-dimension composite score plus the missing-value and duplicate audit.">
          <div className="grid gap-5 md:grid-cols-[190px_1fr]">
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-line bg-ink-850/40 p-4">
              <Gauge value={s.quality.score} label="quality score" size={150} />
              <p className="text-center text-[11px] leading-relaxed text-mist-400">
                {s.quality.score >= 90 ? "Analysis-ready." : s.quality.score >= 75 ? "Usable; minor cleaning recommended." : s.quality.score >= 55 ? "Clean before publishing conclusions." : "Significant remediation required."}
              </p>
            </div>
            <div className="space-y-4">
              <QualityBars breakdown={s.quality.breakdown} />
              <div className="grid gap-3 sm:grid-cols-3">
                <MiniStat label="Missing cells" value={s.quality.missingCells.toLocaleString()} hint={`${(s.quality.missingPct * 100).toFixed(2)}% of the table`} />
                <MiniStat label="Duplicate rows" value={s.quality.duplicates.duplicateRowCount.toLocaleString()} hint={`${s.quality.duplicates.duplicateGroups} group(s)${s.quality.duplicates.nearDuplicates > 0 ? ` · ${s.quality.duplicates.nearDuplicates} near-duplicates` : ""}`} />
                <MiniStat label="Sparse columns" value={String(s.quality.columnsWithMissing.length)} hint="Flagged by the audit rules" />
              </div>
            </div>
          </div>
          {s.quality.columnsWithMissing.length > 0 ? (
            <table className="mt-5 w-full text-[11.5px]">
              <thead><tr className="border-b border-line text-left text-[10px] uppercase tracking-[0.12em] text-mist-500"><th className="py-2 font-medium">Column</th><th className="py-2 font-medium">Missing</th><th className="py-2 font-medium">Rate</th><th className="py-2 font-medium">Recommended treatment</th></tr></thead>
              <tbody>
                {s.quality.columnsWithMissing.map((entry) => (
                  <tr key={entry.column} className="border-b border-line-soft/60">
                    <td className="py-2 pr-3 font-medium text-mist-100">{entry.column}</td>
                    <td className="num py-2 pr-3 text-mist-300">{entry.missing.toLocaleString()}</td>
                    <td className="py-2 pr-3"><div className="flex items-center gap-2"><ProgressBar value={entry.pct * 100} tone={entry.pct > 0.4 ? "rose" : entry.pct > 0.1 ? "amber" : "sky"} className="w-20" /><span className="num text-[10.5px] text-mist-400">{(entry.pct * 100).toFixed(1)}%</span></div></td>
                    <td className="py-2 text-mist-400">{entry.recommendation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </Section>

        <Section index={3} title="Statistical results" description="Descriptive statistics per column, computed by the profiling engine.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-[11.5px]">
              <thead>
                <tr className="border-b border-line text-left text-[10px] uppercase tracking-[0.12em] text-mist-500">
                  <th className="px-2 py-2 font-medium">Column</th>
                  <th className="px-2 py-2 font-medium">Type</th>
                  <th className="px-2 py-2 font-medium">Complete</th>
                  <th className="px-2 py-2 font-medium">Distinct</th>
                  <th className="px-2 py-2 font-medium">Mean</th>
                  <th className="px-2 py-2 font-medium">Median</th>
                  <th className="px-2 py-2 font-medium">σ</th>
                  <th className="px-2 py-2 font-medium">Min</th>
                  <th className="px-2 py-2 font-medium">Max</th>
                  <th className="px-2 py-2 font-medium">Skew</th>
                  <th className="px-2 py-2 font-medium">Outliers</th>
                </tr>
              </thead>
              <tbody>
                {s.statistics.map((entry) => (
                  <tr key={entry.column} className="border-b border-line-soft/60">
                    <td className="px-2 py-2 font-medium text-mist-100">{entry.column}</td>
                    <td className="px-2 py-2"><Badge tone="neutral">{entry.type}</Badge></td>
                    <td className="num px-2 py-2 text-mist-300">{(entry.completeness * 100).toFixed(1)}%</td>
                    <td className="num px-2 py-2 text-mist-300">{entry.unique.toLocaleString()}</td>
                    <td className="num px-2 py-2 text-mist-300">{entry.numeric ? entry.numeric.mean.toFixed(3) : "—"}</td>
                    <td className="num px-2 py-2 text-mist-300">{entry.numeric ? entry.numeric.median.toFixed(3) : "—"}</td>
                    <td className="num px-2 py-2 text-mist-300">{entry.numeric ? entry.numeric.stdDev.toFixed(3) : "—"}</td>
                    <td className="num px-2 py-2 text-mist-400">{entry.numeric ? fmt(entry.numeric.min) : "—"}</td>
                    <td className="num px-2 py-2 text-mist-400">{entry.numeric ? fmt(entry.numeric.max) : "—"}</td>
                    <td className="num px-2 py-2 text-mist-400">{entry.numeric ? entry.numeric.skewness.toFixed(2) : "—"}</td>
                    <td className={cn("num px-2 py-2", (entry.numeric?.outliers ?? 0) > 0 ? "text-amber" : "text-mist-500")}>{entry.numeric?.outliers ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {s.statistics.some((entry) => entry.categorical) ? (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {s.statistics.filter((entry) => entry.categorical).slice(0, 6).map((entry) => (
                <div key={entry.column} className="rounded-lg border border-line bg-ink-850/40 p-3">
                  <p className="text-[12px] font-semibold text-mist-100">{entry.column}</p>
                  <p className="num mt-0.5 text-[10.5px] text-mist-500">{entry.categorical?.cardinality} levels · entropy {entry.categorical?.entropy.toFixed(3)} bits · Gini {entry.categorical?.gini.toFixed(3)}</p>
                  <ul className="mt-2 space-y-1">
                    {(entry.categorical?.top ?? []).slice(0, 5).map((top) => (
                      <li key={top.value} className="flex items-center gap-2 text-[11px]">
                        <span className="w-28 shrink-0 truncate text-mist-300" title={top.value}>{top.value}</span>
                        <ProgressBar value={top.pct * 100} tone="sky" className="flex-1" />
                        <span className="num w-12 shrink-0 text-right text-mist-400">{(top.pct * 100).toFixed(1)}%</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : null}
        </Section>

        <Section index={4} title="Visualisations" description="Charts generated automatically from the detected column types.">
          {s.visualisations.length === 0 ? (
            <p className="text-[12px] text-mist-400">No visualisation could be generated for this dataset.</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {s.visualisations.map((chart) => (
                <ChartFrame key={chart.title} title={chart.title} subtitle={`${chart.x} → ${chart.y}${chart.r !== undefined ? ` · r = ${chart.r.toFixed(3)}` : ""}`} height={220}>
                  {chart.data.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-[11px] text-mist-500">Open the dataset workspace to render this pair.</div>
                  ) : chart.type === "histogram" ? (
                    <HistogramChart bins={chart.data.map((point, index) => ({ label: String(point.x), count: point.y, density: 0, binStart: index, binEnd: index + 1 }))} />
                  ) : chart.type === "pie" ? (
                    <SharePieChart data={chart.data.map((point) => ({ name: String(point.x), value: point.y }))} />
                  ) : chart.type === "line" ? (
                    <TrendChart data={chart.data.map((point) => ({ label: String(point.x), actual: point.y }))} />
                  ) : chart.type === "scatter" ? (
                    <ScatterFitChart points={chart.data.map((point) => ({ x: Number(point.x), y: point.y }))} xLabel={chart.x} yLabel={chart.y} />
                  ) : (
                    <CategoryBarChart data={chart.data.map((point) => ({ name: String(point.x), value: point.y }))} horizontal={chart.data.length > 6} />
                  )}
                </ChartFrame>
              ))}
            </div>
          )}
        </Section>

        <Section index={5} title="Correlation analysis" description="Pearson coefficients across all numeric columns, cross-checked with Spearman rank correlation.">
          {s.correlations.columns.length >= 2 ? (
            <>
              <div className="overflow-hidden rounded-lg border border-line bg-ink-850/30 p-3">
                <CorrelationHeatmap columns={s.correlations.columns} matrix={s.correlations.matrix} />
              </div>
              <table className="mt-4 w-full text-[11.5px]">
                <thead><tr className="border-b border-line text-left text-[10px] uppercase tracking-[0.12em] text-mist-500"><th className="py-2 font-medium">Pair</th><th className="py-2 font-medium">Pearson r</th><th className="py-2 font-medium">Spearman ρ</th><th className="py-2 font-medium">Strength</th><th className="py-2 font-medium">n</th></tr></thead>
                <tbody>
                  {s.correlations.topPairs.map((pair) => (
                    <tr key={`${pair.x}-${pair.y}`} className="border-b border-line-soft/60">
                      <td className="py-2 pr-3 text-mist-200">{pair.x} × {pair.y}</td>
                      <td className="num py-2 pr-3 font-semibold" style={{ color: pair.pearson >= 0 ? "#2fe0c0" : "#ff6b7a" }}>{pair.pearson.toFixed(3)}</td>
                      <td className="num py-2 pr-3 text-mist-400">{pair.spearman.toFixed(3)}</td>
                      <td className="py-2 pr-3 text-mist-400">{pair.strength} {pair.direction}</td>
                      <td className="num py-2 text-mist-500">{pair.n}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <p className="text-[12px] text-mist-400">Fewer than two numeric columns — correlation analysis is not applicable.</p>
          )}
        </Section>

        <Section index={6} title="Algorithm results" description="Every model executed against this dataset, with its evaluation metrics.">
          {s.algorithms.length === 0 ? (
            <Alert tone="sky" title="No models were run">Open the dataset workspace → Algorithms tab to fit regression, clustering, classification or forecasting models; they will be included the next time a report is generated.</Alert>
          ) : (
            <div className="space-y-3">
              {s.algorithms.map((run, index) => (
                <div key={`${run.title}-${index}`} className="rounded-lg border border-line bg-ink-850/40 p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="violet">{run.task}</Badge>
                    <p className="text-[12.5px] font-semibold text-mist-100">{run.title}</p>
                    <span className="num ml-auto text-[10.5px] text-mist-500">{run.durationMs} ms · {formatDateTime(run.createdAt)}</span>
                  </div>
                  <dl className="mt-2.5 grid gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
                    {Object.entries(run.metrics).slice(0, 9).map(([key, value]) => (
                      <div key={key} className="flex items-baseline justify-between gap-2 border-b border-line-soft/60 pb-1">
                        <dt className="text-[10px] uppercase tracking-[0.1em] text-mist-500">{key.replace(/([A-Z])/g, " $1")}</dt>
                        <dd className="num text-[11px] text-mist-200">{formatMetric(value)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          )}
        </Section>

        <Section index={7} title="Key findings" description={`All ${s.findings.length} findings produced by the automated insight engine, ranked by severity × confidence.`}>
          <ol className="space-y-2.5">
            {s.findings.map((finding, index) => (
              <li key={`${finding.title}-${index}`} className="print-break flex gap-3 rounded-lg border border-line bg-ink-850/40 p-3.5">
                <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-md border border-signal/30 bg-signal/10 text-[11px] font-semibold text-signal">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={severityTone(finding.severity)}>{finding.severity}</Badge>
                    <Badge tone="neutral">{finding.category}</Badge>
                    <span className="num ml-auto text-[10.5px] text-mist-500">{(finding.confidence * 100).toFixed(0)}% confidence</span>
                  </div>
                  <p className="mt-1.5 text-[12.5px] font-semibold leading-snug text-mist-50">{finding.title}</p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-mist-400">{finding.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </Section>

        <Section index={8} title="Performance evaluation" description="Measured cost of the analytical pipeline on this dataset.">
          <div className="grid gap-3 sm:grid-cols-3">
            <MiniStat label="Rows processed" value={s.performance.rowsProcessed.toLocaleString()} hint="Profiled in a single pass" />
            <MiniStat label="Total runtime" value={`${s.performance.totalDurationMs} ms`} hint={`${s.performance.throughputRowsPerSecond.toLocaleString()} rows/second`} />
            <MiniStat label="Peak table size" value={`${s.performance.memoryFootprintKb.toFixed(0)} KB`} hint="In-memory footprint of parsed cells" />
          </div>
          <div className="mt-4 space-y-2">
            {Object.entries(s.performance.timings).map(([stage, ms]) => {
              const max = Math.max(1, ...Object.values(s.performance.timings));
              return (
                <div key={stage} className="flex items-center gap-3">
                  <span className="num w-36 shrink-0 text-[11px] text-mist-400">{stage}</span>
                  <ProgressBar value={ms} max={max} tone={stage === "total" ? "signal" : "sky"} className="flex-1" />
                  <span className="num w-24 shrink-0 text-right text-[11px] text-mist-200">{ms.toFixed(2)} ms</span>
                  <span className="num w-14 shrink-0 text-right text-[10.5px] text-mist-500">{((ms / max) * 100).toFixed(0)}%</span>
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-[11.5px] leading-relaxed text-mist-400">
            The dominant cost is the column-profiling stage, which is O(n·c) in rows and columns, followed by the correlation matrix at O(c²·n) for c numeric columns. Duplicate detection is O(n) thanks to FNV-1a hashing instead of string comparison, and near-duplicate detection is bounded to a sample of 800 rows to keep it linear in practice.
          </p>
        </Section>

        <Section index={9} title="Methodology & limitations" description="Read this before acting on any number in the report.">
          <ul className="space-y-2 text-[12px] leading-relaxed text-mist-300">
            {[
              "Statistics are computed on up to 100,000 profiled rows per upload. Row-level inspection stores up to 50,000 rows, so later operations that read stored rows may use a smaller sample.",
              "Missing cells are excluded pairwise rather than deleted listwise, so different statistics may rest on slightly different row counts (reported as n).",
              "Outliers are reported, never silently removed; the cleaning module creates a new version when a treatment is applied.",
              "Correlation measures linear (Pearson) or monotonic (Spearman) association only, and never establishes causation.",
              "Forecasts extrapolate the observed pattern; the ±1.96σ band widens with the horizon and assumes residual variance stays constant.",
              "Classification accuracy is measured on a held-out 20% stratified split and compared against a majority-class baseline.",
            ].map((item) => (
              <li key={item} className="flex gap-2">
                <Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-signal" strokeWidth={2.4} />
                {item}
              </li>
            ))}
          </ul>
        </Section>

        <footer className="mt-10 border-t border-line pt-5 text-center">
          <p className="text-[11px] text-mist-500">
            Generated by InsightForge on {formatDateTime(report.createdAt)} · report id <span className="num">{report.id.slice(0, 8)}</span> · all statistics computed in-process by the platform's own analytics engine.
          </p>
        </footer>
      </article>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-[0.14em] text-mist-500">{label}</dt>
      <dd className="mt-0.5 truncate text-mist-200" title={value}>{value}</dd>
    </div>
  );
}

function Section({ index, title, description, children }: { index: number; title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="print-break mt-9">
      <div className="mb-4 flex items-start gap-3">
        <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-signal/30 bg-signal/10 text-[12px] font-semibold text-signal">{index}</span>
        <div>
          <h2 className="heading text-[17px] font-bold text-mist-50">{title}</h2>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-mist-400">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function MiniStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-line bg-ink-850/40 px-3.5 py-3">
      <p className="text-[10px] uppercase tracking-[0.12em] text-mist-500">{label}</p>
      <p className="num mt-1 text-[16px] font-semibold text-mist-50">{value}</p>
      {hint ? <p className="mt-0.5 text-[10.5px] text-mist-500">{hint}</p> : null}
    </div>
  );
}

function fmt(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1000) return value.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (abs >= 1) return value.toFixed(2);
  if (abs === 0) return "0";
  return value.toPrecision(3);
}

function formatMetric(value: unknown): string {
  if (typeof value === "number") return Number.isFinite(value) ? (Math.abs(value) < 1 && value !== 0 ? value.toFixed(4) : fmt(value)) : "—";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.slice(0, 4).map((item) => (typeof item === "number" ? fmt(item) : String(item))).join(", ");
  if (value === null || value === undefined) return "—";
  return JSON.stringify(value).slice(0, 60);
}

/** Serialises the report into a single self-contained HTML file for offline sharing. */
function buildStandaloneHtml(title: string, summary: string, s: ReportSections): string {
  const escape = (value: unknown) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const rows = s.statistics
    .map(
      (entry) => `<tr><td>${escape(entry.column)}</td><td>${escape(entry.type)}</td><td>${(entry.completeness * 100).toFixed(1)}%</td><td>${entry.unique}</td><td>${entry.numeric ? entry.numeric.mean.toFixed(3) : "—"}</td><td>${entry.numeric ? entry.numeric.median.toFixed(3) : "—"}</td><td>${entry.numeric ? entry.numeric.stdDev.toFixed(3) : "—"}</td><td>${entry.numeric ? entry.numeric.skewness.toFixed(2) : "—"}</td></tr>`,
    )
    .join("");
  const findings = s.findings
    .map((finding, index) => `<li><strong>${index + 1}. ${escape(finding.title)}</strong> <em>(${escape(finding.severity)}, ${(finding.confidence * 100).toFixed(0)}% confidence)</em><p>${escape(finding.detail)}</p></li>`)
    .join("");
  const algorithms = s.algorithms
    .map((run) => `<li><strong>${escape(run.title)}</strong> — ${escape(run.task)} in ${run.durationMs} ms<ul>${Object.entries(run.metrics).map(([key, value]) => `<li>${escape(key)}: ${escape(formatMetric(value))}</li>`).join("")}</ul></li>`)
    .join("");

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(title)}</title>
<style>
body{font-family:Inter,"Segoe UI",system-ui,sans-serif;color:#10182a;background:#fff;margin:0;padding:40px;line-height:1.55}
h1{font-size:28px;margin:0 0 8px}h2{font-size:18px;margin:32px 0 8px;border-bottom:2px solid #2fe0c0;padding-bottom:6px}
p,li{font-size:13px}table{border-collapse:collapse;width:100%;font-size:12px;margin:12px 0}
th,td{border:1px solid #d6dce8;padding:6px 8px;text-align:left}th{background:#f3f6fb}
.meta{color:#5b6b84;font-size:12px;margin-bottom:24px}.score{font-size:34px;font-weight:700;color:#0f9d86}
ul{padding-left:20px}footer{margin-top:40px;color:#5b6b84;font-size:11px;border-top:1px solid #d6dce8;padding-top:12px}
</style></head><body>
<h1>${escape(title)}</h1><p class="meta">InsightForge automated analysis report · generated ${escape(new Date(s.generatedAt).toLocaleString())} · ${s.datasetInfo.rows.toLocaleString()} records × ${s.datasetInfo.columns} columns · source ${escape(s.datasetInfo.fileName)}</p>
<p>${escape(summary)}</p>
<h2>1. Data quality</h2><p class="score">${s.quality.score.toFixed(1)} / 100</p>
<table><tr><th>Dimension</th><th>Score</th><th>Explanation</th></tr>${s.quality.breakdown.map((entry) => `<tr><td>${escape(entry.label)}</td><td>${entry.score.toFixed(1)}%</td><td>${escape(entry.detail)}</td></tr>`).join("")}</table>
<p>Missing cells: ${s.quality.missingCells.toLocaleString()} (${(s.quality.missingPct * 100).toFixed(2)}%). Duplicate rows: ${s.quality.duplicates.duplicateRowCount.toLocaleString()} in ${s.quality.duplicates.duplicateGroups} group(s).</p>
<h2>2. Statistical results</h2><table><tr><th>Column</th><th>Type</th><th>Complete</th><th>Distinct</th><th>Mean</th><th>Median</th><th>σ</th><th>Skew</th></tr>${rows}</table>
<h2>3. Correlation analysis</h2><table><tr><th>Pair</th><th>Pearson r</th><th>Spearman ρ</th><th>Strength</th></tr>${s.correlations.topPairs.map((pair) => `<tr><td>${escape(pair.x)} × ${escape(pair.y)}</td><td>${pair.pearson.toFixed(3)}</td><td>${pair.spearman.toFixed(3)}</td><td>${escape(pair.strength)} ${escape(pair.direction)}</td></tr>`).join("")}</table>
<h2>4. Algorithm results</h2><ul>${algorithms || "<li>No models were executed for this dataset.</li>"}</ul>
<h2>5. Key findings</h2><ul>${findings}</ul>
<h2>6. Performance evaluation</h2><table><tr><th>Stage</th><th>Milliseconds</th></tr>${Object.entries(s.performance.timings).map(([stage, ms]) => `<tr><td>${escape(stage)}</td><td>${ms.toFixed(2)}</td></tr>`).join("")}</table>
<p>Throughput: ${s.performance.throughputRowsPerSecond.toLocaleString()} rows/second · in-memory table ≈ ${s.performance.memoryFootprintKb.toFixed(0)} KB.</p>
${s.notes ? `<h2>Analyst notes</h2><p>${escape(s.notes)}</p>` : ""}
<footer>Generated by InsightForge. All statistics were computed in-process by the platform's own analytics engine.</footer>
</body></html>`;
}

export function ReportShell({ children }: { children: React.ReactNode }) {
  return <div>{children}</div>;
}

export { Card };
