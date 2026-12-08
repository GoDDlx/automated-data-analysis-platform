"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, formatBytes, shortNumber, timeAgo } from "@/lib/client";
import { MAX_ROWS, MAX_STORED_ROWS, MAX_UPLOAD_BYTES } from "@/lib/upload-limits";
import { AppShell, PageHeading, type SessionUser } from "@/components/shell";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Explainer, Field, Icon, Input, Modal, ProgressBar, Select, Skeleton, Stat, Textarea, cn, severityTone, useToast } from "@/components/ui";

interface DatasetRow {
  id: string;
  name: string;
  fileName: string;
  fileType: string;
  rowCount: number;
  columnCount: number;
  sizeBytes: number;
  status: string;
  version: number;
  parentId: string | null;
  description: string | null;
  createdAt: string;
  analyzedAt: string | null;
}

/* ------------------------------------------------------------------ list */

export function DatasetsView({ user }: { user: SessionUser }) {
  const toast = useToast();
  const router = useRouter();
  const [rows, setRows] = useState<DatasetRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"recent" | "rows" | "name" | "size">("recent");
  const [pendingDelete, setPendingDelete] = useState<DatasetRow | null>(null);
  const [renaming, setRenaming] = useState<DatasetRow | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [descriptionDraft, setDescriptionDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingSample, setLoadingSample] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setError(null);
      const result = await api<{ datasets: DatasetRow[] }>("/api/datasets");
      setRows(result.datasets);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load datasets.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const list = rows.filter((row) => !term || row.name.toLowerCase().includes(term) || row.fileName.toLowerCase().includes(term));
    const sorted = [...list];
    if (sort === "rows") sorted.sort((a, b) => b.rowCount - a.rowCount);
    else if (sort === "name") sorted.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === "size") sorted.sort((a, b) => b.sizeBytes - a.sizeBytes);
    else sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return sorted;
  }, [rows, query, sort]);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    try {
      await api(`/api/datasets/${pendingDelete.id}`, { method: "DELETE" });
      toast.push(`Deleted “${pendingDelete.name}” and all of its analyses.`, "signal");
      setPendingDelete(null);
      await load();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Delete failed.", "rose");
    } finally {
      setBusy(false);
    }
  }

  async function saveRename() {
    if (!renaming) return;
    setBusy(true);
    try {
      await api(`/api/datasets/${renaming.id}`, { method: "PATCH", body: JSON.stringify({ name: nameDraft, description: descriptionDraft }) });
      toast.push("Dataset details updated.", "signal");
      setRenaming(null);
      await load();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Update failed.", "rose");
    } finally {
      setBusy(false);
    }
  }

  async function loadSample(key: string, label: string) {
    setLoadingSample(key);
    try {
      const result = await api<{ dataset: { id: string } }>("/api/samples", { method: "POST", body: JSON.stringify({ key }) });
      toast.push(`${label} generated, ingested and analysed.`, "signal");
      router.push(`/datasets/${result.dataset.id}`);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not generate the sample.", "rose");
    } finally {
      setLoadingSample(null);
    }
  }

  const totals = useMemo(
    () => ({
      rows: rows.reduce((acc, r) => acc + r.rowCount, 0),
      columns: rows.reduce((acc, r) => acc + r.columnCount, 0),
      bytes: rows.reduce((acc, r) => acc + r.sizeBytes, 0),
      analysed: rows.filter((r) => r.status === "analysed").length,
    }),
    [rows],
  );

  return (
    <AppShell user={user} breadcrumb={<Crumb title="Datasets" subtitle={`${rows.length} in your library`} />}>
      <PageHeading
        title="Dataset library"
        description="Every upload and every cleaned derivative is versioned here. Open a dataset to preview rows, audit quality, run algorithms and generate reports."
        actions={
          <>
            <Button variant="outline" size="sm" icon="refresh" onClick={() => void load()}>Refresh</Button>
            <Link href="/datasets/upload"><Button size="sm" icon="upload">Upload new</Button></Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Datasets" value={shortNumber(rows.length)} hint={`${totals.analysed} fully profiled`} icon="layers" tone="signal" />
        <Stat label="Total records" value={shortNumber(totals.rows)} hint="Sum across all versions" icon="table" tone="sky" />
        <Stat label="Total columns" value={shortNumber(totals.columns)} hint="Detected and typed automatically" icon="grid" tone="violet" />
        <Stat label="Storage" value={formatBytes(totals.bytes)} hint="Source file footprint" icon="download" tone="lime" />
      </div>

      {error ? <Alert tone="rose" title="Error" >{error}</Alert> : null}

      <Card className="mt-6">
        <div className="flex flex-col gap-3 border-b border-line-soft p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mist-500" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by dataset or file name…" className="pl-9" aria-label="Search datasets" />
          </div>
          <Select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} aria-label="Sort datasets" className="sm:w-52">
            <option value="recent">Newest first</option>
            <option value="rows">Most records</option>
            <option value="size">Largest file</option>
            <option value="name">Name A–Z</option>
          </Select>
        </div>

        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-16" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="layers"
            title={query ? "No datasets match that search" : "Your library is empty"}
            description={query ? "Try a different term, or clear the search to see everything." : "Upload a CSV/XLSX file, or generate one of the seeded demonstration datasets."}
            action={query ? <Button variant="outline" size="sm" onClick={() => setQuery("")}>Clear search</Button> : <Link href="/datasets/upload"><Button size="sm" icon="upload">Upload your first dataset</Button></Link>}
          />
        ) : (
          <ul className="divide-y divide-line-soft">
            {filtered.map((dataset) => (
              <li key={dataset.id} className="group flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-white/3 sm:flex-row sm:items-center">
                <Link href={`/datasets/${dataset.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-ink-850 text-[10px] font-bold uppercase text-signal">
                    {dataset.fileType === "xlsx" ? "xlsx" : "csv"}
                  </span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[13.5px] font-semibold text-mist-100 group-hover:text-signal">{dataset.name}</span>
                      {dataset.version > 1 ? <Badge tone="violet">v{dataset.version} · cleaned</Badge> : null}
                      <Badge tone={dataset.status === "analysed" ? "signal" : "amber"}>{dataset.status === "analysed" ? "analysed" : "pending"}</Badge>
                    </span>
                    <span className="num mt-1 block truncate text-[11px] text-mist-500">
                      {dataset.fileName} · {shortNumber(dataset.rowCount)} rows · {dataset.columnCount} cols · {formatBytes(dataset.sizeBytes)} · {timeAgo(dataset.createdAt)}
                    </span>
                  </span>
                </Link>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Link href={`/datasets/${dataset.id}`}><Button size="sm" variant="outline" icon="chart">Open</Button></Link>
                  <Button size="sm" variant="ghost" icon="broom" aria-label="Edit details" onClick={() => { setRenaming(dataset); setNameDraft(dataset.name); setDescriptionDraft(dataset.description ?? ""); }}>Details</Button>
                  <Button size="sm" variant="ghost" icon="trash" aria-label={`Delete ${dataset.name}`} className="hover:text-rose" onClick={() => setPendingDelete(dataset)} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="mt-6">
        <CardHeader icon="spark" title="Demonstration datasets" subtitle="Seeded, reproducible and deliberately dirty — they exercise every module without needing your own file." />
        <div className="grid gap-3 p-4 md:grid-cols-3">
          {[
            { key: "retail-sales", label: "Retail Sales Transactions", rows: 900, blurb: "700 days of orders with seasonality, discounts, ratings and delivery times.", fit: "Forecasting · regression · clustering" },
            { key: "student-performance", label: "Student Performance", rows: 600, blurb: "Study habits and background mapped to scores and a pass/fail outcome class.", fit: "Classification · correlation" },
            { key: "housing-market", label: "Urban Housing Listings", rows: 700, blurb: "Property attributes against sale price, including genuine luxury outliers.", fit: "Multiple regression · outliers" },
          ].map((sample) => (
            <div key={sample.key} className="surface-flat flex flex-col p-4">
              <h4 className="heading text-[13px] font-semibold text-mist-50">{sample.label}</h4>
              <p className="mt-1.5 flex-1 text-[11.5px] leading-relaxed text-mist-400">{sample.blurb}</p>
              <p className="num mt-2 text-[10.5px] text-mist-500">{sample.rows} rows · {sample.fit}</p>
              <Button size="sm" variant="outline" className="mt-3 w-full" icon="play" loading={loadingSample === sample.key} onClick={() => void loadSample(sample.key, sample.label)}>
                Load &amp; analyse
              </Button>
            </div>
          ))}
        </div>
      </Card>

      <Modal
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title="Delete dataset"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setPendingDelete(null)}>Cancel</Button>
            <Button variant="danger" size="sm" icon="trash" loading={busy} onClick={() => void confirmDelete()}>Delete permanently</Button>
          </>
        }
      >
        <p className="text-[13px] leading-relaxed text-mist-300">
          <span className="font-semibold text-mist-50">{pendingDelete?.name}</span> and its stored rows, column profiles, generated insights, model runs and saved reports will be removed. This cannot be undone.
        </p>
        {pendingDelete?.version && pendingDelete.version > 1 ? <p className="mt-2 text-[11.5px] text-mist-500">This is a cleaned derivative — the parent dataset stays intact.</p> : null}
      </Modal>

      <Modal
        open={Boolean(renaming)}
        onClose={() => setRenaming(null)}
        title="Dataset details"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setRenaming(null)}>Cancel</Button>
            <Button size="sm" icon="check" loading={busy} onClick={() => void saveRename()}>Save changes</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Display name" required>
            <Input value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} maxLength={120} />
          </Field>
          <Field label="Description" hint="Shown on reports and in the dataset list.">
            <Textarea value={descriptionDraft} onChange={(event) => setDescriptionDraft(event.target.value)} maxLength={600} />
          </Field>
        </div>
      </Modal>
    </AppShell>
  );
}

/* ---------------------------------------------------------------- upload */

interface UploadResult {
  dataset: DatasetRow;
  analysis: {
    quality: { overall: number; breakdown: { label: string; score: number; detail: string }[] };
    timings: Record<string, number>;
    durationMs: number;
    insightCount: number;
    missingCells: number;
    duplicates: number;
  } | null;
  sheetNames: string[];
  truncated: boolean;
  totalDataRows: number;
}

export function UploadView({ user }: { user: SessionUser }) {
  const toast = useToast();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [delimiter, setDelimiter] = useState("auto");
  const [sheetName, setSheetName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);

  function accept(candidate: File | null | undefined) {
    if (!candidate) return;
    const lower = candidate.name.toLowerCase();
    const allowed = [".csv", ".tsv", ".txt", ".xlsx", ".xlsm"];
    if (!allowed.some((ext) => lower.endsWith(ext))) {
      setError(`“${candidate.name}” is not supported. Upload ${allowed.join(", ")}.`);
      return;
    }
    if (candidate.size > MAX_UPLOAD_BYTES) {
      setError(`“${candidate.name}” is ${(candidate.size / 1024 / 1024).toFixed(1)} MB — the limit is ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`);
      return;
    }
    setError(null);
    setFile(candidate);
    setResult(null);
    setName(candidate.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
  }

  async function upload() {
    if (!file) {
      setError("Choose a file first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      if (name.trim()) form.append("name", name.trim());
      if (description.trim()) form.append("description", description.trim());
      if (delimiter !== "auto") form.append("delimiter", delimiter === "tab" ? "\t" : delimiter);
      if (sheetName) form.append("sheetName", sheetName);
      const payload = await api<UploadResult>("/api/datasets", { method: "POST", body: form });
      setResult(payload);
      toast.push(`Ingested ${shortNumber(payload.totalDataRows)} rows in ${(payload.analysis?.durationMs ?? 0).toFixed(0)} ms.`, "signal");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Upload failed.";
      setError(message);
      toast.push(message, "rose");
    } finally {
      setBusy(false);
    }
  }

  async function loadSample(key: string, label: string) {
    setBusy(true);
    try {
      const payload = await api<{ dataset: { id: string } }>("/api/samples", { method: "POST", body: JSON.stringify({ key }) });
      toast.push(`${label} generated and analysed.`, "signal");
      router.push(`/datasets/${payload.dataset.id}`);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not generate the sample.", "rose");
      setBusy(false);
    }
  }

  return (
    <AppShell user={user} breadcrumb={<Crumb title="Upload" subtitle="CSV, TSV or XLSX" />}>
      <PageHeading title="Ingest a dataset" description="Drop a CSV, TSV or Excel file. The parser detects the delimiter, reads quoted fields correctly, infers every column type and runs the full profiling pipeline before you reach the workspace." />

      <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <Card>
          <CardHeader icon="upload" title="Source file" subtitle={`Maximum ${MAX_UPLOAD_BYTES / 1024 / 1024} MB · up to ${MAX_ROWS.toLocaleString()} rows profiled, ${MAX_STORED_ROWS.toLocaleString()} stored for row-level inspection.`} />
          <div className="space-y-4 p-5">
            <div
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => { event.preventDefault(); setDragging(false); accept(event.dataTransfer.files?.[0]); }}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors",
                dragging ? "border-signal bg-signal/8" : "border-line bg-ink-850/40 hover:border-signal/50",
              )}
              onClick={() => inputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") inputRef.current?.click(); }}
              aria-label="Choose or drop a CSV or Excel file"
            >
              <span className="grid h-12 w-12 place-items-center rounded-xl border border-line bg-ink-800 text-signal">
                <Icon name="upload" className="h-5 w-5" />
              </span>
              <div>
                <p className="text-[13.5px] font-semibold text-mist-100">{file ? file.name : "Drag & drop your file here"}</p>
                <p className="num mt-1 text-[11.5px] text-mist-500">{file ? `${formatBytes(file.size)} · ready to analyse` : "or click to browse · .csv .tsv .txt .xlsx"}</p>
              </div>
              {file ? <Button variant="ghost" size="sm" icon="close" onClick={(event) => { event.stopPropagation(); setFile(null); }}>Remove file</Button> : null}
              <input ref={inputRef} type="file" accept=".csv,.tsv,.txt,.xlsx,.xlsm" className="sr-only" onChange={(event) => accept(event.target.files?.[0])} />
            </div>

            {error ? <Alert tone="rose" title="Cannot upload">{error}</Alert> : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Dataset name" hint="Used on charts and reports.">
                <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Q3 Retail Sales" maxLength={120} />
              </Field>
              <Field label="Delimiter" hint="Auto-detection inspects the first 12 lines.">
                <Select value={delimiter} onChange={(event) => setDelimiter(event.target.value)}>
                  <option value="auto">Auto-detect (recommended)</option>
                  <option value=",">Comma ( , )</option>
                  <option value=";">Semicolon ( ; )</option>
                  <option value="tab">Tab</option>
                  <option value="|">Pipe ( | )</option>
                </Select>
              </Field>
            </div>

            <Field label="Description (optional)" hint="Context helps whoever reads the generated report.">
              <Textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Sales transactions exported from the ERP for the 2024 fiscal year…" maxLength={600} />
            </Field>

            {result?.sheetNames && result.sheetNames.length > 1 ? (
              <Field label="Worksheet" hint="The workbook contains several sheets — pick the one to analyse.">
                <Select value={sheetName} onChange={(event) => setSheetName(event.target.value)}>
                  {result.sheetNames.map((sheet) => (
                    <option key={sheet} value={sheet}>{sheet}</option>
                  ))}
                </Select>
              </Field>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button icon="play" loading={busy} disabled={!file} onClick={() => void upload()}>Upload &amp; analyse</Button>
              <Button variant="outline" icon="spark" loading={busy} onClick={() => void loadSample("retail-sales", "Retail sales sample")}>Or load a sample dataset</Button>
            </div>
          </div>
        </Card>

        <div className="space-y-5">
          {result ? (
            <Card className="animate-rise glow-signal">
              <CardHeader icon="check" title="Ingestion complete" subtitle={`${shortNumber(result.totalDataRows)} rows · ${result.analysis ? `${result.analysis.durationMs} ms` : "n/a"}`} />
              <div className="space-y-4 p-5">
                <div className="flex items-center gap-4">
                  <div className="num text-3xl font-bold text-signal">{result.analysis?.quality.overall.toFixed(1) ?? "—"}</div>
                  <div className="flex-1">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-mist-500">Data quality score</p>
                    <ProgressBar value={result.analysis?.quality.overall ?? 0} tone={(result.analysis?.quality.overall ?? 0) >= 80 ? "signal" : "amber"} className="mt-1.5" />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <MiniStat label="Insights" value={result.analysis?.insightCount ?? 0} />
                  <MiniStat label="Missing cells" value={result.analysis?.missingCells ?? 0} tone="amber" />
                  <MiniStat label="Duplicates" value={result.analysis?.duplicates ?? 0} tone="rose" />
                </div>
                {result.analysis ? (
                  <div>
                    <p className="mb-2 text-[11px] uppercase tracking-[0.14em] text-mist-500">Pipeline stage timings</p>
                    <div className="space-y-1.5">
                      {Object.entries(result.analysis.timings).map(([stage, ms]) => (
                        <div key={stage} className="flex items-center gap-2">
                          <span className="num w-32 shrink-0 text-[10.5px] text-mist-400">{stage}</span>
                          <ProgressBar value={ms} max={Math.max(1, ...Object.values(result.analysis?.timings ?? { a: 1 }))} tone="sky" className="flex-1" />
                          <span className="num w-16 shrink-0 text-right text-[10.5px] text-mist-300">{ms.toFixed(1)} ms</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
                {result.truncated ? <Alert tone="amber" title="Dataset size cap reached">{`Up to ${MAX_ROWS.toLocaleString()} rows are profiled and ${MAX_STORED_ROWS.toLocaleString()} are stored for row-level inspection. Rows beyond those limits are not retained.`}</Alert> : null}
                <div className="flex flex-wrap gap-2">
                  <Button icon="arrow" onClick={() => router.push(`/datasets/${result.dataset.id}`)}>Open workspace</Button>
                  <Button variant="ghost" icon="plus" onClick={() => { setResult(null); setFile(null); setName(""); setDescription(""); }}>Upload another</Button>
                </div>
              </div>
            </Card>
          ) : (
            <Card>
              <CardHeader icon="brain" title="What happens on upload" subtitle="The pipeline is fully local — no data leaves this server." />
              <ol className="space-y-3 p-5">
                {[
                  ["Parse", "A hand-written state machine (CSV) or a dependency-free ZIP+XML reader (XLSX) produces a header row and records."],
                  ["Detect types", "Each column is sampled; numeric, boolean, datetime, categorical, text and identifier types are assigned with a confidence score."],
                  ["Profile", "Descriptive statistics, histograms, entropy, quartiles, skewness and kurtosis are computed per column."],
                  ["Audit quality", "Duplicates (FNV-1a hashed), missingness patterns and formatting drift feed a six-dimension quality score."],
                  ["Correlate", "Pearson and Spearman coefficients are computed pairwise across all numeric columns."],
                  ["Explain", "The insight engine applies its rule set and ranks findings by severity × confidence."],
                ].map(([step, body], index) => (
                  <li key={step} className="flex gap-3">
                    <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-md border border-signal/30 bg-signal/10 text-[11px] font-semibold text-signal">{index + 1}</span>
                    <span>
                      <span className="block text-[12.5px] font-semibold text-mist-100">{step}</span>
                      <span className="mt-0.5 block text-[11.5px] leading-relaxed text-mist-400">{body}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </Card>
          )}

          <Explainer title="Why does column typing matter?">
            Every downstream algorithm depends on it: regression and clustering need numeric columns, the classifier needs a categorical target, and the trend detector needs a datetime axis. The detector samples up to 400 cells per column and requires 90% agreement before committing to a type, then reports the agreement percentage so you can override it if needed.
          </Explainer>
        </div>
      </div>
    </AppShell>
  );
}

function MiniStat({ label, value, tone = "signal" }: { label: string; value: number; tone?: "signal" | "amber" | "rose" }) {
  const color = tone === "amber" ? "text-amber" : tone === "rose" ? "text-rose" : "text-signal";
  return (
    <div className="surface-flat px-3 py-2.5">
      <p className="text-[10px] uppercase tracking-[0.12em] text-mist-500">{label}</p>
      <p className={cn("num mt-1 text-lg font-semibold", color)}>{shortNumber(value)}</p>
    </div>
  );
}

export function Crumb({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div>
      <p className="text-[10.5px] uppercase tracking-[0.16em] text-mist-500">{subtitle ?? "InsightForge"}</p>
      <p className="heading truncate text-sm font-semibold text-mist-100">{title}</p>
    </div>
  );
}

export { severityTone };
