import {
  bigserial,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Database design for the InsightForge Data Analyst platform.
 *
 * ERD (logical):
 *   users 1 ── * datasets 1 ── * dataset_columns
 *                          1 ── * dataset_rows
 *                          1 ── * analysis_runs
 *                          1 ── * insights
 *                          1 ── * model_runs
 *                          1 ── * reports
 *   users 1 ── * activity_logs
 *   datasets 1 ── * datasets (self reference: parentId → cleaning lineage)
 */

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    salt: text("salt").notNull(),
    role: text("role").notNull().default("analyst"), // analyst | admin
    organisation: text("organisation"),
    bio: text("bio"),
    isActive: boolean("is_active").notNull().default(true),
    onboarded: boolean("onboarded").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("users_email_unique").on(t.email)],
);

export const sessionRevocations = pgTable(
  "session_revocations",
  {
    sessionId: text("session_id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("session_revocations_expires_idx").on(t.expiresAt)],
);

export const datasets = pgTable(
  "datasets",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    parentId: text("parent_id"),
    version: integer("version").notNull().default(1),
    name: text("name").notNull(),
    fileName: text("file_name").notNull(),
    fileType: text("file_type").notNull().default("csv"), // csv | xlsx | sample
    sheetName: text("sheet_name"),
    delimiter: text("delimiter"),
    rowCount: integer("row_count").notNull().default(0),
    columnCount: integer("column_count").notNull().default(0),
    sizeBytes: integer("size_bytes").notNull().default(0),
    storedRows: integer("stored_rows").notNull().default(0),
    truncated: boolean("truncated").notNull().default(false),
    status: text("status").notNull().default("ready"), // ready | analysed | error
    description: text("description"),
    analyzedAt: timestamp("analyzed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("datasets_user_idx").on(t.userId), index("datasets_parent_idx").on(t.parentId)],
);

export const datasetColumns = pgTable(
  "dataset_columns",
  {
    id: text("id").primaryKey(),
    datasetId: text("dataset_id")
      .notNull()
      .references(() => datasets.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    name: text("name").notNull(),
    detectedType: text("detected_type").notNull(),
    missingCount: integer("missing_count").notNull().default(0),
    uniqueCount: integer("unique_count").notNull().default(0),
    profile: jsonb("profile").$type<Record<string, unknown>>(),
  },
  (t) => [index("dataset_columns_dataset_idx").on(t.datasetId)],
);

export const datasetRows = pgTable(
  "dataset_rows",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    datasetId: text("dataset_id")
      .notNull()
      .references(() => datasets.id, { onDelete: "cascade" }),
    rowIndex: integer("row_index").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>().notNull(),
  },
  (t) => [index("dataset_rows_dataset_idx").on(t.datasetId, t.rowIndex)],
);

/** One row per executed analysis pipeline – also stores stage timings for performance evaluation. */
export const analysisRuns = pgTable(
  "analysis_runs",
  {
    id: text("id").primaryKey(),
    datasetId: text("dataset_id")
      .notNull()
      .references(() => datasets.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    kind: text("kind").notNull().default("profile"),
    status: text("status").notNull().default("success"),
    rowsProcessed: integer("rows_processed").notNull().default(0),
    durationMs: integer("duration_ms").notNull().default(0),
    timings: jsonb("timings").$type<Record<string, number>>(),
    payload: jsonb("payload").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("analysis_runs_dataset_idx").on(t.datasetId)],
);

export const insights = pgTable(
  "insights",
  {
    id: text("id").primaryKey(),
    datasetId: text("dataset_id")
      .notNull()
      .references(() => datasets.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    severity: text("severity").notNull().default("info"), // info | positive | warning | critical
    title: text("title").notNull(),
    detail: text("detail").notNull(),
    confidence: doublePrecision("confidence").notNull().default(0.5),
    metric: jsonb("metric").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("insights_dataset_idx").on(t.datasetId)],
);

/** Persisted results of linear regression / k-means / naive-bayes / forecasting runs. */
export const modelRuns = pgTable(
  "model_runs",
  {
    id: text("id").primaryKey(),
    datasetId: text("dataset_id")
      .notNull()
      .references(() => datasets.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    task: text("task").notNull(), // regression | clustering | classification | forecast | correlation
    title: text("title").notNull(),
    config: jsonb("config").$type<Record<string, unknown>>(),
    metrics: jsonb("metrics").$type<Record<string, unknown>>(),
    payload: jsonb("payload").$type<Record<string, unknown>>(),
    durationMs: integer("duration_ms").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("model_runs_dataset_idx").on(t.datasetId)],
);

export const reports = pgTable(
  "reports",
  {
    id: text("id").primaryKey(),
    datasetId: text("dataset_id")
      .notNull()
      .references(() => datasets.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    summary: text("summary"),
    sections: jsonb("sections").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("reports_user_idx").on(t.userId)],
);

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    action: text("action").notNull(),
    entity: text("entity"),
    detail: jsonb("detail").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("activity_logs_user_idx").on(t.userId)],
);
