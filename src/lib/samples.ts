import { mulberry32 } from "./analytics/forecast";

/**
 * Procedurally generated demonstration datasets.
 *
 * They exist so that a reviewer can exercise every module (cleaning, EDA,
 * regression, clustering, classification, forecasting) without hunting for a
 * file first. Each generator is seeded, therefore reproducible, and each one
 * deliberately injects realistic dirt — missing cells, duplicate rows, outliers,
 * inconsistent casing — so the cleaning module has something genuine to find.
 */

export interface SampleDataset {
  key: string;
  name: string;
  description: string;
  headers: string[];
  rows: string[][];
  tags: string[];
  highlight: string;
}

function gaussian(rand: () => number, meanValue: number, sd: number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rand();
  while (v === 0) v = rand();
  return meanValue + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function pick<T>(rand: () => number, options: T[]): T {
  return options[Math.floor(rand() * options.length)];
}

function money(value: number): string {
  return value.toFixed(2);
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ retail */
function retailSales(count: number, seed: number): SampleDataset {
  const rand = mulberry32(seed);
  const regions = ["North", "South", "East", "West", "Central"];
  const categories = ["Electronics", "Apparel", "Grocery", "Furniture", "Beauty"];
  const products = ["Laptop", "Headphones", "T-Shirt", "Jeans", "Rice 5kg", "Sofa", "Serum", "Desk Lamp", "Smart Watch", "Sneakers"];
  const payments = ["Card", "Cash", "UPI", "Net Banking"];
  const headers = ["order_date", "region", "category", "product", "payment_method", "units", "unit_price", "discount_pct", "revenue", "customer_rating", "delivery_days"];
  const rows: string[][] = [];
  const start = new Date("2023-01-01T00:00:00Z").getTime();

  for (let i = 0; i < count; i += 1) {
    const dayOffset = Math.floor((i / count) * 700) + Math.floor(rand() * 3);
    const date = new Date(start + dayOffset * 86400000);
    const region = pick(rand, regions);
    const category = pick(rand, categories);
    const product = pick(rand, products);
    const seasonality = 1 + 0.25 * Math.sin((dayOffset / 365) * 2 * Math.PI);
    const growth = 1 + (dayOffset / 700) * 0.35;
    const units = Math.max(1, Math.round(gaussian(rand, 6 * seasonality, 3)));
    const basePrice = category === "Electronics" ? 420 : category === "Furniture" ? 260 : category === "Apparel" ? 48 : category === "Beauty" ? 32 : 24;
    const unitPrice = Math.max(5, gaussian(rand, basePrice * growth, basePrice * 0.18));
    const discount = Math.max(0, Math.min(45, gaussian(rand, 10, 7)));
    const revenue = units * unitPrice * (1 - discount / 100);
    const rating = Math.max(1, Math.min(5, gaussian(rand, region === "North" ? 4.3 : 3.8, 0.55)));
    const delivery = Math.max(1, Math.round(gaussian(rand, region === "Central" ? 2 : 4.5 - discount * 0.03, 1.4)));

    const row = [
      isoDate(date),
      region,
      category,
      product,
      pick(rand, payments),
      String(units),
      money(unitPrice),
      discount.toFixed(0),
      money(revenue),
      rating.toFixed(1),
      String(delivery),
    ];
    rows.push(row);
  }

  return dirty(rows, rand, headers, {
    key: "retail-sales",
    name: "Retail Sales Transactions (2023–2024)",
    description:
      "700 days of multi-region retail orders with seasonality, promotional discounts, delivery performance and customer ratings. Built-in correlations let you test regression, clustering and forecasting immediately.",
    tags: ["time series", "regression", "clustering", "forecasting"],
    highlight: "Revenue trends upward with a seasonal wave; discount drives delivery speed.",
  });
}

/* --------------------------------------------------------------- students */
function studentPerformance(count: number, seed: number): SampleDataset {
  const rand = mulberry32(seed);
  const headers = ["student_id", "study_hours_week", "attendance_pct", "sleep_hours", "previous_score", "assignment_avg", "extra_curricular", "parental_education", "internet_access", "final_score", "result"];
  const rows: string[][] = [];
  const education = ["High School", "Diploma", "Bachelor", "Master", "PhD"];

  for (let i = 0; i < count; i += 1) {
    const study = Math.max(0, gaussian(rand, 18, 8));
    const attendance = Math.max(35, Math.min(100, gaussian(rand, 78, 12)));
    const sleep = Math.max(3, Math.min(11, gaussian(rand, 7, 1.2)));
    const previous = Math.max(20, Math.min(100, gaussian(rand, 62, 15)));
    const assignment = Math.max(20, Math.min(100, gaussian(rand, 0.4 * previous + 0.5 * attendance * 0.6 + 5, 10)));
    const extra = rand() > 0.55 ? "Yes" : "No";
    const parentEdu = pick(rand, education);
    const internet = rand() > 0.12 ? "Yes" : "No";
    const bonus = parentEdu === "PhD" ? 6 : parentEdu === "Master" ? 4 : parentEdu === "Bachelor" ? 2 : 0;
    let final = 0.34 * study + 0.3 * attendance + 0.22 * assignment + 0.14 * previous + bonus + gaussian(rand, 0, 6);
    final = Math.max(15, Math.min(100, final));
    const result = final >= 75 ? "Distinction" : final >= 60 ? "First Class" : final >= 50 ? "Pass" : "Fail";
    rows.push([
      `STU${String(1000 + i)}`,
      study.toFixed(1),
      attendance.toFixed(0),
      sleep.toFixed(1),
      previous.toFixed(0),
      assignment.toFixed(1),
      extra,
      parentEdu,
      internet,
      final.toFixed(1),
      result,
    ]);
  }

  return dirty(rows, rand, headers, {
    key: "student-performance",
    name: "Student Performance & Outcome Prediction",
    description:
      "Study habits, attendance and background variables mapped to a final score and a pass/fail outcome class. Ideal for demonstrating Naive-Bayes classification and information-gain feature ranking.",
    tags: ["classification", "correlation", "regression"],
    highlight: "Study hours and attendance explain most of the variance in final_score.",
  });
}

/* ---------------------------------------------------------------- housing */
function housingMarket(count: number, seed: number): SampleDataset {
  const rand = mulberry32(seed);
  const headers = ["property_id", "city", "locality_tier", "area_sqft", "bedrooms", "bathrooms", "age_years", "distance_to_center_km", "parking", "furnishing", "price"];
  const rows: string[][] = [];
  const cities = ["Mumbai", "Pune", "Bengaluru", "Hyderabad", "Chennai"];
  const tiers = ["Tier-1", "Tier-2", "Tier-3"];
  const furnishing = ["Unfurnished", "Semi-Furnished", "Fully-Furnished"];

  for (let i = 0; i < count; i += 1) {
    const city = pick(rand, cities);
    const cityFactor = city === "Mumbai" ? 1.85 : city === "Bengaluru" ? 1.35 : city === "Pune" ? 1.1 : city === "Hyderabad" ? 1.05 : 0.95;
    const tier = pick(rand, tiers);
    const tierFactor = tier === "Tier-1" ? 1.4 : tier === "Tier-2" ? 1.05 : 0.8;
    const area = Math.max(320, gaussian(rand, 1250, 420));
    const bedrooms = Math.max(1, Math.min(6, Math.round(area / 420)));
    const bathrooms = Math.max(1, bedrooms - (rand() > 0.6 ? 1 : 0));
    const age = Math.max(0, Math.round(gaussian(rand, 9, 7)));
    const distance = Math.max(0.4, gaussian(rand, 11, 6));
    const parking = rand() > 0.25 ? "Yes" : "No";
    const furnish = pick(rand, furnishing);
    const furnishFactor = furnish === "Fully-Furnished" ? 1.12 : furnish === "Semi-Furnished" ? 1.04 : 1;
    let price = area * 3200 * cityFactor * tierFactor * furnishFactor * (1 - age * 0.011) * (1 - distance * 0.012);
    price = Math.max(250000, price + gaussian(rand, 0, price * 0.07));
    rows.push([
      `PROP${String(20000 + i)}`,
      city,
      tier,
      area.toFixed(0),
      String(bedrooms),
      String(bathrooms),
      String(age),
      distance.toFixed(1),
      parking,
      furnish,
      price.toFixed(0),
    ]);
  }

  return dirty(rows, rand, headers, {
    key: "housing-market",
    name: "Urban Housing Market Listings",
    description:
      "Property listings with location, size, age and amenity attributes against sale price. Supports multiple regression, k-means segmentation and outlier auditing.",
    tags: ["multiple regression", "clustering", "outliers"],
    highlight: "Area and city tier dominate price; a handful of luxury listings are genuine outliers.",
  });
}

/**
 * Injects realistic defects so the cleaning + insight modules have work to do:
 * missing tokens, inconsistent casing, whitespace, duplicate rows and outliers.
 */
function dirty(rows: string[][], rand: () => number, headers: string[], meta: Omit<SampleDataset, "rows" | "headers">): SampleDataset {
  const output = rows.map((row) => row.slice());
  const numericColumns = headers.map((_, i) => i).filter((i) => output.slice(0, 40).every((row) => row[i] !== undefined && /^-?\d+(\.\d+)?$/.test(row[i])));
  const missingTokens = ["", "NA", "N/A", "null", "-"];

  // missing values (≈3 % of cells in a random subset of columns)
  const targetColumns = headers.map((_, i) => i).filter((i) => rand() > 0.45);
  for (const row of output) {
    for (const columnIndex of targetColumns) {
      if (rand() < 0.03) row[columnIndex] = pick(rand, missingTokens);
    }
  }

  // whitespace + casing drift on the first categorical-looking column
  const textColumns = headers.map((_, i) => i).filter((i) => !numericColumns.includes(i));
  // Drift is limited to the first two text columns and never to the final one, which is
  // conventionally the class label — corrupting a target would make the classification
  // demo meaningless rather than instructive.
  const driftColumns = textColumns.slice(0, Math.max(1, Math.min(2, textColumns.length - 1)));
  for (let i = 0; i < output.length; i += 1) {
    const row = output[i];
    for (const columnIndex of driftColumns) {
      if (rand() < 0.02) row[columnIndex] = ` ${row[columnIndex]}`;
      else if (rand() < 0.02) row[columnIndex] = String(row[columnIndex]).toUpperCase();
    }
  }

  // Outliers on numeric columns, skipped for bounded scales (ratings, counts) where a
  // 3x spike would be physically impossible rather than merely unusual.
  for (const columnIndex of numericColumns.slice(0, 4)) {
    const values = output.map((row) => Number(row[columnIndex])).filter((v) => Number.isFinite(v));
    if (values.length === 0) continue;
    const sorted = [...values].sort((a, b) => a - b);
    const high = sorted[Math.floor(sorted.length * 0.995)];
    if (!(high > 50)) continue;
    for (let i = 0; i < output.length; i += 1) {
      if (rand() < 0.006) {
        output[i][columnIndex] = (high * (2.4 + rand())).toFixed(2);
      }
    }
  }

  // duplicate rows
  const duplicateCount = Math.max(3, Math.floor(output.length * 0.012));
  for (let i = 0; i < duplicateCount; i += 1) {
    const source = output[Math.floor(rand() * output.length)];
    if (source) output.push(source.slice());
  }

  return { ...meta, headers, rows: output };
}

export const SAMPLE_GENERATORS: Record<string, (count: number, seed: number) => SampleDataset> = {
  "retail-sales": retailSales,
  "student-performance": studentPerformance,
  "housing-market": housingMarket,
};

export const SAMPLE_CATALOGUE = [
  { key: "retail-sales", label: "Retail Sales Transactions", rows: 900, blurb: "Time-series revenue, discounts and ratings across five regions.", fit: "Forecasting · Regression · Clustering" },
  { key: "student-performance", label: "Student Performance", rows: 600, blurb: "Study habits mapped to scores and pass/fail outcome classes.", fit: "Classification · Correlation" },
  { key: "housing-market", label: "Urban Housing Listings", rows: 700, blurb: "Property attributes against sale price with luxury outliers.", fit: "Multiple Regression · Outliers" },
];

export function buildSample(key: string, rowCount?: number): SampleDataset {
  const generator = SAMPLE_GENERATORS[key];
  if (!generator) throw new Error(`Unknown sample dataset "${key}".`);
  const catalogue = SAMPLE_CATALOGUE.find((s) => s.key === key);
  return generator(rowCount ?? catalogue?.rows ?? 500, 20260101);
}
