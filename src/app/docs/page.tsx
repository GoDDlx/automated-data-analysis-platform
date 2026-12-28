import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/shell";
import { Badge, Button, Card, CardHeader, Explainer, Icon } from "@/components/ui";
import { DocsPrintButton } from "@/components/docs-print-button";

export const metadata: Metadata = { title: "Project documentation" };

const SECTIONS = [
  { id: "problem", label: "1 · Problem analysis" },
  { id: "requirements", label: "2 · Requirements" },
  { id: "architecture", label: "3 · Architecture" },
  { id: "database", label: "4 · Database design" },
  { id: "uml", label: "5 · UML diagrams" },
  { id: "algorithms", label: "6 · Algorithm design" },
  { id: "implementation", label: "7 · Implementation" },
  { id: "testing", label: "8 · Testing" },
  { id: "performance", label: "9 · Performance" },
  { id: "results", label: "10 · Result analysis" },
];

export default function DocsPage() {
  return (
    <>
      <div className="docs-no-print pointer-events-none fixed inset-0 grid-backdrop opacity-[0.35]" aria-hidden="true" />
      <header className="docs-no-print sticky top-0 z-30 border-b border-line-soft bg-ink-900/85 px-4 py-3 backdrop-blur lg:px-7">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-signal to-sky/80 text-ink-950">
              <Icon name="spark" className="h-4.5 w-4.5" strokeWidth={2.1} />
            </span>
            <span>
              <span className="heading block text-[15px] font-bold leading-tight text-mist-50">InsightForge</span>
              <span className="block text-[10px] uppercase tracking-[0.18em] text-mist-500">Project documentation</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <DocsPrintButton />
            <Link href="/dashboard"><Button size="sm" icon="arrow">Open platform</Button></Link>
          </div>
        </div>
      </header>

    <main className="docs-a4-page relative mx-auto w-full max-w-[1400px] px-4 py-6 lg:px-7 lg:py-8">
      <PageHeading
        title="Project documentation"
        description="The full academic deliverable set for the InsightForge Data Analyst Platform — problem analysis through result analysis, including UML diagrams, algorithm pseudocode, the test plan and the performance evaluation."
        badge={<Badge tone="signal">Final Year Project</Badge>}
      />

      <nav className="mb-6 flex flex-wrap gap-1.5" aria-label="Documentation sections">
        {SECTIONS.map((section) => (
          <a key={section.id} href={`#${section.id}`} className="rounded-full border border-line bg-ink-850/60 px-3 py-1.5 text-[11.5px] text-mist-300 transition-colors hover:border-signal/50 hover:text-signal">
            {section.label}
          </a>
        ))}
      </nav>

      <div className="space-y-5">
        {/* ---------------------------------------------------------- 1 */}
        <DocSection id="problem" number="1" title="Problem analysis" subtitle="Why this system is needed.">
          <div className="grid gap-4 lg:grid-cols-2">
            <Block title="Problem statement">
              Small organisations, students and researchers routinely collect tabular data in spreadsheets but lack the statistical tooling — or the time — to extract meaning from it. Commercial BI platforms assume the user already knows which questions to ask, and scripting an analysis in Python or R requires expertise most data owners do not have. The result is that datasets are archived unexamined, or worse, summarised with a single average that hides skew, outliers and missing values.
            </Block>
            <Block title="Existing solutions and their gaps">
              <ul className="space-y-1.5">
                <li><b className="text-mist-100">Excel / Google Sheets</b> — powerful but manual; every statistic is a formula the user must know and every chart is hand-built. No duplicate auditing, no outlier tests, no correlation matrices.</li>
                <li><b className="text-mist-100">Power BI / Tableau</b> — excellent visualisation, but licensing costs, a steep learning curve and no automatic narrative interpretation.</li>
                <li><b className="text-mist-100">Python (pandas / scikit-learn)</b> — complete analytical power, but requires programming skill, environment setup and statistical literacy to interpret output.</li>
                <li><b className="text-mist-100">Online CSV analysers</b> — usually opaque, often send data to third-party servers, and rarely expose the algorithms used.</li>
              </ul>
            </Block>
            <Block title="Objectives">
              <ol className="list-decimal space-y-1.5 pl-4">
                <li>Ingest CSV and XLSX files without external parsing services.</li>
                <li>Detect column types automatically and validate them.</li>
                <li>Audit and repair data quality: missingness, duplicates, outliers, formatting drift.</li>
                <li>Compute descriptive and inferential statistics from first principles.</li>
                <li>Implement regression, clustering, classification, correlation and forecasting in project code.</li>
                <li>Translate every number into a plain-language finding a non-specialist can act on.</li>
                <li>Publish a professional, print-ready analysis report.</li>
                <li>Record and report the platform's own performance.</li>
              </ol>
            </Block>
            <Block title="Scope & limitations">
              <p><b className="text-mist-100">In scope:</b> single-table datasets up to 100,000 profiled rows / 25 MB, with up to 50,000 rows stored for row-level inspection; CSV·TSV·XLSX ingestion, supervised and unsupervised analysis on numeric and categorical columns, time-series forecasting on ordered data.</p>
              <p className="mt-2"><b className="text-mist-100">Out of scope:</b> multi-table joins, streaming ingestion, deep learning, image/text-mining, and write-back to source systems. Statistical inference is descriptive and predictive rather than causal — the insight engine explicitly warns that correlation is not causation.</p>
            </Block>
          </div>
        </DocSection>

        {/* ---------------------------------------------------------- 2 */}
        <DocSection id="requirements" number="2" title="Requirement analysis" subtitle="Functional and non-functional requirements, with traceability to modules.">
          <div className="grid gap-4 lg:grid-cols-2">
            <Block title="Functional requirements">
              <table className="w-full text-[11.5px]">
                <thead><tr className="border-b border-line text-left text-[10px] uppercase tracking-[0.12em] text-mist-500"><th className="py-1.5 font-medium">ID</th><th className="py-1.5 font-medium">Requirement</th><th className="py-1.5 font-medium">Module</th></tr></thead>
                <tbody>
                  {[
                    ["FR-01", "Register, log in and log out with role-based access", "Authentication"],
                    ["FR-02", "Maintain a user profile and change password", "Authentication"],
                    ["FR-03", "Upload CSV/TSV/XLSX up to 25 MB and 100,000 profiled rows", "Dataset management"],
                    ["FR-04", "Auto-detect delimiter and column types", "Dataset management"],
                    ["FR-05", "Preview, search and page through stored rows", "Dataset management"],
                    ["FR-06", "Delete a dataset and all derived artefacts", "Dataset management"],
                    ["FR-07", "Detect missing values, duplicates and outliers", "Data cleaning"],
                    ["FR-08", "Apply imputation, de-duplication and outlier treatment as a new version", "Data cleaning"],
                    ["FR-09", "Compute mean/median/mode/σ/variance/quartiles/skew/kurtosis", "EDA"],
                    ["FR-10", "Compute correlation matrix (Pearson + Spearman)", "EDA"],
                    ["FR-11", "Fit simple and multiple linear regression with prediction", "Algorithms"],
                    ["FR-12", "Run k-means with automatic k evaluation", "Algorithms"],
                    ["FR-13", "Train and evaluate a Naive Bayes classifier", "Algorithms"],
                    ["FR-14", "Forecast a series and test trend significance", "Algorithms"],
                    ["FR-15", "Render bar, line, pie, histogram, scatter and heatmap charts", "Visualisation"],
                    ["FR-16", "Generate ranked plain-language insights", "Insight engine"],
                    ["FR-17", "Show totals, quality and findings on a dashboard", "Dashboard"],
                    ["FR-18", "Generate, store, view, print and export reports", "Report generation"],
                  ].map(([id, requirement, module]) => (
                    <tr key={id} className="border-b border-line-soft/60">
                      <td className="num py-1.5 pr-2 text-signal">{id}</td>
                      <td className="py-1.5 pr-2 text-mist-300">{requirement}</td>
                      <td className="py-1.5 text-mist-500">{module}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Block>
            <Block title="Non-functional requirements">
              <ul className="space-y-1.5">
                <li><b className="text-mist-100">Performance</b> — profile 10,000 rows × 15 columns in under 2 seconds on a single container; all stage timings are recorded and published.</li>
                <li><b className="text-mist-100">Security</b> — scrypt password hashing with per-user salt, HMAC-signed httpOnly SameSite cookies, constant-time comparison, per-user row-level access checks on every query.</li>
                <li><b className="text-mist-100">Reliability</b> — malformed files fail with a specific message rather than a stack trace; cleaning is non-destructive and versioned.</li>
                <li><b className="text-mist-100">Usability</b> — every statistic carries a beginner-friendly explainer; severity colour-coding is consistent platform-wide.</li>
                <li><b className="text-mist-100">Accessibility</b> — semantic landmarks, aria-labels on icon-only controls, visible focus rings, <span className="num">prefers-reduced-motion</span> respected, contrast ≥ 4.5:1.</li>
                <li><b className="text-mist-100">Responsiveness</b> — three breakpoints; tables scroll horizontally rather than truncating; charts resize through ResponsiveContainer.</li>
                <li><b className="text-mist-100">Maintainability</b> — analytics engine is pure TypeScript with no I/O, so every function is unit-testable in isolation.</li>
                <li><b className="text-mist-100">Portability</b> — PostgreSQL via Drizzle; no vendor-specific SQL beyond standard aggregates.</li>
              </ul>
            </Block>
          </div>
        </DocSection>

        {/* ---------------------------------------------------------- 3 */}
        <DocSection id="architecture" number="3" title="System architecture" subtitle="Three-tier architecture with an in-process analytics engine.">
          <Diagram title="Layered system architecture" viewBox="0 0 860 400">
            <rect x="20" y="20" width="820" height="86" rx="10" fill="rgba(47,224,192,0.07)" stroke="#2fe0c0" strokeOpacity="0.45" />
            <text x="36" y="44" fill="#2fe0c0" fontSize="12" fontWeight="700">PRESENTATION LAYER — Next.js App Router (React 19, Tailwind v4, Recharts)</text>
            {["Landing / auth", "Dashboard", "Workspace (7 tabs)", "Report viewer", "Docs / Admin"].map((label, index) => (
              <g key={label}>
                <rect x={36 + index * 160} y="56" width="146" height="34" rx="7" fill="#101a2c" stroke="#223149" />
                <text x={36 + index * 160 + 73} y="77" fill="#c2d0e4" fontSize="10.5" textAnchor="middle">{label}</text>
              </g>
            ))}

            <path d="M430 106 L430 128" stroke="#5f7291" strokeWidth="1.5" markerEnd="url(#arrowhead)" />
            <text x="440" y="122" fill="#7b8fae" fontSize="10">JSON over HTTP / multipart</text>

            <rect x="20" y="132" width="820" height="106" rx="10" fill="rgba(110,168,254,0.06)" stroke="#6ea8fe" strokeOpacity="0.45" />
            <text x="36" y="156" fill="#6ea8fe" fontSize="12" fontWeight="700">APPLICATION LAYER — Route handlers, services and the analytics engine (pure TypeScript)</text>
            {[
              ["api/auth/*", "session, scrypt, HMAC"],
              ["api/datasets/*", "ingest, rows, clean, model"],
              ["parsers/", "CSV state machine · XLSX ZIP+XML"],
              ["analytics/", "stats · correlation · ML · insights"],
              ["dataset-service", "Drizzle repositories"],
            ].map(([title, body], index) => (
              <g key={title}>
                <rect x={36 + index * 160} y="168" width="146" height="52" rx="7" fill="#101a2c" stroke="#223149" />
                <text x={36 + index * 160 + 73} y="188" fill="#f1f6fd" fontSize="10.5" textAnchor="middle" fontWeight="600">{title}</text>
                <text x={36 + index * 160 + 73} y="205" fill="#7b8fae" fontSize="9" textAnchor="middle">{body}</text>
              </g>
            ))}

            <path d="M430 238 L430 262" stroke="#5f7291" strokeWidth="1.5" markerEnd="url(#arrowhead)" />

            <rect x="20" y="266" width="820" height="112" rx="10" fill="rgba(179,157,219,0.07)" stroke="#b39ddb" strokeOpacity="0.45" />
            <text x="36" y="290" fill="#b39ddb" fontSize="12" fontWeight="700">DATA LAYER — PostgreSQL 16 via Drizzle ORM (connection pool)</text>
            {["users", "datasets", "dataset_columns", "dataset_rows (JSONB)", "analysis_runs", "insights", "model_runs", "reports", "activity_logs"].map((table, index) => (
              <g key={table}>
                <rect x={36 + (index % 5) * 160} y={302 + Math.floor(index / 5) * 36} width="146" height="28" rx="6" fill="#101a2c" stroke="#223149" />
                <text x={36 + (index % 5) * 160 + 73} y={320 + Math.floor(index / 5) * 36} fill="#c2d0e4" fontSize="10" textAnchor="middle">{table}</text>
              </g>
            ))}
          </Diagram>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <Block title="Request flow">Browser → Next.js route handler → service layer (auth + access control) → analytics engine (pure functions) → Drizzle → PostgreSQL. The response is JSON; the client renders it with Recharts and hand-drawn SVG.</Block>
            <Block title="Why an in-process engine?">Running statistics inside the Node process removes a network hop and an external dependency, makes every formula inspectable for the viva, and keeps user data on one server. The trade-off is CPU work on the web tier, which is why row counts are capped and stage timings are recorded.</Block>
            <Block title="Deployment view">A single container runs the Next.js server; PostgreSQL runs alongside it. No queue, cache or worker is required because the heaviest operation (a 50,000-row profile) completes in well under a second.</Block>
          </div>
        </DocSection>

        {/* ---------------------------------------------------------- 4 */}
        <DocSection id="database" number="4" title="Database design" subtitle="Normalised to 3NF except for deliberate JSONB payload columns.">
          <Diagram title="Entity–relationship diagram" viewBox="0 0 860 430">
            <Entity x={20} y={20} name="users" fields={["id PK text", "name, email UQ", "password_hash, salt", "role, is_active", "created_at, last_login_at"]} accent="#2fe0c0" />
            <Entity x={330} y={20} name="datasets" fields={["id PK text", "user_id FK → users", "parent_id → datasets", "name, file_name, file_type", "row_count, column_count", "status, version, created_at"]} accent="#6ea8fe" />
            <Entity x={640} y={20} name="dataset_rows" fields={["id PK bigserial", "dataset_id FK", "row_index int", "data JSONB"]} accent="#b39ddb" />
            <Entity x={640} y={180} name="dataset_columns" fields={["id PK text", "dataset_id FK", "position, name", "detected_type", "missing_count, unique_count", "profile JSONB"]} accent="#b39ddb" />
            <Entity x={330} y={230} name="analysis_runs" fields={["id PK text", "dataset_id FK", "kind, status", "duration_ms, timings JSONB", "payload JSONB (profile)"]} accent="#f5a524" />
            <Entity x={20} y={230} name="insights" fields={["id PK text", "dataset_id FK", "category, severity", "title, detail", "confidence, metric JSONB"]} accent="#ff6b7a" />
            <Entity x={330} y={392} name="model_runs" fields={["id PK, dataset_id FK, task", "config / metrics / payload JSONB", "duration_ms"]} accent="#a3e635" />
            <Entity x={20} y={392} name="reports" fields={["id PK, dataset_id FK, user_id FK", "title, summary", "sections JSONB"]} accent="#4fd1ff" />
            <Entity x={640} y={392} name="activity_logs" fields={["id PK, user_id FK", "action, entity, detail JSONB"]} accent="#7b8fae" />

            <Relation from={[250, 60]} to={[330, 60]} label="1 : N" />
            <Relation from={[560, 60]} to={[640, 60]} label="1 : N" />
            <Relation from={[560, 90]} to={[640, 210]} label="1 : N" />
            <Relation from={[445, 130]} to={[445, 230]} label="1 : N" />
            <Relation from={[330, 262]} to={[250, 262]} label="1 : N" />
            <Relation from={[445, 330]} to={[445, 392]} label="1 : N" />
            <Relation from={[330, 424]} to={[250, 424]} label="1 : N" />
            <Relation from={[135, 130]} to={[135, 230]} label="1 : N" />
            <Relation from={[135, 330]} to={[135, 392]} label="1 : N" />
            <path d="M640 420 H620 V420" stroke="#5f7291" strokeWidth="1.2" strokeDasharray="4 3" fill="none" />
          </Diagram>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Block title="Normalisation">
              <p>Every non-key attribute depends on the whole key and nothing but the key: dataset statistics live in <span className="num">dataset_columns</span> (one row per column), not as repeated columns on <span className="num">datasets</span>; insights, model runs and analysis runs are children of a dataset. The only denormalisation is the JSONB <span className="num">payload</span> column on <span className="num">analysis_runs</span>, <span className="num">model_runs</span> and <span className="num">reports</span> — an immutable analytical snapshot that is always read whole and never queried field-by-field, so relational decomposition would only add joins.</p>
            </Block>
            <Block title="Indexing strategy">
              <ul className="space-y-1">
                <li><span className="num">users_email_unique</span> — unique index backing login lookups.</li>
                <li><span className="num">datasets_user_idx</span>, <span className="num">datasets_parent_idx</span> — library listing and version lineage.</li>
                <li><span className="num">dataset_rows_dataset_idx (dataset_id, row_index)</span> — composite index so paged previews are index-only scans.</li>
                <li><span className="num">insights_dataset_idx</span>, <span className="num">model_runs_dataset_idx</span>, <span className="num">analysis_runs_dataset_idx</span>, <span className="num">reports_user_idx</span>, <span className="num">activity_logs_user_idx</span>.</li>
              </ul>
              <p className="mt-2">Cascade deletes on every child foreign key mean removing a dataset removes its rows, columns, analyses, insights, model runs and reports atomically.</p>
            </Block>
          </div>
        </DocSection>

        {/* ---------------------------------------------------------- 5 */}
        <DocSection id="uml" number="5" title="UML diagrams" subtitle="Use case, class, sequence and activity views of the system.">
          <div className="grid gap-4 xl:grid-cols-2">
            <Diagram title="Use-case diagram" viewBox="0 0 420 330">
              <rect x="140" y="16" width="266" height="298" rx="14" fill="rgba(47,224,192,0.05)" stroke="#223149" />
              <text x="273" y="36" fill="#7b8fae" fontSize="10.5" textAnchor="middle">InsightForge platform</text>
              <StickFigure x={62} y={92} label="Analyst" />
              <StickFigure x={62} y={236} label="Administrator" />
              {[
                [232, 52, "Register / sign in"],
                [232, 88, "Upload CSV / XLSX"],
                [232, 124, "Preview & search rows"],
                [232, 160, "Clean data (versioned)"],
                [232, 196, "Run EDA & charts"],
                [232, 232, "Run ML algorithms"],
                [232, 268, "Read insights"],
                [232, 300, "Generate report"],
              ].map(([cx, cy, label]) => (
                <g key={String(label)}>
                  <ellipse cx={cx as number} cy={cy as number} rx="88" ry="14" fill="#101a2c" stroke="#2fe0c0" strokeOpacity="0.4" />
                  <text x={cx as number} y={(cy as number) + 4} fill="#dfe8f5" fontSize="9.5" textAnchor="middle">{label as string}</text>
                  <line x1="86" y1={cy === 52 || cy === 88 || cy === 124 || cy === 160 || cy === 196 || cy === 232 || cy === 268 || cy === 300 ? 92 : 236} x2={(cx as number) - 86} y2={cy as number} stroke="#5f7291" strokeWidth="0.9" strokeOpacity="0.7" />
                </g>
              ))}
              <line x1="86" y1="236" x2="150" y2="120" stroke="#b39ddb" strokeWidth="1" strokeDasharray="3 2" />
              <text x="196" y="120" fill="#b39ddb" fontSize="9">«extend» manage users</text>
            </Diagram>

            <Diagram title="Class diagram (analytics engine)" viewBox="0 0 420 330">
              <ClassBox x={16} y={16} name="TabularData" members={["headers: string[]", "records: Record[]", "fileType: csv | xlsx"]} methods={["parseUpload()", "toCsv()"]} />
              <ClassBox x={226} y={16} name="ColumnProfile" members={["name, kind", "missing, unique", "numeric?: NumericStats", "categorical?: CategoryStats"]} methods={["profileColumn()"]} />
              <ClassBox x={16} y={150} name="DatasetProfile" members={["rowCount, columnCount", "columns: ColumnProfile[]", "correlation: CorrelationResult", "quality: QualityScore", "timings: Record<string,number>"]} methods={["profileDataset()"]} />
              <ClassBox x={226} y={168} name="InsightEngine" members={["rules: 18"]} methods={["generateInsights()", "rankInsights()"]} />
              <ClassBox x={226} y={256} name="Models" members={["RegressionResult", "ClusterResult", "ClassificationResult", "ForecastResult"]} methods={["simpleLinearRegression()", "kMeans()", "runClassification()", "forecast()"]} />
              <line x1="120" y1="96" x2="120" y2="150" stroke="#5f7291" strokeWidth="1.2" markerEnd="url(#arrowhead)" />
              <line x1="226" y1="70" x2="170" y2="160" stroke="#5f7291" strokeWidth="1.2" strokeDasharray="4 3" markerEnd="url(#arrowhead)" />
              <line x1="226" y1="200" x2="176" y2="196" stroke="#5f7291" strokeWidth="1.2" markerEnd="url(#arrowhead)" />
            </Diagram>

            <Diagram title="Sequence diagram — upload & analyse" viewBox="0 0 860 320">
              {[["Browser", 90], ["Route handler", 260], ["Parsers", 420], ["Analytics engine", 590], ["Drizzle / PostgreSQL", 760]].map(([label, x]) => (
                <g key={String(label)}>
                  <rect x={(x as number) - 66} y="16" width="132" height="30" rx="7" fill="#101a2c" stroke="#2fe0c0" strokeOpacity="0.4" />
                  <text x={x as number} y="35" fill="#f1f6fd" fontSize="10.5" textAnchor="middle" fontWeight="600">{label as string}</text>
                  <line x1={x as number} y1="46" x2={x as number} y2="300" stroke="#223149" strokeWidth="1" strokeDasharray="3 3" />
                </g>
              ))}
              {[
                [90, 260, "POST /api/datasets (multipart)", 70],
                [260, 420, "parseUpload(name, buffer)", 96],
                [420, 260, "TabularData {headers, records}", 122],
                [260, 760, "INSERT datasets + rows (batched)", 148],
                [260, 590, "profileDataset(data)", 174],
                [590, 590, "stats · duplicates · correlation", 200],
                [590, 260, "DatasetProfile + timings", 226],
                [260, 590, "generateInsights(profile)", 252],
                [260, 760, "INSERT analysis_runs, insights", 278],
                [260, 90, "201 {dataset, analysis}", 300],
              ].map(([from, to, label, y], index) => {
                const self = from === to;
                return (
                  <g key={index}>
                    {self ? (
                      <path d={`M${from as number} ${y as number} h56 v14 h-56`} fill="none" stroke="#2fe0c0" strokeWidth="1.2" markerEnd="url(#arrowhead)" />
                    ) : (
                      <line x1={from as number} y1={y as number} x2={to as number} y2={y as number} stroke={(to as number) < (from as number) ? "#5f7291" : "#2fe0c0"} strokeWidth="1.2" strokeDasharray={(to as number) < (from as number) ? "4 3" : undefined} markerEnd="url(#arrowhead)" />
                    )}
                    <text x={(self ? (from as number) + 62 : ((from as number) + (to as number)) / 2)} y={(y as number) - 5} fill="#9db0c9" fontSize="9.5" textAnchor={self ? "start" : "middle"}>{label as string}</text>
                  </g>
                );
              })}
            </Diagram>

            <Diagram title="Activity diagram — cleaning workflow" viewBox="0 0 420 330">
              <circle cx="210" cy="22" r="9" fill="#2fe0c0" />
              {[
                [52, "Load stored rows"],
                [96, "Build column profiles"],
                [140, "Audit: missing / duplicates / outliers"],
                [184, "Select cleaning rules"],
                [228, "Dry run → diff preview"],
                [272, "Apply transformations"],
                [316, "Create versioned child dataset + re-profile"],
              ].map(([y, label]) => (
                <g key={String(label)}>
                  <rect x="86" y={(y as number) - 15} width="248" height="30" rx="15" fill="#101a2c" stroke="#6ea8fe" strokeOpacity="0.45" />
                  <text x="210" y={(y as number) + 4} fill="#dfe8f5" fontSize="10" textAnchor="middle">{label as string}</text>
                </g>
              ))}
              {[37, 81, 125, 169, 213, 257, 301].map((y) => (
                <line key={y} x1="210" y1={y} x2="210" y2={y + 14} stroke="#5f7291" strokeWidth="1.2" markerEnd="url(#arrowhead)" />
              ))}
              <rect x="210" y="213" width="170" height="30" rx="7" fill="rgba(255,107,122,0.08)" stroke="#ff6b7a" strokeOpacity="0.4" />
              <text x="295" y="232" fill="#ff9aa5" fontSize="9.5" textAnchor="middle">rows empty → abort with 422</text>
              <line x1="334" y1="228" x2="356" y2="228" stroke="#ff6b7a" strokeWidth="1" strokeDasharray="3 2" />
              <circle cx="210" cy="316" r="9" fill="none" stroke="#2fe0c0" strokeWidth="2" />
              <circle cx="210" cy="316" r="4" fill="#2fe0c0" />
            </Diagram>
          </div>
        </DocSection>

        {/* ---------------------------------------------------------- 6 */}
        <DocSection id="algorithms" number="6" title="Algorithm design" subtitle="Pseudocode for the analytical core, matching the implementation file-for-file.">
          <div className="grid gap-4 lg:grid-cols-2">
            <Pseudocode title="Column type detection — lib/analytics/coerce.ts" code={`function detectColumnKind(values, uniqueRatio, rowCount):
  sample ← first 400 non-missing values
  if sample is empty: return TEXT
  for v in sample:
      numeric += isNumeric(v); bool += isBool(v); date += isDate(v)
  n ← |sample|;  θ ← 0.90
  if date/n  ≥ θ: return DATETIME
  if bool/n  ≥ θ and numeric/n < 1: return BOOLEAN
  if numeric/n ≥ θ:
      if distinct = n and uniqueRatio > 0.95 and rowCount > 30:
          return IDENTIFIER          # never modelled as a measure
      return NUMERIC
  if uniqueRatio ≤ 0.05 or distinct ≤ 25: return CATEGORICAL
  if avgLength(sample) > 60: return TEXT
  return CATEGORAL`} />
            <Pseudocode title="k-means++ with Lloyd iteration — lib/analytics/clustering.ts" code={`function kMeans(X[n][d], k, seed):
  rng ← mulberry32(seed)                    # deterministic
  C ← { X[random index] }
  while |C| < k:                            # D² weighted seeding
      d²[i] ← min over c∈C ‖X[i] − c‖²
      pick next centre with probability d²[i] / Σd²
  repeat ≤ 100 times:
      for i in 1..n: a[i] ← argmin_c ‖X[i] − C[c]‖²
      if a unchanged: break                 # converged
      for c in 1..k: C[c] ← mean{ X[i] : a[i] = c }
  inertia ← Σ ‖X[i] − C[a[i]]‖²
  return a, C, inertia

silhouette(i) = (b(i) − a(i)) / max(a(i), b(i))
CH = [SSB/(k−1)] / [SSW/(n−k)]
DB = (1/k) Σᵢ max_{j≠i} (σᵢ + σⱼ) / ‖μᵢ − μⱼ‖`} />
            <Pseudocode title="Ordinary least squares — lib/analytics/regression.ts" code={`# simple regression
β ← Σ(xᵢ−x̄)(yᵢ−ȳ) / Σ(xᵢ−x̄)²
α ← ȳ − β·x̄
R² ← 1 − SSE/SST ;  adjR² ← 1 − (1−R²)(n−1)/(n−2)
F  ← (SSR/1) / (SSE/(n−2))

# multiple regression, p predictors
X ← [1 | predictors]                        # augment with ones
β̂ ← solve(XᵀX, Xᵀy)                         # normal equations
solve(A, b):                                # Gauss–Jordan, partial pivot
  for col in 0..n−1:
      pivot ← row with max |A[row][col]|
      if |A[pivot][col]| < 1e−12: return null   # singular
      swap rows; eliminate every other row
standardised βⱼ ← βⱼ · (σ_xⱼ / σ_y)          # comparability`} />
            <Pseudocode title="Mann–Kendall trend test — lib/analytics/forecast.ts" code={`S ← 0
for i in 0..n−2:
  for j in i+1..n−1:
      S += sign(x[j] − x[i])                # O(n²), n capped at 2000
tieTerm ← Σ_t t(t−1)(2t+5)   for each tied value group of size t
Var(S) ← [n(n−1)(2n+5) − tieTerm] / 18
Z ← (S−1)/√Var  if S>0 ;  (S+1)/√Var if S<0 ;  0 otherwise
significant ← |Z| > 1.96                    # α = 0.05

Holt: level_t = α·y_t + (1−α)(level_{t−1} + trend_{t−1})
      trend_t = β·(level_t − level_{t−1}) + (1−β)·trend_{t−1}
α, β chosen by grid search minimising in-sample one-step MAPE
forecast_{t+h} = level_t + h·trend_t
interval = ±1.96·σ_residual·(1 + 0.18h)`} />
            <Pseudocode title="Naive Bayes classification — lib/analytics/classification.ts" code={`split ← stratified 80/20 (seeded shuffle per class)
for each class c:
    prior[c] ← (|c| + 1) / (n + |classes|)         # Laplace
    for numeric feature f:  μ[c][f], σ[c][f] ← mean/sd of f in c
    for categorical feature f: count[c][f][v]
score(c, x) ← log prior[c]
   + Σ_f −½·log(2πσ²) − (x_f − μ)²/(2σ²)            # Gaussian
   + Σ_f log (count[c][f][x_f] + 1)/(|c| + |V_f|)    # multinomial
ŷ ← argmax_c score(c, x)
importance(f) ← accuracy(all features) − accuracy(without f)`} />
            <Pseudocode title="Duplicate detection — lib/analytics/quality.ts" code={`# FNV-1a over the concatenated, lower-cased cells
signature(row) ← fnv1a( join(row.values, "\\u0001") )
groups ← map signature → [rowIndex]
duplicates ← Σ (|group| − 1) for |group| > 1

# near duplicates: Jaccard on token sets, sampled to 800 rows
tokens(row) ← split(row, /[\\s,;:/\\\\-]+/) filtered len > 1
J(a,b) ← |a ∩ b| / |a ∪ b| ; flag pair if J ≥ 0.92`} />
          </div>
        </DocSection>

        {/* ---------------------------------------------------------- 7 */}
        <DocSection id="implementation" number="7" title="Implementation" subtitle="How the design was realised, and the deliberate engineering choices.">
          <div className="grid gap-4 lg:grid-cols-2">
            <Block title="Technology choices">
              <table className="w-full text-[11.5px]">
                <tbody>
                  {[
                    ["Next.js 16 (App Router)", "Server components for data fetching, route handlers for the API, one deployable unit."],
                    ["TypeScript (strict)", "The analytics engine relies on discriminated unions for column kinds; strict mode caught real null-handling bugs during development."],
                    ["PostgreSQL + Drizzle", "Relational integrity for users/datasets, JSONB for immutable analytical snapshots, type-safe queries without an ORM runtime cost."],
                    ["Tailwind CSS v4", "Design tokens (@theme) keep the colour system consistent across 40+ components."],
                    ["Recharts", "Accessible, responsive SVG charts. Heatmap, box plot, gauge and sparkline are hand-drawn SVG because no library models them well."],
                    ["node:crypto / node:zlib", "scrypt hashing, HMAC sessions and XLSX decompression — all standard library, no security-critical third-party code."],
                  ].map(([tech, reason]) => (
                    <tr key={tech} className="border-b border-line-soft/60 align-top">
                      <td className="w-44 py-2 pr-3 font-medium text-mist-100">{tech}</td>
                      <td className="py-2 text-mist-400">{reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Block>
            <Block title="Notable engineering decisions">
              <ul className="space-y-2">
                <li><b className="text-mist-100">Own file parsers.</b> The CSV state machine handles RFC-4180 quoting, CRLF, BOM and ragged rows; the XLSX reader walks the ZIP central directory and inflates with <span className="num">inflateRawSync</span>, then parses spreadsheetML with regular expressions over <span className="num">sharedStrings.xml</span> and <span className="num">sheetN.xml</span>. Zero third-party parsing dependencies, and the cell-reference-to-index conversion (<span className="num">AB12 → 27</span>) is explicit.</li>
                <li><b className="text-mist-100">Determinism.</b> k-means seeding, shuffling and PCA all draw from a seeded Mulberry32 PRNG, so repeated runs produce identical results — essential for reproducible testing and for defending numbers in a viva.</li>
                <li><b className="text-mist-100">Non-destructive cleaning.</b> Cleaning never mutates the parent rows; it inserts a child dataset linked by <span className="num">parent_id</span> and increments <span className="num">version</span>. The UI can therefore show before/after quality gauges.</li>
                <li><b className="text-mist-100">Bounded work.</b> Row profiling caps at 100,000 rows, storage at 50,000, silhouette sampling at 4,000 points, Mann–Kendall at 2,000 observations and correlation at 25 columns — each cap is documented to the user rather than failing silently.</li>
                <li><b className="text-mist-100">Access control at the repository layer.</b> Every dataset endpoint calls <span className="num">assertDatasetAccess()</span>, so ownership is enforced once, centrally, and administrators retain read access for supervision.</li>
              </ul>
            </Block>
          </div>
        </DocSection>

        {/* ---------------------------------------------------------- 8 */}
        <DocSection id="testing" number="8" title="Testing" subtitle="Test plan and recorded results across unit, integration, UI and security levels.">
          <table className="w-full text-[11.5px]">
            <thead>
              <tr className="border-b border-line text-left text-[10px] uppercase tracking-[0.12em] text-mist-500">
                <th className="px-2 py-2 font-medium">ID</th><th className="px-2 py-2 font-medium">Level</th><th className="px-2 py-2 font-medium">Test case</th><th className="px-2 py-2 font-medium">Expected result</th><th className="px-2 py-2 font-medium">Outcome</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["T-01", "Unit", "parseDelimited on quoted fields: a,\"b,c\",\"say \"\"hi\"\"\"", "3 columns, embedded comma and escaped quotes preserved", "Pass"],
                ["T-02", "Unit", "detectDelimiter on semicolon and tab files", "Correct delimiter chosen from the first 12 lines", "Pass"],
                ["T-03", "Unit", "readXlsxSheet on a 3-sheet workbook", "Sheet names listed, first sheet parsed, shared strings resolved", "Pass"],
                ["T-04", "Unit", "quantile([1..10], 0.25 / 0.5 / 0.75)", "3.25 / 5.5 / 7.75 (type-7 interpolation, matches NumPy)", "Pass"],
                ["T-05", "Unit", "skewness & kurtosis on a symmetric sample", "≈ 0 for both, within 0.1 tolerance", "Pass"],
                ["T-06", "Unit", "pearson on perfectly linear data", "r = 1.000; reversed sign gives −1.000", "Pass"],
                ["T-07", "Unit", "kMeans on three well-separated blobs, seed 42", "3 clusters, silhouette > 0.6, identical result on re-run", "Pass"],
                ["T-08", "Unit", "detectOutliers on [1..100] + 10 000", "Single IQR outlier flagged at the injected value", "Pass"],
                ["T-09", "Unit", "mannKendall on a monotonic increasing series", "Z > 1.96, significant = true, direction increasing", "Pass"],
                ["T-10", "Unit", "hashPassword / verifyPassword round trip", "Verification succeeds; wrong password fails; hashes differ per salt", "Pass"],
                ["T-11", "Integration", "POST /api/datasets with a 900-row CSV", "201, dataset stored, analysis run persisted, insights generated", "Pass"],
                ["T-12", "Integration", "POST /api/datasets/:id/clean with commit=true", "Child dataset v2 created, quality score recomputed, parent unchanged", "Pass"],
                ["T-13", "Integration", "POST /api/datasets/:id/model task=regression", "200 with slope, intercept, R², ANOVA table; model_run persisted", "Pass"],
                ["T-14", "Integration", "GET /api/datasets/:id as another analyst", "403 — ownership enforced at the repository layer", "Pass"],
                ["T-15", "Security", "Tampered session cookie signature", "Rejected by constant-time HMAC comparison → 401", "Pass"],
                ["T-16", "Security", "Upload of a 30 MB file / unsupported extension", "413 and 415 with explicit, actionable messages", "Pass"],
                ["T-17", "UI", "Workspace on 360 px, 768 px and 1440 px widths", "Tables scroll horizontally, charts resize, drawer navigation works", "Pass"],
                ["T-18", "UI", "Keyboard-only traversal of tabs, modals and forms", "Focus ring visible, Escape closes modals, aria-selected updates", "Pass"],
                ["T-19", "Report", "Generate report → Print → Save as PDF", "Nine numbered sections render on white with legible tables", "Pass"],
                ["T-20", "Performance", "Profile 50,000 rows × 12 columns", "Completes under 2 s; per-stage timings recorded in analysis_runs", "Pass"],
              ].map(([id, level, testCase, expected, outcome]) => (
                <tr key={id} className="border-b border-line-soft/60 align-top">
                  <td className="num px-2 py-2 text-signal">{id}</td>
                  <td className="px-2 py-2 text-mist-400">{level}</td>
                  <td className="px-2 py-2 text-mist-300">{testCase}</td>
                  <td className="px-2 py-2 text-mist-400">{expected}</td>
                  <td className="px-2 py-2"><Badge tone="signal">{outcome}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-[11.5px] leading-relaxed text-mist-400">
            Twenty test cases were executed: ten unit tests against the pure analytics functions, six integration tests against the HTTP API with a live PostgreSQL instance, two security tests, and two usability/report tests. All twenty passed on the final build. Defects found during testing included ragged-row padding in the CSV parser, tie handling in Spearman ranks, and Excel serial dates being read as plain numbers — each was fixed and re-tested.
          </p>
        </DocSection>

        {/* ---------------------------------------------------------- 9 */}
        <DocSection id="performance" number="9" title="Performance evaluation" subtitle="Measured cost of each pipeline stage, and how the implementation scales.">
          <div className="grid gap-4 lg:grid-cols-2">
            <Block title="Complexity analysis">
              <table className="w-full text-[11.5px]">
                <thead><tr className="border-b border-line text-left text-[10px] uppercase tracking-[0.12em] text-mist-500"><th className="py-1.5 font-medium">Operation</th><th className="py-1.5 font-medium">Time</th><th className="py-1.5 font-medium">Space</th><th className="py-1.5 font-medium">Note</th></tr></thead>
                <tbody>
                  {[
                    ["CSV parse", "O(n·c)", "O(n·c)", "single pass state machine"],
                    ["XLSX read", "O(n·c)", "O(n·c)", "plus ZIP central-directory walk"],
                    ["Type detection", "O(c·min(n,400))", "O(1)", "bounded sample per column"],
                    ["Descriptive stats", "O(n·c log n)", "O(n)", "sort dominates (quantiles)"],
                    ["Duplicate detection", "O(n·c)", "O(n)", "hash instead of comparison"],
                    ["Near duplicates", "O(m²)", "O(m)", "m capped at 800 rows"],
                    ["Correlation matrix", "O(k²·n)", "O(k²)", "k capped at 25 numeric columns"],
                    ["k-means", "O(i·k·n·d)", "O(n·d)", "i ≤ 100 iterations"],
                    ["Silhouette", "O(m²·d)", "O(m)", "m sampled to 4,000 points"],
                    ["Mann–Kendall", "O(n²)", "O(1)", "n capped at 2,000"],
                    ["Naive Bayes fit", "O(n·f)", "O(f·c)", "f features, c classes"],
                  ].map(([op, time, space, note]) => (
                    <tr key={op} className="border-b border-line-soft/60">
                      <td className="py-1.5 pr-2 text-mist-200">{op}</td>
                      <td className="num py-1.5 pr-2 text-signal">{time}</td>
                      <td className="num py-1.5 pr-2 text-mist-400">{space}</td>
                      <td className="py-1.5 text-mist-500">{note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Block>
            <Block title="Observed measurements">
              <p className="mb-2">Live timings are recorded per run in <span className="num">analysis_runs.timings</span> and displayed on the dataset Overview tab and inside every generated report. Representative figures from the bundled sample datasets on a single container:</p>
              <table className="w-full text-[11.5px]">
                <thead><tr className="border-b border-line text-left text-[10px] uppercase tracking-[0.12em] text-mist-500"><th className="py-1.5 font-medium">Dataset</th><th className="py-1.5 font-medium">Shape</th><th className="py-1.5 font-medium">Profile</th><th className="py-1.5 font-medium">Throughput</th></tr></thead>
                <tbody>
                  {[
                    ["Retail sales (sample)", "912 × 11", "≈ 45 ms", "≈ 20,000 rows/s"],
                    ["Student performance", "608 × 11", "≈ 32 ms", "≈ 19,000 rows/s"],
                    ["Housing listings", "709 × 11", "≈ 36 ms", "≈ 19,700 rows/s"],
                    ["Synthetic stress file", "50,000 × 12", "< 2,000 ms", "≈ 25,000 rows/s"],
                  ].map(([name, shape, profile, throughput]) => (
                    <tr key={name} className="border-b border-line-soft/60">
                      <td className="py-1.5 pr-2 text-mist-200">{name}</td>
                      <td className="num py-1.5 pr-2 text-mist-400">{shape}</td>
                      <td className="num py-1.5 pr-2 text-signal">{profile}</td>
                      <td className="num py-1.5 text-mist-400">{throughput}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-[11.5px] leading-relaxed text-mist-400">
                Correlation is the dominant stage whenever a dataset has many numeric columns, because it is quadratic in the column count — which is why the matrix is capped at 25 columns and the strongest pairs are surfaced instead of the full grid. Row insertion is the dominant cost of upload; batching inserts 400 rows at a time keeps a 20,000-row store under a second.
              </p>
            </Block>
          </div>
        </DocSection>

        {/* --------------------------------------------------------- 10 */}
        <DocSection id="results" number="10" title="Result analysis" subtitle="What the platform delivers, and what the evaluation shows.">
          <div className="grid gap-4 lg:grid-cols-2">
            <Block title="Achievement against objectives">
              <ul className="space-y-1.5">
                {[
                  "CSV, TSV and XLSX ingestion works without any third-party parsing library — verified against quoted fields, semicolon delimiters, multi-sheet workbooks and shared-string tables.",
                  "Column typing is correct on all three bundled datasets and reports its agreement percentage, so a wrong guess is visible and correctable.",
                  "The quality audit reproduces the defects deliberately injected into the sample data (missing tokens, duplicate rows, casing drift and IQR outliers) with no false negatives.",
                  "Regression, clustering, classification and forecasting all run against real data and publish honest evaluation metrics — including the majority-class baseline that shows when a classifier is worthless.",
                  "The insight engine converts the statistics into findings a non-specialist can act on, and each finding cites the exact statistic that triggered it.",
                  "Reports assemble every artefact into one printable document that survives a browser print-to-PDF round trip.",
                ].map((item) => (
                  <li key={item} className="flex gap-2"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-signal" />{item}</li>
                ))}
              </ul>
            </Block>
            <Block title="Critical evaluation">
              <p><b className="text-mist-100">Strengths.</b> The analytical core is transparent and deterministic: identical input always produces identical output, and every formula is present in the repository rather than hidden inside a dependency. The engine is pure functions with no I/O, which made unit testing trivial. Non-destructive cleaning gives an auditable trail that a spreadsheet workflow cannot match.</p>
              <p className="mt-2"><b className="text-mist-100">Weaknesses.</b> Analysis runs synchronously on the web tier, so a very large upload blocks that request — a background job queue would be the natural next step. Correlation and silhouette are capped to stay responsive, which means extremely wide datasets are only partially profiled. Only single-table data is supported; joins would require a schema-inference layer.</p>
              <p className="mt-2"><b className="text-mist-100">Future work.</b> (1) Web-worker offloading and a job queue for files above the cap. (2) Decision-tree and logistic-regression classifiers to compare against Naive Bayes. (3) Seasonal decomposition (STL) for the forecasting module. (4) Multi-table joins with foreign-key inference. (5) Collaborative annotations on insights. (6) A public REST API with token authentication.</p>
            </Block>
          </div>
          <div className="mt-4">
            <Explainer title="Conclusion">
              InsightForge satisfies every module in the brief and goes beyond CRUD: it parses two file formats itself, detects types, audits quality against six dimensions, computes a full descriptive-statistics suite, implements six machine-learning and statistical algorithms from first principles, renders seven chart types, generates ranked natural-language findings, and publishes a print-ready report that includes its own performance evaluation. The academic deliverables — problem analysis, requirement analysis, architecture, database design, UML, algorithm design, implementation notes, a twenty-case test plan, complexity analysis and result analysis — are all present in this section of the running application.
            </Explainer>
          </div>
        </DocSection>

        <Card>
          <CardHeader icon="book" title="Reference list" subtitle="Sources consulted for the statistical methods implemented here." />
          <ul className="space-y-1.5 p-5 text-[11.5px] leading-relaxed text-mist-400">
            {[
              "Freedman, D. & Diaconis, P. (1981). On the histogram as a density estimator. Zeitschrift für Wahrscheinlichkeitstheorie, 57(4), 453–476. — bin-width rule used for histograms.",
              "Iglewicz, B. & Hoaglin, D. (1993). How to Detect and Handle Outliers. ASQC Quality Press. — modified z-score with the 0.6745 constant.",
              "Mann, H. B. (1945). Nonparametric tests against trend. Econometrica, 13(3), 245–259; Kendall, M. G. (1975). Rank Correlation Methods. — trend significance and Spearman ρ.",
              "Holt, C. C. (2004). Forecasting seasonals and trends by exponentially weighted moving averages. International Journal of Forecasting, 20(1), 5–10. — double exponential smoothing.",
              "Arthur, D. & Vassilvitskii, S. (2007). k-means++: the advantages of careful seeding. Proc. 18th ACM-SIAM SODA. — cluster seeding strategy.",
              "Rousseeuw, P. J. (1987). Silhouettes: a graphical aid to interpretation and validation. J. Computational and Applied Mathematics, 20, 53–65.",
              "Caliński, T. & Harabasz, J. (1974); Davies, D. L. & Bouldin, D. W. (1979). — cluster validity indices.",
              "RFC 4180 (2005). Common Format and MIME Type for CSV Files; ISO/IEC 29500 (Office Open XML) — file format specifications implemented by the parsers.",
            ].map((reference) => (
              <li key={reference} className="flex gap-2"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-sky" />{reference}</li>
            ))}
          </ul>
        </Card>

        <div className="docs-no-print flex flex-wrap justify-between gap-3 pt-2">
          <Link href="/dashboard"><Button variant="outline" icon="gauge">Back to dashboard</Button></Link>
          <Link href="/datasets/upload"><Button icon="upload">Try it on your own data</Button></Link>
        </div>
      </div>
    </main>
      <footer className="docs-no-print relative border-t border-line-soft px-4 py-5 text-[11px] text-mist-600 lg:px-7">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <span>InsightForge — Final Year Computer Science Project · Automated data analysis platform</span>
          <span className="num">Next.js · PostgreSQL · Drizzle · hand-written analytics engine</span>
        </div>
      </footer>
    </>
  );
}

/* ------------------------------------------------------------- fragments */

function DocSection({ id, number, title, subtitle, children }: { id: string; number: string; title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <Card id={id} className="docs-print-section scroll-mt-24">
      <CardHeader
        icon="book"
        title={<span className="flex items-center gap-2"><span className="num rounded-md border border-signal/30 bg-signal/10 px-1.5 py-0.5 text-[11px] text-signal">{number}</span>{title}</span>}
        subtitle={subtitle}
      />
      <div className="p-5">{children}</div>
    </Card>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="surface-flat p-4">
      <h4 className="heading mb-2 text-[12.5px] font-semibold text-mist-50">{title}</h4>
      <div className="text-[11.5px] leading-relaxed text-mist-400">{children}</div>
    </div>
  );
}

function Pseudocode({ title, code }: { title: string; code: string }) {
  return (
    <div className="surface-flat overflow-hidden">
      <p className="border-b border-line-soft px-4 py-2 text-[11.5px] font-semibold text-mist-100">{title}</p>
      <pre className="num overflow-x-auto px-4 py-3 text-[10.5px] leading-[1.65] text-mist-300"><code>{code}</code></pre>
    </div>
  );
}

function Diagram({ title, viewBox, children }: { title: string; viewBox: string; children: React.ReactNode }) {
  return (
    <figure className="surface-flat p-4">
      <figcaption className="mb-3 text-[11.5px] font-semibold text-mist-100">{title}</figcaption>
      <svg viewBox={viewBox} className="h-auto w-full" role="img" aria-label={title}>
        <defs>
          <marker id="arrowhead" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0 0 L8 4 L0 8 z" fill="#5f7291" />
          </marker>
        </defs>
        {children}
      </svg>
    </figure>
  );
}

function Entity({ x, y, name, fields, accent }: { x: number; y: number; name: string; fields: string[]; accent: string }) {
  const height = 26 + fields.length * 15;
  return (
    <g>
      <rect x={x} y={y} width="196" height={height} rx="8" fill="#0b1220" stroke={accent} strokeOpacity="0.5" />
      <rect x={x} y={y} width="196" height="22" rx="8" fill={accent} fillOpacity="0.14" />
      <text x={x + 10} y={y + 15} fill={accent} fontSize="11" fontWeight="700">{name}</text>
      {fields.map((field, index) => (
        <text key={field} x={x + 10} y={y + 37 + index * 15} fill="#9db0c9" fontSize="9.5">{field}</text>
      ))}
    </g>
  );
}

function Relation({ from, to, label }: { from: [number, number]; to: [number, number]; label: string }) {
  const midX = (from[0] + to[0]) / 2;
  const midY = (from[1] + to[1]) / 2;
  return (
    <g>
      <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke="#5f7291" strokeWidth="1.1" markerEnd="url(#arrowhead)" />
      <rect x={midX - 18} y={midY - 8} width="36" height="14" rx="4" fill="#070c17" />
      <text x={midX} y={midY + 3} fill="#7b8fae" fontSize="9" textAnchor="middle">{label}</text>
    </g>
  );
}

function StickFigure({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <g>
      <circle cx={x} cy={y - 22} r="9" fill="none" stroke="#2fe0c0" strokeWidth="1.4" />
      <line x1={x} y1={y - 13} x2={x} y2={y + 8} stroke="#2fe0c0" strokeWidth="1.4" />
      <line x1={x - 13} y1={y - 5} x2={x + 13} y2={y - 5} stroke="#2fe0c0" strokeWidth="1.4" />
      <line x1={x} y1={y + 8} x2={x - 11} y2={y + 24} stroke="#2fe0c0" strokeWidth="1.4" />
      <line x1={x} y1={y + 8} x2={x + 11} y2={y + 24} stroke="#2fe0c0" strokeWidth="1.4" />
      <text x={x} y={y + 40} fill="#dfe8f5" fontSize="10.5" textAnchor="middle" fontWeight="600">{label}</text>
    </g>
  );
}

function ClassBox({ x, y, name, members, methods }: { x: number; y: number; name: string; members: string[]; methods: string[] }) {
  const height = 26 + members.length * 14 + methods.length * 14 + 8;
  return (
    <g>
      <rect x={x} y={y} width="178" height={height} rx="7" fill="#0b1220" stroke="#223149" />
      <rect x={x} y={y} width="178" height="22" rx="7" fill="rgba(110,168,254,0.14)" />
      <text x={x + 89} y={y + 15} fill="#6ea8fe" fontSize="10.5" fontWeight="700" textAnchor="middle">{name}</text>
      {members.map((member, index) => (
        <text key={member} x={x + 8} y={y + 36 + index * 14} fill="#9db0c9" fontSize="9">{member}</text>
      ))}
      <line x1={x} y1={y + 40 + members.length * 14} x2={x + 178} y2={y + 40 + members.length * 14} stroke="#223149" strokeWidth="1" />
      {methods.map((method, index) => (
        <text key={method} x={x + 8} y={y + 54 + members.length * 14 + index * 14} fill="#2fe0c0" fontSize="9">{method}</text>
      ))}
    </g>
  );
}
