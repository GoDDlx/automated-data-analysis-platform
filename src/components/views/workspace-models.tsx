"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, shortNumber } from "@/lib/client";
import { Alert, Badge, Button, Card, CardHeader, Checkbox, EmptyState, Explainer, Field, Icon, Input, ProgressBar, Select, Spinner, Stat, cn, useToast } from "@/components/ui";
import { BoxPlot, CategoryBarChart, ChartFrame, ClusterScatter, ConfusionGrid, CorrelationHeatmap, ElbowChart, HistogramChart, ScatterFitChart, SharePieChart, TrendChart } from "@/components/charts";
import type { ClassificationResult, ClusterResult, ColumnProfile, DatasetProfile, ForecastResult, RegressionResult } from "@/lib/analytics/types";

interface ScatterRow {
  rowIndex: number;
  data: Record<string, unknown>;
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replace(/[, $%]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function fmt(value: number | null | undefined, digits = 3): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return value.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (abs >= 1000) return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
  if (abs >= 1) return value.toFixed(Math.min(digits, 2));
  if (abs === 0) return "0";
  return value.toPrecision(3);
}

/* ==================================================================== EDA */

export function EdaPanel({ datasetId, profiles, analysis }: { datasetId: string; profiles: ColumnProfile[]; analysis: DatasetProfile | null }) {
  const [selected, setSelected] = useState<string>(profiles.find((p) => p.kind === "numeric")?.name ?? profiles[0]?.name ?? "");
  const [rows, setRows] = useState<ScatterRow[]>([]);
  const [pair, setPair] = useState<{ x: string; y: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<{ rows: ScatterRow[] }>(`/api/datasets/${datasetId}/rows?limit=500`)
      .then((result) => { if (!cancelled) setRows(result.rows); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [datasetId]);

  const column = profiles.find((p) => p.name === selected);

  const scatterData = useMemo(() => {
    if (!pair) return [];
    return rows
      .map((row) => ({ x: toNumber(row.data[pair.x]), y: toNumber(row.data[pair.y]) }))
      .filter((point): point is { x: number; y: number } => point.x !== null && point.y !== null)
      .slice(0, 500);
  }, [pair, rows]);

  if (profiles.length === 0) {
    return <EmptyState icon="chart" title="Run the analysis first" description="Open the Overview tab and press “Run automated analysis” to profile this dataset." />;
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader icon="grid" title="Column explorer" subtitle="Every column with its detected type, completeness and cardinality. Select one to see its full statistical profile." />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[12px]">
            <thead>
              <tr className="border-b border-line-soft text-left text-[10.5px] uppercase tracking-[0.12em] text-mist-500">
                <th className="px-4 py-2.5 font-medium">Column</th>
                <th className="px-3 py-2.5 font-medium">Type</th>
                <th className="px-3 py-2.5 font-medium">Distinct</th>
                <th className="px-3 py-2.5 font-medium">Missing</th>
                <th className="px-3 py-2.5 font-medium">Completeness</th>
                <th className="px-4 py-2.5 font-medium">Summary</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((profile) => (
                <tr
                  key={profile.name}
                  onClick={() => setSelected(profile.name)}
                  className={cn("cursor-pointer border-b border-line-soft/60 transition-colors", selected === profile.name ? "bg-signal/8" : "hover:bg-white/3")}
                >
                  <td className="px-4 py-2.5">
                    <span className="font-medium text-mist-100">{profile.name}</span>
                    <span className="num ml-2 text-[10px] text-mist-600">#{profile.position + 1}</span>
                  </td>
                  <td className="px-3 py-2.5"><Badge tone={typeTone(profile.kind)}>{profile.kind}</Badge></td>
                  <td className="num px-3 py-2.5 text-mist-300">{shortNumber(profile.unique)}</td>
                  <td className={cn("num px-3 py-2.5", profile.missingPct > 0.2 ? "text-amber" : "text-mist-400")}>{shortNumber(profile.missing)}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <ProgressBar value={profile.completeness * 100} tone={profile.completeness > 0.9 ? "signal" : profile.completeness > 0.6 ? "amber" : "rose"} className="w-20" />
                      <span className="num text-[10.5px] text-mist-400">{(profile.completeness * 100).toFixed(0)}%</span>
                    </div>
                  </td>
                  <td className="num max-w-[260px] truncate px-4 py-2.5 text-[11px] text-mist-400">{summaryOf(profile)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {column ? (
        <Card>
          <CardHeader
            icon="chart"
            title={`Statistical profile · ${column.name}`}
            subtitle={`Detected as ${column.rawType}. ${column.warnings.length > 0 ? column.warnings[0] : "No warnings for this column."}`}
            action={
              <Select value={selected} onChange={(event) => setSelected(event.target.value)} className="h-8 w-52 text-xs" aria-label="Choose column">
                {profiles.map((profile) => (
                  <option key={profile.name} value={profile.name}>{profile.name}</option>
                ))}
              </Select>
            }
          />
          <div className="space-y-4 p-5">
            {column.numeric ? <NumericProfile column={column} /> : null}
            {column.categorical && !column.numeric ? <CategoricalProfile column={column} /> : null}
            {column.datetime ? <DatetimeProfile column={column} /> : null}
            {column.warnings.length > 0 ? (
              <div className="space-y-1.5">
                {column.warnings.map((warning) => (
                  <p key={warning} className="flex items-start gap-2 text-[11.5px] leading-relaxed text-amber">
                    <Icon name="alert" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {warning}
                  </p>
                ))}
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}

      {analysis && analysis.correlation.columns.length >= 2 ? (
        <Card>
          <CardHeader icon="brain" title="Correlation analysis" subtitle={`${analysis.correlation.columns.length} numeric columns · Pearson coefficients, verified against Spearman rank correlation.`} />
          <div className="p-5">
            <CorrelationHeatmap columns={analysis.correlation.columns} matrix={analysis.correlation.matrix} onSelect={(x, y) => (x === y ? setPair(null) : setPair({ x, y }))} />
            {pair ? (
              <div className="mt-5">
                <ChartFrame title={`${pair.x} vs ${pair.y}`} subtitle={`${scatterData.length} complete pairs sampled from the stored rows.`} height={300} action={<Button size="sm" variant="ghost" icon="close" onClick={() => setPair(null)}>Clear</Button>}>
                  <ScatterFitChart points={scatterData} xLabel={pair.x} yLabel={pair.y} />
                </ChartFrame>
              </div>
            ) : (
              <p className="mt-4 text-[11.5px] text-mist-500">Click any off-diagonal cell to scatter that pair.</p>
            )}
            <div className="mt-5 grid gap-2 md:grid-cols-2">
              {analysis.correlation.pairs.slice(0, 8).map((entry) => (
                <button key={`${entry.x}-${entry.y}`} onClick={() => setPair({ x: entry.x, y: entry.y })} className="surface-flat flex items-center gap-3 px-3 py-2 text-left transition-colors hover:border-signal/40">
                  <span className="num w-14 shrink-0 text-right text-[13px] font-semibold" style={{ color: entry.pearson >= 0 ? "#2fe0c0" : "#ff6b7a" }}>{entry.pearson.toFixed(2)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11.5px] text-mist-200">{entry.x} × {entry.y}</span>
                    <span className="block text-[10px] text-mist-500">{entry.strength} {entry.direction} · ρ = {entry.spearman.toFixed(2)} · n = {entry.n}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </Card>
      ) : null}

      <Explainer title="How to read these statistics">
        <span className="space-y-1 block">
          <b className="text-mist-200">Standard deviation (σ)</b> is the average distance of values from the mean; a large σ relative to the mean (coefficient of variation) means the column is volatile.{" "}
          <b className="text-mist-200">Skewness</b> describes asymmetry — positive skew means a long right tail, so the mean overstates the typical value and the median is safer.{" "}
          <b className="text-mist-200">Kurtosis</b> (excess) describes tail weight — above 0 warns of extreme values.{" "}
          <b className="text-mist-200">Entropy</b> measures how evenly a categorical column is spread: 0 bits means one value dominates, log₂(k) bits means a perfectly even split across k categories.
        </span>
      </Explainer>
    </div>
  );
}

function NumericProfile({ column }: { column: ColumnProfile }) {
  const stats = column.numeric;
  if (!stats) return null;
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Mean (μ)" value={fmt(stats.mean)} hint={`Std. error ±${fmt(stats.stdErr)}`} icon="gauge" tone="signal" />
        <Stat label="Median" value={fmt(stats.median)} hint={`Mode ${stats.mode === null ? "none" : fmt(stats.mode)}`} icon="chart" tone="sky" />
        <Stat label="Std. deviation (σ)" value={fmt(stats.stdDev)} hint={`Variance ${fmt(stats.variance)} · CV ${(stats.cv * 100).toFixed(1)}%`} icon="layers" tone="violet" />
        <Stat label="Range" value={`${fmt(stats.min)} → ${fmt(stats.max)}`} hint={`Spread ${fmt(stats.range)} · IQR ${fmt(stats.iqr)}`} icon="grid" tone="lime" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartFrame title={`Histogram of ${column.name}`} subtitle={`Binning rule: ${stats.binMethod} · ${stats.histogram.length} bins · density shows the empirical distribution.`} height={250}>
          <HistogramChart bins={stats.histogram} mean={stats.mean} median={stats.median} />
        </ChartFrame>
        <ChartFrame title="Five-number summary & outliers" subtitle="Dashed lines are the Tukey fences (Q1 − 1.5·IQR, Q3 + 1.5·IQR); red dots are outliers." height={250}>
          <div className="flex h-full flex-col justify-center gap-4">
            <BoxPlot label={column.name} stats={{ min: stats.min, q1: stats.q1, median: stats.median, q3: stats.q3, max: stats.max, lowerFence: stats.iqrLowerFence, upperFence: stats.iqrUpperFence, outliers: stats.outliers.map((o) => o.value) }} />
            <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-4">
              <MiniKV label="P5" value={fmt(stats.p5)} />
              <MiniKV label="Q1" value={fmt(stats.q1)} />
              <MiniKV label="Q3" value={fmt(stats.q3)} />
              <MiniKV label="P95" value={fmt(stats.p95)} />
              <MiniKV label="Skewness" value={fmt(stats.skewness)} />
              <MiniKV label="Kurtosis" value={fmt(stats.kurtosis)} />
              <MiniKV label="MAD" value={fmt(stats.mad)} />
              <MiniKV label="Sum" value={fmt(stats.sum)} />
            </div>
          </div>
        </ChartFrame>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <DetectorCard title="IQR / Tukey fences" count={stats.iqrOutlierCount} pct={stats.iqrOutlierPct} detail={`Fences [${fmt(stats.iqrLowerFence)}, ${fmt(stats.iqrUpperFence)}]. Distribution-free, the classic box-plot rule.`} />
        <DetectorCard title="Standard z-score" count={stats.zScoreOutlierCount} pct={stats.count > 0 ? stats.zScoreOutlierCount / stats.count : 0} detail="|x − μ| / σ > 3. Sensitive to the very outliers it detects (masking)." />
        <DetectorCard title="Modified z-score (MAD)" count={stats.madOutlierCount} pct={stats.count > 0 ? stats.madOutlierCount / stats.count : 0} detail="0.6745·(x − median)/MAD > 3.5. Robust — 50% breakdown point." />
      </div>
    </>
  );
}

function DetectorCard({ title, count, pct, detail }: { title: string; count: number; pct: number; detail: string }) {
  return (
    <div className={cn("surface-flat p-3.5", count > 0 && "border-amber/30")}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[12px] font-semibold text-mist-100">{title}</p>
        <p className={cn("num text-lg font-bold", count > 0 ? "text-amber" : "text-mist-500")}>{count}</p>
      </div>
      <ProgressBar value={pct * 100} tone={count > 0 ? "amber" : "signal"} className="mt-2" />
      <p className="mt-2 text-[10.5px] leading-relaxed text-mist-500">{detail}</p>
    </div>
  );
}

function CategoricalProfile({ column }: { column: ColumnProfile }) {
  const stats = column.categorical;
  if (!stats) return null;
  const data = stats.categories.slice(0, 10).map((entry) => ({ name: entry.value.length > 20 ? `${entry.value.slice(0, 19)}…` : entry.value, value: entry.count }));
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Cardinality" value={shortNumber(stats.cardinality)} hint={`${stats.rareValueCount} rare (<1%) level(s)`} icon="layers" tone="sky" />
        <Stat label="Most frequent" value={stats.topValue ?? "—"} hint={`${(stats.topShare * 100).toFixed(1)}% of all rows`} icon="chart" tone="signal" />
        <Stat label="Entropy" value={`${stats.entropy.toFixed(3)} bits`} hint={`Normalised ${(stats.normalisedEntropy * 100).toFixed(0)}% of maximum`} icon="brain" tone="violet" />
        <Stat label="Gini impurity" value={stats.gini.toFixed(3)} hint="Split criterion used by decision trees" icon="gauge" tone="amber" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartFrame title={`Frequency of ${column.name}`} subtitle="Top categories by record count." height={260}>
          <CategoryBarChart data={data} horizontal={stats.cardinality > 6} />
        </ChartFrame>
        <ChartFrame title="Share of records" subtitle="Proportional composition of the column." height={260}>
          <SharePieChart data={stats.categories.slice(0, 7).map((entry) => ({ name: entry.value, value: entry.count }))} />
        </ChartFrame>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-[11.5px]">
          <thead>
            <tr className="border-b border-line-soft text-left text-[10px] uppercase tracking-[0.12em] text-mist-500">
              <th className="px-3 py-2 font-medium">Value</th>
              <th className="px-3 py-2 font-medium">Count</th>
              <th className="px-3 py-2 font-medium">Share</th>
              <th className="px-3 py-2 font-medium">Distribution</th>
            </tr>
          </thead>
          <tbody>
            {stats.categories.slice(0, 15).map((entry) => (
              <tr key={entry.value} className="border-b border-line-soft/60">
                <td className="max-w-[220px] truncate px-3 py-2 text-mist-100" title={entry.value}>{entry.value}</td>
                <td className="num px-3 py-2 text-mist-300">{shortNumber(entry.count)}</td>
                <td className="num px-3 py-2 text-mist-400">{(entry.pct * 100).toFixed(1)}%</td>
                <td className="px-3 py-2"><ProgressBar value={entry.pct * 100} tone="signal" className="w-32" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function DatetimeProfile({ column }: { column: ColumnProfile }) {
  const stats = column.datetime;
  if (!stats) return null;
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Earliest" value={stats.min.slice(0, 10)} hint={`Granularity: ${stats.granularity}`} icon="clock" tone="sky" />
        <Stat label="Latest" value={stats.max.slice(0, 10)} hint={`${Math.round(stats.spanDays).toLocaleString()} day span`} icon="clock" tone="signal" />
        <Stat label="Ordered?" value={stats.monotonic ? "Yes" : "No"} hint={stats.monotonic ? "Safe to treat as a time series" : "Sort before forecasting"} icon="check" tone={stats.monotonic ? "lime" : "amber"} />
        <Stat label="Distinct timestamps" value={shortNumber(column.unique)} hint={`${(column.uniquePct * 100).toFixed(1)}% unique`} icon="grid" tone="violet" />
      </div>
      {stats.series.length > 1 ? (
        <ChartFrame title={`Records per ${stats.granularity}`} subtitle="Volume over time — a first look at seasonality and coverage gaps." height={260}>
          <TrendChart data={stats.series.slice(-120).map((entry) => ({ label: entry.label, actual: entry.count }))} />
        </ChartFrame>
      ) : null}
    </>
  );
}

function MiniKV({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-[0.12em] text-mist-500">{label}</p>
      <p className="num text-[12px] text-mist-100">{value}</p>
    </div>
  );
}

function summaryOf(column: ColumnProfile): string {
  if (column.numeric) return `μ ${fmt(column.numeric.mean)} · σ ${fmt(column.numeric.stdDev)} · [${fmt(column.numeric.min)}, ${fmt(column.numeric.max)}]`;
  if (column.categorical) return `${column.categorical.cardinality} levels · top "${column.categorical.topValue}" ${(column.categorical.topShare * 100).toFixed(0)}%`;
  if (column.datetime) return `${column.datetime.min.slice(0, 10)} → ${column.datetime.max.slice(0, 10)}`;
  return `${column.unique} distinct values`;
}

function typeTone(kind: string): "signal" | "sky" | "amber" | "violet" | "lime" | "neutral" | "rose" {
  switch (kind) {
    case "numeric": return "signal";
    case "categorical": return "sky";
    case "boolean": return "lime";
    case "datetime": return "violet";
    case "identifier": return "amber";
    default: return "neutral";
  }
}

/* ============================================================ ALGORITHMS */

type Task = "regression" | "multiple-regression" | "clustering" | "classification" | "forecast" | "outliers";

export function AlgorithmsPanel({ datasetId, profiles, runs }: { datasetId: string; profiles: ColumnProfile[]; runs: { id: string; task: string; title: string; metrics: Record<string, unknown>; durationMs: number; createdAt: string }[] }) {
  const toast = useToast();
  const [task, setTask] = useState<Task>("regression");
  const numeric = profiles.filter((p) => p.kind === "numeric").map((p) => p.name);
  const categorical = profiles.filter((p) => p.kind === "categorical" || p.kind === "boolean").map((p) => p.name);
  const datetime = profiles.find((p) => p.kind === "datetime")?.name;

  const [x, setX] = useState(numeric[0] ?? "");
  const [y, setY] = useState(numeric[1] ?? numeric[0] ?? "");
  const [predictX, setPredictX] = useState("");
  const [features, setFeatures] = useState<string[]>(numeric.slice(0, 3));
  const [clusterColumns, setClusterColumns] = useState<string[]>(numeric.slice(0, 3));
  const [k, setK] = useState(3);
  const [target, setTarget] = useState(categorical[0] ?? "");
  const [forecastColumn, setForecastColumn] = useState(numeric[0] ?? "");
  const [method, setMethod] = useState<"ses" | "holt" | "movingAverage" | "linearTrend">("holt");
  const [horizon, setHorizon] = useState(6);
  const [outlierColumn, setOutlierColumn] = useState(numeric[0] ?? "");
  const [outlierMethod, setOutlierMethod] = useState<"iqr" | "zscore" | "mad">("iqr");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ task: Task; title: string; metrics: Record<string, unknown>; payload: Record<string, unknown>; durationMs: number } | null>(null);

  const run = useCallback(async () => {
    setBusy(true);
    setError(null);
    const body: Record<string, unknown> = { task };
    if (task === "regression") {
      body.x = x;
      body.y = y;
      if (predictX.trim() !== "" && Number.isFinite(Number(predictX))) body.predictX = Number(predictX);
    } else if (task === "multiple-regression") {
      body.target = y;
      body.features = features.filter((f) => f !== y);
    } else if (task === "clustering") {
      body.columns = clusterColumns;
      body.k = k;
    } else if (task === "classification") {
      body.target = target;
      body.features = [];
    } else if (task === "forecast") {
      body.column = forecastColumn;
      body.method = method;
      body.horizon = horizon;
    } else {
      body.column = outlierColumn;
      body.outlierMethod = outlierMethod;
    }
    try {
      const payload = await api<typeof result & object>(`/api/datasets/${datasetId}/model`, { method: "POST", body: JSON.stringify(body) });
      setResult(payload as never);
      toast.push(`${payload.title} completed in ${payload.durationMs} ms.`, "signal");
    } catch (err) {
      const message = err instanceof Error ? err.message : "The algorithm could not run.";
      setError(message);
      toast.push(message, "rose");
    } finally {
      setBusy(false);
    }
  }, [task, x, y, predictX, features, clusterColumns, k, target, forecastColumn, method, horizon, outlierColumn, outlierMethod, datasetId, toast]);

  if (numeric.length === 0 && categorical.length === 0) {
    return <EmptyState icon="brain" title="No analysable columns" description="This dataset has no numeric or categorical columns with enough populated values to model." />;
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[340px_1fr]">
      <div className="space-y-4">
        <Card>
          <CardHeader icon="brain" title="Algorithm console" subtitle="Choose a model, configure it and run it against the stored rows. Results are persisted with their metrics and duration." />
          <div className="space-y-3 p-4">
            <div className="grid grid-cols-2 gap-1.5">
              {([
                ["regression", "Linear regression"],
                ["multiple-regression", "Multiple regression"],
                ["clustering", "k-means clustering"],
                ["classification", "Naive Bayes"],
                ["forecast", "Forecasting"],
                ["outliers", "Outlier audit"],
              ] as [Task, string][]).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => setTask(value)}
                  className={cn("rounded-lg border px-2.5 py-2 text-left text-[11.5px] font-medium transition-colors", task === value ? "border-signal/50 bg-signal/10 text-signal" : "border-line bg-ink-850/50 text-mist-400 hover:text-mist-100")}
                >
                  {label}
                </button>
              ))}
            </div>

            {task === "regression" ? (
              <>
                <Field label="Predictor (X)" required><Select value={x} onChange={(e) => setX(e.target.value)}>{numeric.map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
                <Field label="Response (Y)" required><Select value={y} onChange={(e) => setY(e.target.value)}>{numeric.filter((n) => n !== x).map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
                <Field label="Predict for X = (optional)" hint="Extrapolates the fitted line at this value.">
                  <Input value={predictX} onChange={(e) => setPredictX(e.target.value)} placeholder="e.g. 120" inputMode="decimal" />
                </Field>
              </>
            ) : null}

            {task === "multiple-regression" ? (
              <>
                <Field label="Response (Y)" required><Select value={y} onChange={(e) => setY(e.target.value)}>{numeric.map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
                <Field label="Predictors" required hint="At least two numeric columns. Collinear predictors inflate the condition number.">
                  <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-lg border border-line bg-ink-850/60 p-2.5">
                    {numeric.filter((n) => n !== y).map((n) => (
                      <Checkbox key={n} label={n} checked={features.includes(n)} onChange={(checked) => setFeatures((current) => (checked ? [...current, n] : current.filter((f) => f !== n)))} />
                    ))}
                  </div>
                </Field>
              </>
            ) : null}

            {task === "clustering" ? (
              <>
                <Field label="Feature columns" required hint="All features are z-scored before clustering.">
                  <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-lg border border-line bg-ink-850/60 p-2.5">
                    {numeric.map((n) => (
                      <Checkbox key={n} label={n} checked={clusterColumns.includes(n)} onChange={(checked) => setClusterColumns((current) => (checked ? [...current, n] : current.filter((f) => f !== n)))} />
                    ))}
                  </div>
                </Field>
                <Field label={`Clusters (k = ${k})`} hint="The elbow and silhouette curves below suggest the best k.">
                  <input type="range" min={2} max={8} value={k} onChange={(e) => setK(Number(e.target.value))} className="w-full accent-[#2fe0c0]" aria-label="Number of clusters" />
                </Field>
              </>
            ) : null}

            {task === "classification" ? (
              <Field label="Target class column" required hint="A categorical column with 2–20 distinct classes. All other usable columns become features automatically.">
                <Select value={target} onChange={(e) => setTarget(e.target.value)}>
                  {categorical.map((n) => <option key={n} value={n}>{n}</option>)}
                </Select>
              </Field>
            ) : null}

            {task === "forecast" ? (
              <>
                <Field label="Series column" required><Select value={forecastColumn} onChange={(e) => setForecastColumn(e.target.value)}>{numeric.map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
                <Field label="Method" hint={datetime ? `Aggregated by ${datetime} when present.` : "Values are taken in stored row order."}>
                  <Select value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
                    <option value="holt">Holt linear trend (double exponential smoothing)</option>
                    <option value="ses">Simple exponential smoothing</option>
                    <option value="movingAverage">Moving average</option>
                    <option value="linearTrend">OLS trend extrapolation</option>
                  </Select>
                </Field>
                <Field label={`Horizon (${horizon} steps ahead)`}>
                  <input type="range" min={1} max={18} value={horizon} onChange={(e) => setHorizon(Number(e.target.value))} className="w-full accent-[#2fe0c0]" aria-label="Forecast horizon" />
                </Field>
              </>
            ) : null}

            {task === "outliers" ? (
              <>
                <Field label="Column" required><Select value={outlierColumn} onChange={(e) => setOutlierColumn(e.target.value)}>{numeric.map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
                <Field label="Detector" hint="IQR is distribution-free; MAD is robust; z-score assumes normality.">
                  <Select value={outlierMethod} onChange={(e) => setOutlierMethod(e.target.value as typeof outlierMethod)}>
                    <option value="iqr">Tukey IQR fences</option>
                    <option value="mad">Modified z-score (MAD)</option>
                    <option value="zscore">Standard z-score</option>
                  </Select>
                </Field>
              </>
            ) : null}

            <Button className="w-full" icon="play" loading={busy} onClick={() => void run()}>Run {labelFor(task)}</Button>
            {error ? <Alert tone="rose">{error}</Alert> : null}
          </div>
        </Card>

        {runs.length > 0 ? (
          <Card>
            <CardHeader icon="clock" title="Run history" subtitle={`${runs.length} model run(s) stored for this dataset.`} />
            <ul className="max-h-72 divide-y divide-line-soft overflow-y-auto">
              {runs.map((run) => (
                <li key={run.id} className="px-4 py-2.5">
                  <p className="truncate text-[11.5px] font-medium text-mist-200">{run.title}</p>
                  <p className="num mt-0.5 text-[10px] text-mist-500">{run.task} · {run.durationMs} ms · {new Date(run.createdAt).toLocaleString()}</p>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>

      <div>
        {busy && !result ? (
          <Card className="flex items-center justify-center gap-3 p-16 text-mist-400"><Spinner className="h-5 w-5 text-signal" /> <span className="text-[13px]">Running {labelFor(task)}…</span></Card>
        ) : !result ? (
          <Card>
            <EmptyState icon="play" title="Configure and run a model" description="Pick an algorithm on the left, choose its inputs and press Run. Results appear here with the metrics, the fitted values and an explanation of what they mean." />
          </Card>
        ) : (
          <ResultView result={result} />
        )}
      </div>
    </div>
  );
}

function labelFor(task: Task): string {
  switch (task) {
    case "regression": return "linear regression";
    case "multiple-regression": return "multiple regression";
    case "clustering": return "k-means clustering";
    case "classification": return "Naive Bayes classifier";
    case "forecast": return "forecast";
    default: return "outlier audit";
  }
}

function ResultView({ result }: { result: { task: Task; title: string; metrics: Record<string, unknown>; payload: Record<string, unknown>; durationMs: number } }) {
  switch (result.task) {
    case "regression":
      return <RegressionResultView result={result.payload as unknown as RegressionResult} title={result.title} durationMs={result.durationMs} />;
    case "multiple-regression":
      return <MultipleRegressionView payload={result.payload} title={result.title} durationMs={result.durationMs} />;
    case "clustering":
      return <ClusteringResultView result={result.payload as unknown as ClusterResult} title={result.title} durationMs={result.durationMs} />;
    case "classification":
      return <ClassificationResultView result={result.payload as unknown as ClassificationResult} title={result.title} durationMs={result.durationMs} />;
    case "forecast":
      return <ForecastResultView result={result.payload as unknown as ForecastResult} title={result.title} durationMs={result.durationMs} />;
    default:
      return <OutlierResultView payload={result.payload} title={result.title} durationMs={result.durationMs} />;
  }
}

function MetricRow({ items }: { items: { label: string; value: string; hint?: string }[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="surface-flat px-3.5 py-3">
          <p className="text-[10px] uppercase tracking-[0.12em] text-mist-500">{item.label}</p>
          <p className="num mt-1 text-lg font-semibold text-mist-50">{item.value}</p>
          {item.hint ? <p className="mt-0.5 text-[10.5px] leading-relaxed text-mist-500">{item.hint}</p> : null}
        </div>
      ))}
    </div>
  );
}

function RegressionResultView({ result, title, durationMs }: { result: RegressionResult; title: string; durationMs: number }) {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader icon="chart" title={title} subtitle={`Ordinary least squares · fitted on ${result.n} complete pairs in ${durationMs} ms.`} action={<Badge tone={result.r2 > 0.6 ? "signal" : result.r2 > 0.3 ? "amber" : "rose"}>R² = {(result.r2 * 100).toFixed(1)}%</Badge>} />
        <div className="space-y-4 p-5">
          <div className="surface-flat px-4 py-3">
            <p className="text-[10px] uppercase tracking-[0.12em] text-mist-500">Fitted model</p>
            <p className="num mt-1 text-[15px] font-semibold text-signal">{result.equation}</p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-mist-400">
              For every unit increase in <b className="text-mist-200">{result.xColumn}</b>, <b className="text-mist-200">{result.yColumn}</b> changes by <b className="text-mist-200">{fmt(result.slope)}</b>. The line crosses the Y axis at {fmt(result.intercept)}.
            </p>
          </div>
          <MetricRow
            items={[
              { label: "R² (explained variance)", value: `${(result.r2 * 100).toFixed(1)}%`, hint: `Adjusted R² ${(result.adjR2 * 100).toFixed(1)}%` },
              { label: "Pearson r", value: result.r.toFixed(4), hint: `${result.r >= 0 ? "Positive" : "Negative"} linear association` },
              { label: "RMSE", value: fmt(result.rmse), hint: `MAE ${fmt(result.mae)}` },
              { label: "MAPE", value: `${(result.mape * 100).toFixed(2)}%`, hint: "Mean absolute percentage error" },
            ]}
          />
          <ChartFrame title={`${result.yColumn} against ${result.xColumn}`} subtitle="Points are observations; the amber line is the least-squares fit." height={320}>
            <ScatterFitChart points={result.points.slice(0, 1200)} line={result.line} xLabel={result.xColumn} yLabel={result.yColumn} />
          </ChartFrame>
          {result.prediction ? (
            <Alert tone="signal" title="Prediction">
              At {result.xColumn} = <b className="num">{fmt(result.prediction.input)}</b> the model predicts {result.yColumn} ≈ <b className="num">{fmt(result.prediction.output)}</b>. Extrapolation outside the observed range is indicative only.
            </Alert>
          ) : null}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="surface-flat p-4">
              <p className="mb-2 text-[11px] uppercase tracking-[0.12em] text-mist-500">ANOVA</p>
              <table className="w-full text-[11.5px]">
                <thead><tr className="text-left text-[10px] uppercase tracking-wider text-mist-500"><th className="py-1 font-medium">Source</th><th className="py-1 font-medium">df</th><th className="py-1 font-medium">SS</th><th className="py-1 font-medium">MS</th><th className="py-1 font-medium">F</th></tr></thead>
                <tbody>
                  {result.anova.map((row) => (
                    <tr key={row.source} className="border-t border-line-soft/60">
                      <td className="py-1.5 text-mist-200">{row.source}</td>
                      <td className="num py-1.5 text-mist-400">{row.df}</td>
                      <td className="num py-1.5 text-mist-400">{fmt(row.sumSquares)}</td>
                      <td className="num py-1.5 text-mist-400">{row.meanSquare ? fmt(row.meanSquare) : "—"}</td>
                      <td className="num py-1.5 text-mist-400">{row.f ? fmt(row.f, 2) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="surface-flat p-4">
              <p className="mb-2 text-[11px] uppercase tracking-[0.12em] text-mist-500">Largest residuals</p>
              <ul className="space-y-1">
                {[...result.points].sort((a, b) => Math.abs(b.residual) - Math.abs(a.residual)).slice(0, 6).map((point) => (
                  <li key={`${point.rowIndex}`} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="num text-mist-500">row {point.rowIndex + 1}</span>
                    <span className="num text-mist-300">actual {fmt(point.y)} · fit {fmt(point.predicted)}</span>
                    <span className={cn("num font-semibold", Math.abs(point.residual) > 0 ? "text-amber" : "text-mist-400")}>{point.residual >= 0 ? "+" : "−"}{fmt(Math.abs(point.residual))}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </Card>
      <Explainer title="Interpreting a regression">
        R² is the proportion of variance in Y explained by X — 0.65 means 65% of the movement is captured by the line. RMSE is the typical prediction error in Y's own units, and MAPE expresses that error as a percentage, which is easier to judge across datasets. A large F statistic with a small residual mean square suggests the relationship is unlikely to be chance.
      </Explainer>
    </div>
  );
}

function MultipleRegressionView({ payload, title, durationMs }: { payload: Record<string, unknown>; title: string; durationMs: number }) {
  const features = (payload.features as string[]) ?? [];
  const coefficients = (payload.coefficients as number[]) ?? [];
  const standardised = (payload.standardised as number[]) ?? [];
  const rows = (payload.rows as { rowIndex: number; actual: number; predicted: number }[]) ?? [];
  return (
    <Card>
      <CardHeader icon="layers" title={title} subtitle={`Normal equations solved by Gauss–Jordan elimination in ${durationMs} ms · n = ${payload.n as number}.`} action={<Badge tone="signal">R² = {((payload.r2 as number) * 100).toFixed(1)}%</Badge>} />
      <div className="space-y-4 p-5">
        <MetricRow
          items={[
            { label: "R²", value: `${((payload.r2 as number) * 100).toFixed(1)}%`, hint: `Adjusted ${((payload.adjR2 as number) * 100).toFixed(1)}%` },
            { label: "RMSE", value: fmt(payload.rmse as number), hint: "Typical prediction error" },
            { label: "Intercept", value: fmt(payload.intercept as number), hint: "Predicted value when all predictors are 0" },
            { label: "Condition number", value: fmt(payload.conditionNumber as number, 1), hint: "> 1000 warns of collinearity" },
          ]}
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-[12px]">
            <thead><tr className="border-b border-line-soft text-left text-[10px] uppercase tracking-[0.12em] text-mist-500"><th className="px-3 py-2 font-medium">Predictor</th><th className="px-3 py-2 font-medium">Coefficient</th><th className="px-3 py-2 font-medium">Standardised β</th><th className="px-3 py-2 font-medium">Relative importance</th></tr></thead>
            <tbody>
              {features.map((feature, index) => {
                const maxAbs = Math.max(...standardised.map(Math.abs), 1e-9);
                return (
                  <tr key={feature} className="border-b border-line-soft/60">
                    <td className="px-3 py-2 font-medium text-mist-100">{feature}</td>
                    <td className="num px-3 py-2" style={{ color: (coefficients[index] ?? 0) >= 0 ? "#2fe0c0" : "#ff6b7a" }}>{fmt(coefficients[index])}</td>
                    <td className="num px-3 py-2 text-mist-300">{fmt(standardised[index])}</td>
                    <td className="px-3 py-2"><ProgressBar value={(Math.abs(standardised[index] ?? 0) / maxAbs) * 100} tone="violet" className="w-36" /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {rows.length > 0 ? (
          <ChartFrame title="Actual vs predicted" subtitle={`${rows.length} sampled observations.`} height={280}>
            <TrendChart data={rows.slice(0, 120).map((row) => ({ label: `#${row.rowIndex + 1}`, actual: row.actual, fitted: row.predicted }))} />
          </ChartFrame>
        ) : null}
      </div>
    </Card>
  );
}

function ClusteringResultView({ result, title, durationMs }: { result: ClusterResult; title: string; durationMs: number }) {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader icon="brain" title={title} subtitle={`k-means++ seeding, Lloyd iterations converged in ${result.iterations} step(s) · ${durationMs} ms.`} action={<Badge tone={result.silhouette > 0.4 ? "signal" : result.silhouette > 0.2 ? "amber" : "rose"}>silhouette {result.silhouette.toFixed(3)}</Badge>} />
        <div className="space-y-4 p-5">
          <MetricRow
            items={[
              { label: "Silhouette", value: result.silhouette.toFixed(3), hint: "−1…1 · cohesion vs separation" },
              { label: "Calinski–Harabasz", value: fmt(result.calinskiHarabasz, 1), hint: "Higher is better" },
              { label: "Davies–Bouldin", value: result.daviesBouldin.toFixed(3), hint: "Lower is better" },
              { label: "Inertia (SSW)", value: fmt(result.inertia, 1), hint: "Within-cluster sum of squares" },
            ]}
          />
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartFrame title="Cluster map (PCA projection)" subtitle="High-dimensional clusters projected onto the first two principal components of the scaled feature space." height={300}>
              <ClusterScatter points={result.points} />
            </ChartFrame>
            <ChartFrame title="Choosing k" subtitle="Inertia falls as k grows; the silhouette peaks at the most defensible k." height={300}>
              <ElbowChart data={result.elbow} />
            </ChartFrame>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-[11.5px]">
              <thead><tr className="border-b border-line-soft text-left text-[10px] uppercase tracking-[0.12em] text-mist-500"><th className="px-3 py-2 font-medium">Cluster</th><th className="px-3 py-2 font-medium">Members</th><th className="px-3 py-2 font-medium">Share</th>{result.columns.map((c) => <th key={c} className="px-3 py-2 font-medium">mean {c}</th>)}</tr></thead>
              <tbody>
                {result.clusters.map((cluster) => (
                  <tr key={cluster.id} className="border-b border-line-soft/60">
                    <td className="px-3 py-2"><span className="inline-flex items-center gap-2 font-medium text-mist-100"><span className="h-2.5 w-2.5 rounded-full" style={{ background: ["#2fe0c0", "#6ea8fe", "#f5a524", "#ff6b7a", "#a3e635", "#b39ddb", "#4fd1ff", "#ff9f6e"][cluster.id % 8] }} />Cluster {cluster.id + 1}</span></td>
                    <td className="num px-3 py-2 text-mist-300">{shortNumber(cluster.size)}</td>
                    <td className="num px-3 py-2 text-mist-400">{(cluster.pct * 100).toFixed(1)}%</td>
                    {result.columns.map((c) => <td key={c} className="num px-3 py-2 text-mist-300">{fmt(cluster.centroid[c])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Card>
      <Explainer title="Reading cluster validity indices">
        The silhouette averages (b − a)/max(a,b) over all points, where a is the mean distance to your own cluster and b the mean distance to the nearest other cluster. Above 0.5 means well-separated groups; below 0.2 means the clusters overlap heavily and k should probably be smaller. Calinski–Harabasz rewards compact, spread-apart clusters; Davies–Bouldin penalises clusters that are wide relative to how far apart their centres are.
      </Explainer>
    </div>
  );
}

function ClassificationResultView({ result, title, durationMs }: { result: ClassificationResult; title: string; durationMs: number }) {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader icon="shield" title={title} subtitle={`${result.algorithm} · trained on ${result.trainSize} rows, evaluated on a stratified held-out set of ${result.testSize} in ${durationMs} ms.`} action={<Badge tone={result.accuracy > result.baselineAccuracy ? "signal" : "amber"}>accuracy {(result.accuracy * 100).toFixed(1)}%</Badge>} />
        <div className="space-y-4 p-5">
          <MetricRow
            items={[
              { label: "Accuracy", value: `${(result.accuracy * 100).toFixed(1)}%`, hint: `Majority-class baseline ${(result.baselineAccuracy * 100).toFixed(1)}%` },
              { label: "Macro precision", value: `${(result.precision * 100).toFixed(1)}%`, hint: "Unweighted mean over classes" },
              { label: "Macro recall", value: `${(result.recall * 100).toFixed(1)}%`, hint: `Balanced accuracy ${(result.balancedAccuracy * 100).toFixed(1)}%` },
              { label: "Macro F1", value: result.f1.toFixed(3), hint: "Harmonic mean of precision and recall" },
            ]}
          />
          {result.accuracy <= result.baselineAccuracy ? (
            <Alert tone="amber" title="Model is no better than guessing the majority class">
              The target is likely too imbalanced or the features are not informative. Try a different target column, remove highly correlated predictors, or collect more rows.
            </Alert>
          ) : null}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="surface-flat p-4">
              <p className="mb-3 text-[11px] uppercase tracking-[0.12em] text-mist-500">Confusion matrix (held-out set)</p>
              <ConfusionGrid cells={result.confusionMatrix} classes={result.classes} />
            </div>
            <div className="surface-flat p-4">
              <p className="mb-3 text-[11px] uppercase tracking-[0.12em] text-mist-500">Per-class performance</p>
              <table className="w-full text-[11.5px]">
                <thead><tr className="text-left text-[10px] uppercase tracking-wider text-mist-500"><th className="py-1 font-medium">Class</th><th className="py-1 font-medium">Support</th><th className="py-1 font-medium">Prec.</th><th className="py-1 font-medium">Recall</th><th className="py-1 font-medium">F1</th></tr></thead>
                <tbody>
                  {result.perClass.map((entry) => (
                    <tr key={entry.label} className="border-t border-line-soft/60">
                      <td className="max-w-[130px] truncate py-1.5 text-mist-200" title={entry.label}>{entry.label}</td>
                      <td className="num py-1.5 text-mist-400">{entry.support}</td>
                      <td className="num py-1.5 text-mist-300">{(entry.precision * 100).toFixed(0)}%</td>
                      <td className="num py-1.5 text-mist-300">{(entry.recall * 100).toFixed(0)}%</td>
                      <td className="num py-1.5 text-signal">{entry.f1.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="surface-flat p-4">
            <p className="mb-3 text-[11px] uppercase tracking-[0.12em] text-mist-500">Feature importance (leave-one-out accuracy drop)</p>
            <div className="space-y-2">
              {result.featureImportance.slice(0, 8).map((entry) => {
                const max = Math.max(...result.featureImportance.map((f) => f.score), 1e-6);
                return (
                  <div key={entry.feature} className="flex items-center gap-3">
                    <span className="w-40 shrink-0 truncate text-[11.5px] text-mist-200" title={entry.feature}>{entry.feature}</span>
                    <ProgressBar value={(entry.score / max) * 100} tone="lime" className="flex-1" />
                    <span className="num w-16 shrink-0 text-right text-[11px] text-mist-400">{(entry.score * 100).toFixed(1)}%</span>
                  </div>
                );
              })}
            </div>
          </div>
          <ChartFrame title="Class distribution" subtitle="Prior probability estimated from the training split." height={230}>
            <SharePieChart data={result.classes.map((cls) => ({ name: cls, value: Math.round((result.prior[cls] ?? 0) * (result.trainSize + result.testSize)) }))} />
          </ChartFrame>
        </div>
      </Card>
      <Explainer title="Why compare against a baseline?">
        Accuracy alone is misleading on imbalanced data: if 90% of rows belong to one class, a model that always predicts that class scores 90% while learning nothing. The baseline shown here is the accuracy of that trivial majority-class predictor. A useful model must beat it, and balanced accuracy (the mean recall across classes) shows whether it does so for the minority classes too.
      </Explainer>
    </div>
  );
}

function ForecastResultView({ result, title, durationMs }: { result: ForecastResult; title: string; durationMs: number }) {
  const combined = [
    ...result.history.map((point) => ({ label: point.label, actual: point.actual, fitted: point.fitted })),
    ...result.forecast.map((point) => ({ label: point.label, predicted: point.predicted, lower: point.lower, upper: point.upper })),
  ];
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader icon="clock" title={title} subtitle={`Smoothing α = ${result.alpha.toFixed(2)} · computed in ${durationMs} ms over ${result.history.length} historical points.`} action={<Badge tone={result.trendDirection === "increasing" ? "signal" : result.trendDirection === "decreasing" ? "rose" : "amber"}>{result.trendDirection} trend</Badge>} />
        <div className="space-y-4 p-5">
          <MetricRow
            items={[
              { label: "MAPE (in-sample)", value: `${(result.mape * 100).toFixed(2)}%`, hint: "Mean absolute percentage error" },
              { label: "RMSE", value: fmt(result.rmse), hint: "Residual root mean square" },
              { label: "Mann–Kendall Z", value: result.mannKendallZ.toFixed(2), hint: result.significant ? "Significant at α = 0.05" : "Not significant" },
              { label: "Trend strength", value: `${(result.trendStrength * 100).toFixed(0)}%`, hint: `Slope ${fmt(result.trendSlope)} per period` },
            ]}
          />
          <ChartFrame title="History, fit and forecast" subtitle="Shaded band is the ±1.96σ prediction interval, widened with the horizon." height={320}>
            <TrendChart data={combined} showForecast />
          </ChartFrame>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] text-[11.5px]">
              <thead><tr className="border-b border-line-soft text-left text-[10px] uppercase tracking-[0.12em] text-mist-500"><th className="px-3 py-2 font-medium">Step</th><th className="px-3 py-2 font-medium">Forecast</th><th className="px-3 py-2 font-medium">95% interval</th></tr></thead>
              <tbody>
                {result.forecast.map((point) => (
                  <tr key={point.index} className="border-b border-line-soft/60">
                    <td className="num px-3 py-2 text-mist-300">{point.label}</td>
                    <td className="num px-3 py-2 font-semibold text-signal">{fmt(point.predicted)}</td>
                    <td className="num px-3 py-2 text-mist-400">[{fmt(point.lower)}, {fmt(point.upper)}]</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Alert tone="sky" title="Trend significance">
            The Mann–Kendall statistic S = {shortNumber(result.mannKendallS)} with Z = {result.mannKendallZ.toFixed(2)} means the monotonic trend is {result.significant ? "statistically significant at the 5% level — the direction is unlikely to be noise" : "not statistically significant — treat the direction as tentative"}.
          </Alert>
        </div>
      </Card>
    </div>
  );
}

function OutlierResultView({ payload, title, durationMs }: { payload: Record<string, unknown>; title: string; durationMs: number }) {
  const hits = (payload.hits as { rowIndex: number; value: number; score: number; deviation: string }[]) ?? [];
  const count = payload.count as number;
  const pct = payload.pct as number;
  return (
    <Card>
      <CardHeader icon="alert" title={title} subtitle={`${payload.description as string} · computed in ${durationMs} ms.`} action={<Badge tone={count > 0 ? "amber" : "signal"}>{count} flagged</Badge>} />
      <div className="space-y-4 p-5">
        <MetricRow
          items={[
            { label: "Flagged values", value: shortNumber(count), hint: `${(pct * 100).toFixed(2)}% of the column` },
            { label: "Lower fence", value: fmt(payload.lower as number), hint: "Below this is an outlier" },
            { label: "Upper fence", value: fmt(payload.upper as number), hint: "Above this is an outlier" },
            { label: "Detector", value: String(payload.method).toUpperCase(), hint: "Change it in the console to cross-check" },
          ]}
        />
        {hits.length === 0 ? (
          <Alert tone="signal" title="No outliers detected">Every value in this column sits inside the acceptance range of the chosen detector.</Alert>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-[11.5px]">
              <thead><tr className="border-b border-line-soft text-left text-[10px] uppercase tracking-[0.12em] text-mist-500"><th className="px-3 py-2 font-medium">Row</th><th className="px-3 py-2 font-medium">Value</th><th className="px-3 py-2 font-medium">Severity</th><th className="px-3 py-2 font-medium">Why it was flagged</th></tr></thead>
              <tbody>
                {hits.slice(0, 40).map((hit) => (
                  <tr key={`${hit.rowIndex}-${hit.value}`} className="border-b border-line-soft/60">
                    <td className="num px-3 py-2 text-mist-400">#{hit.rowIndex + 1}</td>
                    <td className="num px-3 py-2 font-semibold text-mist-100">{fmt(hit.value)}</td>
                    <td className="px-3 py-2"><ProgressBar value={Math.min(100, hit.score * 20)} tone="rose" className="w-24" /></td>
                    <td className="px-3 py-2 text-mist-400">{hit.deviation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Card>
  );
}
