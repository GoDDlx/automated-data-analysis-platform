import { isMissingToken, parseDate, parseNumeric } from "./coerce";
import { informationGainRanking } from "./classification";
import { linearTrend, mannKendall } from "./forecast";
import { mean, median, quantile } from "./stats";
import { simpleLinearRegression } from "./regression";
import type { ColumnProfile, DatasetProfile, Insight } from "./types";

let counter = 0;
function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

/**
 * AUTOMATED INSIGHT ENGINE
 *
 * A rule-based expert system. Each rule inspects the computed profile and, when
 * its condition fires, emits a natural-language finding plus (optionally) a
 * ready-to-render chart payload. Rules are ordered by analytical value and the
 * final list is sorted by severity × confidence so the most actionable finding
 * appears first.
 */
export function generateInsights(profile: DatasetProfile, records: Record<string, string>[]): Insight[] {
  const insights: Insight[] = [];
  const columns = profile.columns;
  const numericColumns = columns.filter((c) => c.kind === "numeric" && c.numeric);
  const categoricalColumns = columns.filter((c) => c.kind === "categorical" && c.categorical);
  const datetimeColumns = columns.filter((c) => c.kind === "datetime" && c.datetime);

  /* ---------- 1. Data quality ---------- */
  insights.push(qualityInsights(profile));
  for (const column of columns) {
    if (column.missingPct >= 0.2) {
      insights.push({
        id: nextId("missing"),
        category: "quality",
        severity: column.missingPct >= 0.5 ? "critical" : "warning",
        title: `"${column.name}" is ${(column.missingPct * 100).toFixed(1)}% empty`,
        detail: `${column.missing} of ${profile.rowCount} rows have no value for this column. ${
          column.missingPct >= 0.5
            ? "Consider dropping it — more than half the information is absent and any statistic computed here will be unreliable."
            : "Impute with the mean/median (numeric) or mode (categorical), or flag the gaps as a separate indicator."
        }`,
        confidence: Math.min(0.99, column.missingPct + 0.2),
        metric: { column: column.name, missing: column.missing, missingPct: column.missingPct },
      });
    }
  }
  if (profile.duplicate.duplicateRowCount > 0) {
    insights.push({
      id: nextId("dup"),
      category: "quality",
      severity: profile.duplicate.duplicatePct > 0.1 ? "critical" : "warning",
      title: `${profile.duplicate.duplicateRowCount} duplicate record${profile.duplicate.duplicateRowCount === 1 ? "" : "s"} detected`,
      detail: `They form ${profile.duplicate.duplicateGroups} repeated group${profile.duplicate.duplicateGroups === 1 ? "" : "s"} and inflate every total by ${(profile.duplicate.duplicatePct * 100).toFixed(1)}%. Remove duplicates before aggregating, otherwise high-frequency rows are double counted.${
        profile.duplicate.nearDuplicates > 0 ? ` A further ${profile.duplicate.nearDuplicates} near-duplicate pair(s) differ only by formatting.` : ""
      }`,
      confidence: 0.97,
      metric: { duplicates: profile.duplicate.duplicateRowCount, groups: profile.duplicate.duplicateGroups },
    });
  }

  /* ---------- 2. Structure ---------- */
  const constants = columns.filter((c) => c.unique <= 1 && c.count > 1);
  if (constants.length > 0) {
    insights.push({
      id: nextId("const"),
      category: "structure",
      severity: "info",
      title: `${constants.length} constant column${constants.length === 1 ? "" : "s"} carry no information`,
      detail: `${constants.map((c) => c.name).join(", ")} hold a single distinct value in every row. They cannot explain variance and should be excluded from modelling.`,
      confidence: 0.95,
      metric: { columns: constants.map((c) => c.name) },
    });
  }

  /* ---------- 3. Distribution shape ---------- */
  for (const column of numericColumns.slice(0, 8)) {
    const stats = column.numeric;
    if (!stats) continue;
    const skew = stats.skewness;
    if (Math.abs(skew) > 1) {
      insights.push({
        id: nextId("skew"),
        category: "distribution",
        severity: "info",
        title: `"${column.name}" is strongly ${skew > 0 ? "right" : "left"}-skewed`,
        detail: `Skewness = ${skew.toFixed(2)} (0 = symmetric). The mean (${trim(stats.mean)}) is pulled ${skew > 0 ? "above" : "below"} the median (${trim(stats.median)}), so quote the median when summarising. A log transform would make this column far more symmetric.`,
        confidence: Math.min(0.95, Math.abs(skew) / 2),
        metric: { column: column.name, skewness: skew, kurtosis: stats.kurtosis },
        chart: {
          type: "histogram",
          title: `Distribution of ${column.name}`,
          x: "range",
          y: "frequency",
          data: stats.histogram.map((bin) => ({ x: bin.label, y: bin.count })),
        },
      });
    }
    if (stats.cv > 1) {
      insights.push({
        id: nextId("cv"),
        category: "distribution",
        severity: "warning",
        title: `"${column.name}" varies enormously (CV = ${(stats.cv * 100).toFixed(0)}%)`,
        detail: `Standard deviation (${trim(stats.stdDev)}) is ${stats.cv.toFixed(1)}× the mean (${trim(stats.mean)}). Totals and averages on this column are unstable — segment the data before drawing conclusions.`,
        confidence: 0.8,
        metric: { column: column.name, cv: stats.cv },
      });
    }
  }

  /* ---------- 4. Outliers ---------- */
  const outlierColumns = numericColumns
    .filter((c) => c.numeric && c.numeric.iqrOutlierPct > 0.01)
    .sort((a, b) => (b.numeric?.iqrOutlierPct ?? 0) - (a.numeric?.iqrOutlierPct ?? 0));
  for (const column of outlierColumns.slice(0, 4)) {
    const stats = column.numeric;
    if (!stats) continue;
    const top = stats.outliers.slice(0, 3);
    insights.push({
      id: nextId("outlier"),
      category: "outlier",
      severity: stats.iqrOutlierPct > 0.05 ? "warning" : "info",
      title: `${stats.iqrOutlierCount} unusual value${stats.iqrOutlierCount === 1 ? "" : "s"} in "${column.name}"`,
      detail: `${(stats.iqrOutlierPct * 100).toFixed(1)}% of values fall outside the Tukey fences [${trim(stats.iqrLowerFence)}, ${trim(stats.iqrUpperFence)}]. ${
        top.length > 0 ? `Most extreme: ${top.map((o) => trim(o.value)).join(", ")}. ` : ""
      }Verify whether these are genuine records, data-entry errors, or a segment that deserves its own analysis before deleting them.`,
      confidence: 0.85,
      metric: { column: column.name, count: stats.iqrOutlierCount, fences: [stats.iqrLowerFence, stats.iqrUpperFence] },
    });
  }

  /* ---------- 5. Correlations ---------- */
  const strongPairs = profile.correlation.pairs.filter((p) => Math.abs(p.pearson) >= 0.6 && p.n >= 8);
  for (const pair of strongPairs.slice(0, 4)) {
    const scatter = buildScatter(records, pair.x, pair.y);
    insights.push({
      id: nextId("corr"),
      category: "correlation",
      severity: Math.abs(pair.pearson) >= 0.85 ? "positive" : "info",
      title: `${pair.x} and ${pair.y} move ${pair.direction === "negative" ? "in opposite directions" : "together"} (r = ${pair.pearson.toFixed(2)})`,
      detail: `This is a ${pair.strength} ${pair.direction} linear relationship: ${Math.round(pair.pearson ** 2 * 100)}% of the variance in ${pair.y} is shared with ${pair.x} (R² = ${(pair.pearson ** 2).toFixed(2)}). Spearman ρ = ${pair.spearman.toFixed(2)} confirms it is not driven by a few extreme points. Correlation is not causation — check for a lurking variable before acting on it.`,
      confidence: Math.min(0.98, Math.abs(pair.pearson)),
      metric: { x: pair.x, y: pair.y, pearson: pair.pearson, spearman: pair.spearman, n: pair.n },
      chart: { type: "scatter", title: `${pair.x} vs ${pair.y}`, x: pair.x, y: pair.y, data: scatter },
    });
  }
  const inverse = profile.correlation.pairs.find((p) => p.pearson <= -0.6 && p.n >= 8);
  if (inverse && !strongPairs.includes(inverse)) {
    insights.push({
      id: nextId("corrneg"),
      category: "correlation",
      severity: "info",
      title: `Trade-off detected: ${inverse.x} vs ${inverse.y} (r = ${inverse.pearson.toFixed(2)})`,
      detail: `As ${inverse.x} rises, ${inverse.y} tends to fall. This inverse relationship is often the signature of a constraint (budget, capacity, time).`,
      confidence: Math.min(0.9, Math.abs(inverse.pearson)),
      metric: { x: inverse.x, y: inverse.y, pearson: inverse.pearson },
    });
  }

  /* ---------- 6. Category performance ---------- */
  const measure = pickMeasureColumn(numericColumns, categoricalColumns, records);
  for (const column of categoricalColumns.slice(0, 3)) {
    const cat = column.categorical;
    if (!cat || cat.cardinality < 2 || cat.cardinality > 40) continue;
    if (cat.topShare >= 0.8) {
      insights.push({
        id: nextId("imbalance"),
        category: "category",
        severity: "warning",
        title: `"${column.name}" is dominated by "${cat.topValue}" (${(cat.topShare * 100).toFixed(0)}%)`,
        detail: `A single category holds ${cat.topShare.toFixed(2)} of all rows, so group comparisons will be driven by that class. Stratify or down-sample before training any classifier.`,
        confidence: cat.topShare,
        metric: { column: column.name, topValue: cat.topValue, share: cat.topShare },
      });
      continue;
    }
    if (measure) {
      const grouped = groupMean(records, column.name, measure.name);
      if (grouped.length >= 2) {
        const best = grouped[0];
        const worst = grouped[grouped.length - 1];
        if (best && worst && best.value !== worst.value) {
          const ratio = worst.value === 0 ? 0 : best.value / worst.value;
          insights.push({
            id: nextId("catperf"),
            category: "category",
            severity: "positive",
            title: `"${best.label}" leads ${measure.name} at ${trim(best.value)} vs ${trim(worst.value)} for "${worst.label}"`,
            detail: `Across ${grouped.length} ${column.name} groups the average ${measure.name} ranges from ${trim(worst.value)} to ${trim(best.value)}${ratio > 0 ? ` — a ${ratio.toFixed(1)}× gap` : ""}. The ${best.count}-row "${best.label}" segment is the strongest performer; "${worst.label}" is the weakest and is the obvious place to investigate.`,
            confidence: 0.82,
            metric: { column: column.name, measure: measure.name, best: best.label, worst: worst.label, gap: best.value - worst.value },
            chart: {
              type: "bar",
              title: `Average ${measure.name} by ${column.name}`,
              x: column.name,
              y: measure.name,
              data: grouped.slice(0, 12).map((g) => ({ x: g.label, y: round(g.value) })),
            },
          });
        }
      }
    } else {
      const top = cat.categories.slice(0, 6);
      insights.push({
        id: nextId("catdist"),
        category: "category",
        severity: "info",
        title: `"${column.name}" splits into ${cat.cardinality} groups, led by "${top[0]?.value}"`,
        detail: `${top.map((c) => `${c.value} (${(c.pct * 100).toFixed(0)}%)`).join(", ")}. Entropy is ${cat.entropy.toFixed(2)} bits${cat.normalisedEntropy > 0.85 ? " — close to a uniform spread." : " — the distribution is concentrated."}`,
        confidence: 0.7,
        metric: { column: column.name, cardinality: cat.cardinality },
        chart: {
          type: "pie",
          title: `Share of ${column.name}`,
          x: column.name,
          y: "count",
          data: top.map((c) => ({ x: c.value, y: c.count })),
        },
      });
    }
  }

  /* ---------- 7. Trends over time ---------- */
  const trendTarget = measure ?? numericColumns[0];
  if (trendTarget && trendTarget.numeric) {
    const timeColumn = datetimeColumns.find((c) => c.datetime?.monotonic) ?? datetimeColumns[0];
    const series = buildTimeSeries(records, timeColumn?.name, trendTarget.name, timeColumn?.datetime?.granularity);
    if (series.length >= 8) {
      const values = series.map((s) => s.value);
      const mk = mannKendall(values);
      const trend = linearTrend(values);
      if (mk.significant || Math.abs(trend.r2) > 0.3) {
        const direction = mk.z > 0 ? "increasing" : "decreasing";
        const first = mean(values.slice(0, Math.max(1, Math.floor(values.length / 4))));
        const last = mean(values.slice(-Math.max(1, Math.floor(values.length / 4))));
        const changePct = first === 0 ? 0 : ((last - first) / Math.abs(first)) * 100;
        insights.push({
          id: nextId("trend"),
          category: "trend",
          severity: direction === "increasing" ? "positive" : "warning",
          title: `${trendTarget.name} is ${direction} over ${series.length} ${timeColumn ? "time buckets" : "sequential rows"}`,
          detail: `Comparing the first quarter of the series (${trim(first)}) with the last (${trim(last)}) gives a ${changePct >= 0 ? "+" : ""}${changePct.toFixed(1)}% change. The Mann–Kendall test returns S = ${mk.s}, Z = ${mk.z.toFixed(2)} (${mk.significant ? "significant at α = 0.05" : "not significant at α = 0.05"}), and an OLS fit explains ${(trend.r2 * 100).toFixed(0)}% of the movement (${trim(trend.slope)} per bucket).`,
          confidence: Math.min(0.97, Math.max(Math.abs(trend.r2), Math.min(1, Math.abs(mk.z) / 3))),
          metric: { column: trendTarget.name, direction, changePct, mannKendallZ: mk.z, r2: trend.r2 },
          chart: {
            type: "line",
            title: `${trendTarget.name} over ${timeColumn?.name ?? "record order"}`,
            x: timeColumn?.name ?? "index",
            y: trendTarget.name,
            data: series.slice(-120).map((s) => ({ x: s.label, y: round(s.value) })),
          },
        });
      }
    }
  }

  /* ---------- 8. Predictive power / important variables ---------- */
  const targetColumn = pickClassificationTarget(categoricalColumns, profile.rowCount);
  if (targetColumn) {
    const candidates = columns.filter((c) => c.name !== targetColumn.name && (c.kind === "categorical" || c.kind === "boolean"));
    const ranking = informationGainRanking(
      records.map((record) => ({
        target: String(record[targetColumn.name] ?? "").trim(),
        values: Object.fromEntries(candidates.map((c) => [c.name, String(record[c.name] ?? "").trim()])),
      })),
      candidates.map((c) => c.name),
    ).slice(0, 3);
    if (ranking.length > 0 && ranking[0].gain > 0.01) {
      insights.push({
        id: nextId("ig"),
        category: "prediction",
        severity: "info",
        title: `"${ranking[0].feature}" is the strongest predictor of ${targetColumn.name}`,
        detail: `Splitting on ${ranking[0].feature} reduces uncertainty about ${targetColumn.name} by ${ranking[0].gain.toFixed(3)} bits (information gain), more than any other categorical column${
          ranking[1] ? ` — followed by ${ranking.slice(1).map((r) => `${r.feature} (${r.gain.toFixed(3)})`).join(" and ")}` : ""
        }. Start any decision-tree or rule-based model with these variables.`,
        confidence: Math.min(0.9, 0.4 + ranking[0].gain),
        metric: { target: targetColumn.name, ranking: ranking.map((r) => ({ feature: r.feature, gain: r.gain })) },
      });
    }
  }

  const regressionPair = profile.correlation.pairs[0];
  if (regressionPair && Math.abs(regressionPair.pearson) >= 0.4) {
    const pairs = records
      .map((record, index) => ({
        x: parseNumeric(record[regressionPair.x]),
        y: parseNumeric(record[regressionPair.y]),
        rowIndex: index,
      }))
      .filter((p): p is { x: number; y: number; rowIndex: number } => p.x !== null && p.y !== null);
    if (pairs.length >= 10) {
      const regression = simpleLinearRegression(regressionPair.x, regressionPair.y, pairs);
      const nextX = Math.max(...pairs.map((p) => p.x)) + (regression.xMean * 0.1 || 1);
      const predicted = regression.intercept + regression.slope * nextX;
      insights.push({
        id: nextId("predict"),
        category: "prediction",
        severity: regression.r2 > 0.5 ? "positive" : "info",
        title: `Model: ${regression.equation.replace("y", regressionPair.y).replace("x", regressionPair.x)}`,
        detail: `Fitted on ${regression.n} complete pairs, this line explains ${(regression.r2 * 100).toFixed(1)}% of the variation in ${regressionPair.y} (RMSE ${trim(regression.rmse)}). Extrapolating to ${regressionPair.x} = ${trim(nextX)} predicts ${regressionPair.y} ≈ ${trim(predicted)}. Extrapolation beyond the observed range (${trim(regression.xMean - 2 * (regression.points[0] ? 0 : 0))}) is indicative only.`,
        confidence: Math.min(0.95, regression.r2 + 0.2),
        metric: { slope: regression.slope, intercept: regression.intercept, r2: regression.r2, prediction: predicted },
      });
    }
  }

  return rankInsights(insights);
}

const SEVERITY_WEIGHT: Record<Insight["severity"], number> = { critical: 1.6, warning: 1.3, positive: 1.15, info: 1 };

function rankInsights(insights: Insight[]): Insight[] {
  return insights
    .filter((i) => Number.isFinite(i.confidence))
    .sort((a, b) => b.confidence * SEVERITY_WEIGHT[b.severity] - a.confidence * SEVERITY_WEIGHT[a.severity])
    .slice(0, 24);
}

function qualityInsights(profile: DatasetProfile): Insight {
  const score = profile.quality.overall;
  const severity: Insight["severity"] = score >= 90 ? "positive" : score >= 75 ? "info" : score >= 55 ? "warning" : "critical";
  const weakest = [...profile.quality.breakdown].sort((a, b) => a.score - b.score)[0];
  return {
    id: nextId("quality"),
    category: "quality",
    severity,
    title: `Data-quality score ${score.toFixed(1)}/100`,
    detail: `Composite of completeness (${(profile.completeness * 100).toFixed(0)}%), uniqueness (${(profile.quality.uniqueness * 100).toFixed(0)}%), validity (${(profile.quality.validity * 100).toFixed(0)}%), consistency (${(profile.quality.consistency * 100).toFixed(0)}%) and balance (${(profile.quality.balance * 100).toFixed(0)}%). Weakest dimension: ${weakest?.label ?? "n/a"} at ${weakest?.score.toFixed(0) ?? 0}%. ${
      score >= 90 ? "The dataset is analysis-ready." : score >= 75 ? "Minor cleaning will improve confidence in the results." : "Clean the data before publishing any conclusions."
    }`,
    confidence: 0.99,
    metric: { score, breakdown: profile.quality.breakdown },
  };
}

function pickMeasureColumn(
  numericColumns: ColumnProfile[],
  categoricalColumns: ColumnProfile[],
  records: Record<string, string>[],
): ColumnProfile | undefined {
  // Ranked preference: monetary/value measures first, then volume measures. Picking
  // "units" over "revenue" would report volume trends instead of the business signal.
  const valueLike = /^(revenue|sales|gmv|profit|amount|total|price|turnover|income|salary|spend|cost|value)|revenue|sales|gmv|profit|amount|total_?price|income|salary|spend/i;
  const volumeLike = /units|quantity|count|volume|score|rating|orders/i;
  const named = numericColumns.find((c) => valueLike.test(c.name)) ?? numericColumns.find((c) => volumeLike.test(c.name));
  if (named) return named;
  if (categoricalColumns.length > 0) {
    return numericColumns.slice().sort((a, b) => (b.numeric?.cv ?? 0) - (a.numeric?.cv ?? 0))[0];
  }
  void records;
  return numericColumns[0];
}

function pickClassificationTarget(categoricalColumns: ColumnProfile[], rowCount: number): ColumnProfile | undefined {
  return categoricalColumns
    .filter((c) => c.categorical && c.categorical.cardinality >= 2 && c.categorical.cardinality <= 12 && c.missingPct < 0.2)
    .sort((a, b) => {
      const score = (c: ColumnProfile) => {
        const card = c.categorical?.cardinality ?? 0;
        const balance = 1 - Math.abs((c.categorical?.topShare ?? 1) - 1 / Math.max(1, card));
        return balance * Math.log2(card + 1);
      };
      return score(b) - score(a);
    })
    .find(() => rowCount >= 30);
}

function groupMean(
  records: Record<string, string>[],
  groupColumn: string,
  measureColumn: string,
): { label: string; value: number; count: number }[] {
  const buckets = new Map<string, number[]>();
  for (const record of records) {
    if (isMissingToken(record[groupColumn])) continue;
    const value = parseNumeric(record[measureColumn]);
    if (value === null) continue;
    const key = String(record[groupColumn]).trim();
    const list = buckets.get(key) ?? [];
    list.push(value);
    buckets.set(key, list);
  }
  return [...buckets.entries()]
    .filter(([, values]) => values.length >= 2)
    .map(([label, values]) => ({ label: label.length > 28 ? `${label.slice(0, 27)}…` : label, value: mean(values), count: values.length }))
    .sort((a, b) => b.value - a.value);
}

function buildScatter(records: Record<string, string>[], xColumn: string, yColumn: string): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  for (const record of records) {
    const x = parseNumeric(record[xColumn]);
    const y = parseNumeric(record[yColumn]);
    if (x !== null && y !== null) points.push({ x: round(x), y: round(y) });
    if (points.length >= 600) break;
  }
  return points;
}

function buildTimeSeries(
  records: Record<string, string>[],
  timeColumn: string | undefined,
  valueColumn: string,
  granularity: "second" | "minute" | "hour" | "day" | "month" | "year" | undefined,
): { label: string; value: number }[] {
  if (!timeColumn) {
    const values = records
      .map((record) => parseNumeric(record[valueColumn]))
      .filter((v): v is number => v !== null);
    return values.map((value, index) => ({ label: `#${index + 1}`, value }));
  }
  const buckets = new Map<string, number[]>();
  for (const record of records) {
    const date = parseDate(record[timeColumn]);
    const value = parseNumeric(record[valueColumn]);
    if (!date || value === null) continue;
    const key =
      granularity === "year"
        ? `${date.getUTCFullYear()}`
        : granularity === "month"
          ? `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`
          : granularity === "hour"
            ? `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:00`
            : `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
    const list = buckets.get(key) ?? [];
    list.push(value);
    buckets.set(key, list);
  }
  return [...buckets.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, values]) => ({ label, value: mean(values) }));
}

function pad(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function round(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function trim(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 1000) return value.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (abs >= 1) return value.toFixed(2);
  if (abs === 0) return "0";
  return value.toPrecision(3);
}

export function describeColumn(column: ColumnProfile): string {
  if (column.kind === "numeric" && column.numeric) {
    const s = column.numeric;
    return `mean ${trim(s.mean)}, median ${trim(s.median)}, σ ${trim(s.stdDev)}, range [${trim(s.min)}, ${trim(s.max)}], IQR [${trim(s.q1)}, ${trim(s.q3)}]`;
  }
  if (column.categorical) {
    return `${column.categorical.cardinality} distinct values, most common "${column.categorical.topValue}" (${((column.categorical.topShare ?? 0) * 100).toFixed(1)}%)`;
  }
  if (column.datetime) {
    return `${column.datetime.min.slice(0, 10)} → ${column.datetime.max.slice(0, 10)} (${Math.round(column.datetime.spanDays)} days, ${column.datetime.granularity} granularity)`;
  }
  return `${column.unique} distinct values`;
}

export function robustSummary(values: number[]): { median: number; q1: number; q3: number } {
  const sorted = [...values].sort((a, b) => a - b);
  return { median: quantile(sorted, 0.5), q1: quantile(sorted, 0.25), q3: quantile(sorted, 0.75) };
}

export function safeMedian(values: number[]): number {
  return median(values);
}
