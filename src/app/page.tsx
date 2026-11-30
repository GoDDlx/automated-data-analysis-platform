import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/db";
import { datasets, users } from "@/db/schema";
import { count, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

const MODULES = [
  { icon: "user", title: "Authentication & roles", body: "scrypt-hashed credentials, HMAC-signed session cookies, and analyst/admin role separation with an audit trail." },
  { icon: "upload", title: "Dataset management", body: "Upload CSV/TSV/XLSX. A hand-written ZIP+XML reader and an RFC-4180 state-machine parser ingest the data — no spreadsheet library required." },
  { icon: "broom", title: "Data cleaning", body: "Missing-value imputation, duplicate hashing, Tukey/MAD outlier treatment, whitespace and casing normalisation — each producing a versioned child dataset." },
  { icon: "chart", title: "Exploratory analysis", body: "Mean, median, mode, variance, standard deviation, quartiles, skewness, kurtosis, entropy and Freedman–Diaconis histograms." },
  { icon: "brain", title: "Algorithms from scratch", body: "OLS & multiple regression, k-means++ with silhouette/CH/Davies–Bouldin, PCA projection, Naive Bayes, Mann–Kendall and Holt forecasting." },
  { icon: "spark", title: "Automated insight engine", body: "A rule-based expert system converts the statistics into plain-language findings with confidence scores and inline charts." },
  { icon: "doc", title: "Report generation", body: "One click assembles a print-ready report: metadata, quality audit, statistics, charts, model results, findings and performance evaluation." },
  { icon: "gauge", title: "Performance evaluation", body: "Every pipeline stage is timed, so throughput in rows/second and memory footprint are published alongside the results." },
];

const ALGORITHMS = [
  { name: "Ordinary least squares", detail: "β = Σ(x−x̄)(y−ȳ) / Σ(x−x̄)², with R², adjusted R², RMSE, MAE, MAPE and an ANOVA table.", tone: "signal" },
  { name: "Multiple regression", detail: "Normal equations β̂ = (XᵀX)⁻¹Xᵀy solved by Gauss–Jordan elimination with partial pivoting.", tone: "sky" },
  { name: "k-means++ clustering", detail: "Probability-weighted seeding, Lloyd iterations, silhouette + Calinski–Harabasz + Davies–Bouldin validation.", tone: "violet" },
  { name: "Principal component analysis", detail: "Covariance matrix with deflated power iteration to project clusters into 2-D for plotting.", tone: "lime" },
  { name: "Naive Bayes classification", detail: "Gaussian likelihoods for numeric features, Laplace-smoothed multinomials for categorical, stratified 80/20 split.", tone: "amber" },
  { name: "Outlier detection", detail: "Tukey IQR fences, standard z-score (|z|>3) and the robust modified z-score (0.6745·(x−median)/MAD > 3.5).", tone: "rose" },
  { name: "Correlation", detail: "Pearson product-moment plus Spearman rank correlation on average ranks with tie correction.", tone: "signal" },
  { name: "Trend & forecasting", detail: "Mann–Kendall significance test, simple exponential smoothing, Holt's linear trend with α/β grid search.", tone: "sky" },
  { name: "Information gain", detail: "Entropy and Gini impurity reductions used to rank the most predictive variables for a target.", tone: "lime" },
];



export default async function LandingPage() {
  const session = await getCurrentUser();
  if (session) redirect("/dashboard");

  let userCount = 0;
  let datasetCount = 0;
  let rowCount = 0;
  try {
    const [u, d, r] = await Promise.all([
      db.select({ value: count() }).from(users),
      db.select({ value: count() }).from(datasets),
      db.select({ value: sql<number>`coalesce(sum(${datasets.rowCount}),0)::int` }).from(datasets),
    ]);
    userCount = u[0]?.value ?? 0;
    datasetCount = d[0]?.value ?? 0;
    rowCount = r[0]?.value ?? 0;
  } catch {
    // Database not yet provisioned — render marketing copy without live counters.
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-ink-900">
      <div className="pointer-events-none absolute inset-0 grid-backdrop opacity-40" aria-hidden="true" />
      <div className="pointer-events-none absolute -left-52 -top-40 h-[34rem] w-[34rem] rounded-full bg-signal/10 blur-[130px]" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-40 top-40 h-[30rem] w-[30rem] rounded-full bg-sky/10 blur-[140px]" aria-hidden="true" />

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-signal to-sky/80 text-ink-950">
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v4m0 10v4M3 12h4m10 0h4M6.3 6.3l2.8 2.8m5.8 5.8 2.8 2.8m0-11.4-2.8 2.8M9.1 14.9l-2.8 2.8" />
            </svg>
          </span>
          <div>
            <p className="heading text-[15px] font-bold leading-tight text-mist-50">InsightForge</p>
            <p className="text-[10px] uppercase tracking-[0.18em] text-mist-500">data analyst platform</p>
          </div>
        </div>
        <nav className="flex items-center gap-2">
          <Link href="/login" className="rounded-lg px-3.5 py-2 text-[13px] font-medium text-mist-300 transition-colors hover:text-mist-50">
            Sign in
          </Link>
          <Link href="/register" className="rounded-lg bg-signal px-4 py-2 text-[13px] font-semibold text-ink-950 shadow-[0_12px_34px_-16px_rgba(47,224,192,0.9)] transition-transform hover:scale-[1.02]">
            Create account
          </Link>
        </nav>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5 pb-24">
        <section className="grid items-center gap-12 py-12 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
          <div className="animate-rise">
            <span className="inline-flex items-center gap-2 rounded-full border border-signal/30 bg-signal/8 px-3 py-1 text-[11px] font-medium text-signal">
              <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-signal" />
              Final Year Computer Science Project · Full-stack analytics
            </span>
            <h1 className="heading mt-5 text-4xl font-bold leading-[1.08] text-mist-50 sm:text-5xl lg:text-[3.4rem]">
              Upload a spreadsheet.
              <br />
              <span className="bg-gradient-to-r from-signal via-sky to-violet bg-clip-text text-transparent">Get the analysis, not the maths.</span>
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-mist-300">
              InsightForge profiles CSV and Excel data, cleans it, runs statistics, regression, clustering and classification written from first principles, then explains what it found in plain English — with charts and a print-ready report.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/register" className="inline-flex h-12 items-center gap-2 rounded-lg bg-signal px-6 text-sm font-semibold text-ink-950 shadow-[0_18px_44px_-20px_rgba(47,224,192,0.95)] transition-transform hover:scale-[1.02]">
                Start analysing free
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14m0 0-6-6m6 6-6 6" /></svg>
              </Link>
              <Link href="/login" className="inline-flex h-12 items-center gap-2 rounded-lg border border-line bg-ink-850/60 px-5 text-sm font-medium text-mist-100 transition-colors hover:border-signal/50">
                I already have an account
              </Link>
            </div>
            <dl className="mt-9 grid max-w-lg grid-cols-3 gap-4 border-t border-line-soft pt-6">
              {[
                { label: "Modules delivered", value: "9" },
                { label: "Algorithms implemented", value: "9+" },
                { label: "Rows profiled", value: rowCount > 0 ? rowCount.toLocaleString() : "50k / run" },
              ].map((item) => (
                <div key={item.label}>
                  <dt className="text-[10.5px] uppercase tracking-[0.14em] text-mist-500">{item.label}</dt>
                  <dd className="num mt-1 text-xl font-semibold text-mist-50">{item.value}</dd>
                </div>
              ))}
            </dl>
            {userCount > 0 ? (
              <p className="mt-4 text-[11px] text-mist-500">
                Live on this instance: <span className="num text-mist-300">{userCount}</span> analyst{userCount === 1 ? "" : "s"} · <span className="num text-mist-300">{datasetCount}</span> dataset{datasetCount === 1 ? "" : "s"}
              </p>
            ) : null}
          </div>

          <div className="animate-rise relative" style={{ animationDelay: "120ms" }}>
            <div className="surface glow-signal overflow-hidden">
              <div className="flex items-center gap-1.5 border-b border-line-soft px-4 py-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-signal/70" />
                <span className="num ml-2 text-[10.5px] text-mist-500">insightforge · analysis pipeline</span>
              </div>
              <div className="space-y-3 p-4">
                {[
                  { stage: "Ingest", detail: "CSV state machine · XLSX ZIP+XML reader", ms: 42, tone: "signal" },
                  { stage: "Type detection", detail: "numeric / categorical / datetime / boolean", ms: 18, tone: "sky" },
                  { stage: "Descriptive stats", detail: "μ σ quartiles skew kurtosis entropy", ms: 63, tone: "violet" },
                  { stage: "Duplicate & missing audit", detail: "FNV-1a hashing · pattern matrix", ms: 27, tone: "amber" },
                  { stage: "Correlation matrix", detail: "Pearson + Spearman, pairwise complete", ms: 51, tone: "lime" },
                  { stage: "Insight engine", detail: "18 rules → ranked plain-language findings", ms: 34, tone: "rose" },
                ].map((row, index) => (
                  <div key={row.stage} className="animate-rise" style={{ animationDelay: `${240 + index * 90}ms` }}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[12px] font-medium text-mist-100">{row.stage}</span>
                      <span className="num text-[10.5px] text-mist-500">{row.ms} ms</span>
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-mist-500">{row.detail}</p>
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/6">
                      <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.min(100, row.ms * 1.4)}%`, backgroundColor: barColor(row.tone) }} />
                    </div>
                  </div>
                ))}
                <div className="rounded-lg border border-signal/25 bg-signal/8 px-3.5 py-3">
                  <p className="text-[10.5px] uppercase tracking-[0.14em] text-signal">Automated finding</p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-mist-100">
                    “Revenue is increasing over 96 weekly buckets (+38.4%). Mann–Kendall Z = 6.41, significant at α = 0.05; discount_pct and delivery_days correlate at r = −0.62.”
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-10">
          <SectionTitle eyebrow="Modules" title="Everything the brief asks for, implemented end to end" description="Nine modules covering authentication through report generation — each backed by real code, not a wrapper around an external API." />
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {MODULES.map((module, index) => (
              <article key={module.title} className="surface-flat animate-rise p-4 transition-colors hover:border-signal/40" style={{ animationDelay: `${index * 55}ms` }}>
                <span className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-ink-850 text-signal">
                  <ModuleIcon name={module.icon} />
                </span>
                <h3 className="heading mt-3 text-[13.5px] font-semibold text-mist-50">{module.title}</h3>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-mist-400">{module.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16">
          <SectionTitle eyebrow="Algorithms" title="Written in the project, explained in the documentation" description="The analytical core is hand-implemented in TypeScript so every formula is inspectable, unit-testable and defensible in a viva." />
          <div className="mt-7 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {ALGORITHMS.map((algorithm) => (
              <div key={algorithm.name} className="surface-flat p-4">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: barColor(algorithm.tone) }} />
                  <h3 className="heading text-[13px] font-semibold text-mist-50">{algorithm.name}</h3>
                </div>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-mist-400">{algorithm.detail}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-16 grid gap-4 lg:grid-cols-3">
          <div className="surface p-6 lg:col-span-2">
            <h2 className="heading text-lg font-bold text-mist-50">Built for the viva, not just the demo</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-mist-300">
              The in-app <span className="text-signal">Project docs</span> section carries the full academic deliverable set: problem analysis, requirement analysis (functional + non-functional), system architecture, database schema with ERD, UML use-case / sequence / class / activity diagrams, algorithm design pseudocode, implementation notes, the test plan with results, and the performance evaluation.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {["Problem analysis", "Requirement analysis", "System architecture", "Database design", "UML diagrams", "Algorithm design", "Implementation", "Testing", "Performance evaluation", "Result analysis"].map((item) => (
                <span key={item} className="rounded-full border border-line bg-ink-850 px-3 py-1 text-[11px] text-mist-300">{item}</span>
              ))}
            </div>
          </div>
          <div className="surface p-6">
            <h3 className="heading text-sm font-semibold text-mist-50">Technology stack</h3>
            <ul className="mt-3 space-y-2.5 text-[12px] text-mist-300">
              {[
                ["Frontend", "Next.js 16 (App Router) · React 19 · Tailwind v4"],
                ["Backend", "Next.js route handlers · TypeScript strict"],
                ["Database", "PostgreSQL · Drizzle ORM"],
                ["Visualisation", "Recharts + hand-drawn SVG (heatmap, box plot, gauge)"],
                ["Analytics", "Custom engine — statistics, ML, forecasting"],
              ].map(([label, value]) => (
                <li key={label} className="border-b border-line-soft pb-2 last:border-0">
                  <span className="block text-[10px] uppercase tracking-[0.14em] text-mist-500">{label}</span>
                  <span className="mt-0.5 block leading-relaxed">{value}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mt-16 overflow-hidden rounded-2xl border border-signal/25 bg-gradient-to-br from-signal/10 via-ink-850 to-sky/10 p-8 text-center sm:p-12">
          <h2 className="heading text-2xl font-bold text-mist-50 sm:text-3xl">Load a sample dataset in one click</h2>
          <p className="mx-auto mt-3 max-w-2xl text-[13.5px] leading-relaxed text-mist-300">
            No file to hand? Three seeded demo datasets (retail sales, student performance, housing listings) ship with the platform — each deliberately dirty so the cleaning and insight modules have real work to do.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/register" className="inline-flex h-11 items-center rounded-lg bg-signal px-6 text-sm font-semibold text-ink-950 transition-transform hover:scale-[1.02]">Create free account</Link>
            <Link href="/login" className="inline-flex h-11 items-center rounded-lg border border-line bg-ink-900/60 px-6 text-sm font-medium text-mist-100 transition-colors hover:border-signal/50">Sign in</Link>
          </div>
        </section>
      </main>
    </div>
  );
}

function barColor(tone: string): string {
  const map: Record<string, string> = { signal: "#2fe0c0", sky: "#6ea8fe", violet: "#b39ddb", lime: "#a3e635", amber: "#f5a524", rose: "#ff6b7a" };
  return map[tone] ?? "#2fe0c0";
}

function SectionTitle({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div className="max-w-3xl">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-signal">{eyebrow}</p>
      <h2 className="heading mt-2 text-2xl font-bold leading-tight text-mist-50 sm:text-[28px]">{title}</h2>
      <p className="mt-2.5 text-[13px] leading-relaxed text-mist-400">{description}</p>
    </div>
  );
}

const ICON_PATHS: Record<string, string> = {
  user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6",
  upload: "M12 16V4m0 0L7 9m5-5 5 5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2",
  broom: "M14 4 8 10m0 0 3 3m-3-3-5 5c-1 2 1 5 3 5l5-5m0 0 4-4m-4 4h4",
  chart: "M4 20V10m5 10V4m5 16v-7m5 7V8",
  brain: "M9 4a3 3 0 0 0-3 3 3 3 0 0 0-1 5.8A3 3 0 0 0 8 18a3 3 0 0 0 4 1V5a2 2 0 0 0-3-1Zm6 0a3 3 0 0 1 3 3 3 3 0 0 1 1 5.8A3 3 0 0 1 16 18a3 3 0 0 1-4 1",
  spark: "M12 3v4m0 10v4M3 12h4m10 0h4M6.3 6.3l2.8 2.8m5.8 5.8 2.8 2.8m0-11.4-2.8 2.8M9.1 14.9l-2.8 2.8",
  doc: "M6 3h8l4 4v14H6V3Zm8 0v4h4M9 12h6M9 16h6",
  gauge: "M4 18a8 8 0 1 1 16 0m-8-4 4-4m-4 4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z",
};

function ModuleIcon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICON_PATHS[name] ?? ICON_PATHS.spark} />
    </svg>
  );
}


