import { entropy, gini, mean } from "./stats";
import { mulberry32 } from "./forecast";
import type { ClassificationResult } from "./types";

/**
 * Naive Bayes classifier built from scratch.
 *
 * Numeric features  → Gaussian likelihood  P(xᵢ|c) = N(μ_{c,i}, σ_{c,i})
 * Categorical       → Laplace-smoothed multinomial  (count+1)/(n_c+|V|)
 * Posterior         → argmax_c  P(c)·Π P(xᵢ|c)   (computed in log space)
 *
 * Evaluation uses a seeded stratified 80/20 train-test split plus a majority-class
 * baseline, macro precision/recall/F1, balanced accuracy and a confusion matrix.
 * Feature importance is measured by leave-one-out accuracy drop (a cheap, honest
 * alternative to permutation importance).
 */

export interface ClassificationSample {
  rowIndex: number;
  target: string;
  numeric: Record<string, number | null>;
  categorical: Record<string, string | null>;
}

interface GaussianModel {
  mean: number;
  sd: number;
}

type Model = {
  classes: string[];
  priors: Record<string, number>;
  gaussian: Record<string, Record<string, GaussianModel>>;
  categorical: Record<string, Record<string, Record<string, number>>>;
  catVocab: Record<string, number>;
  numericFeatures: string[];
  categoricalFeatures: string[];
};

function fitModel(train: ClassificationSample[], numericFeatures: string[], categoricalFeatures: string[]): Model {
  const classes = [...new Set(train.map((s) => s.target))].sort();
  const grouped = new Map<string, ClassificationSample[]>();
  for (const s of train) {
    const list = grouped.get(s.target) ?? [];
    list.push(s);
    grouped.set(s.target, list);
  }

  const priors: Record<string, number> = {};
  const gaussian: Record<string, Record<string, GaussianModel>> = {};
  const categorical: Record<string, Record<string, Record<string, number>>> = {};
  const catVocab: Record<string, number> = {};

  for (const feature of categoricalFeatures) {
    catVocab[feature] = new Set(train.map((s) => s.categorical[feature] ?? "__missing__")).size;
  }

  for (const cls of classes) {
    const members = grouped.get(cls) ?? [];
    priors[cls] = (members.length + 1) / (train.length + classes.length);
    gaussian[cls] = {};
    for (const feature of numericFeatures) {
      const values = members.map((m) => m.numeric[feature]).filter((v): v is number => v !== null && Number.isFinite(v));
      const mu = values.length > 0 ? mean(values) : 0;
      const variance = values.length > 1 ? mean(values.map((v) => (v - mu) ** 2)) : 0;
      gaussian[cls][feature] = { mean: mu, sd: Math.sqrt(variance) || 1e-6 };
    }
    categorical[cls] = {};
    for (const feature of categoricalFeatures) {
      const counts: Record<string, number> = {};
      for (const m of members) {
        const value = m.categorical[feature] ?? "__missing__";
        counts[value] = (counts[value] ?? 0) + 1;
      }
      categorical[cls][feature] = counts;
    }
  }

  return { classes, priors, gaussian, categorical, catVocab, numericFeatures, categoricalFeatures };
}

function logLikelihood(model: Model, sample: ClassificationSample, cls: string): number {
  let ll = Math.log(model.priors[cls] ?? 1e-9);
  for (const feature of model.numericFeatures) {
    const value = sample.numeric[feature];
    if (value === null || !Number.isFinite(value)) continue;
    const { mean: mu, sd } = model.gaussian[cls][feature];
    ll += -0.5 * Math.log(2 * Math.PI * sd * sd) - ((value - mu) ** 2) / (2 * sd * sd);
  }
  for (const feature of model.categoricalFeatures) {
    const value = sample.categorical[feature] ?? "__missing__";
    const counts = model.categorical[cls][feature];
    const vocab = model.catVocab[feature] ?? 1;
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    ll += Math.log(((counts[value] ?? 0) + 1) / (total + vocab));
  }
  return ll;
}

export function predictSample(model: Model, sample: ClassificationSample): { label: string; probability: number; scores: Record<string, number> } {
  const scores: Record<string, number> = {};
  let best = model.classes[0] ?? "";
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const cls of model.classes) {
    const score = logLikelihood(model, sample, cls);
    scores[cls] = score;
    if (score > bestScore) {
      bestScore = score;
      best = cls;
    }
  }
  const maxScore = bestScore;
  const exps = model.classes.map((c) => Math.exp(Math.min(50, scores[c] - maxScore)));
  const totalExp = exps.reduce((a, b) => a + b, 0) || 1;
  const bestIndex = model.classes.indexOf(best);
  return { label: best, probability: exps[bestIndex] / totalExp, scores };
}

/** Stratified split keeps the class distribution identical in train and test. */
export function stratifiedSplit(samples: ClassificationSample[], testRatio = 0.2, seed = 42): { train: ClassificationSample[]; test: ClassificationSample[] } {
  const rand = mulberry32(seed);
  const byClass = new Map<string, ClassificationSample[]>();
  for (const s of samples) {
    const list = byClass.get(s.target) ?? [];
    list.push(s);
    byClass.set(s.target, list);
  }
  const train: ClassificationSample[] = [];
  const test: ClassificationSample[] = [];
  for (const [, list] of byClass) {
    const shuffled = [...list];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const splitAt = Math.max(1, Math.round(shuffled.length * (1 - testRatio)));
    train.push(...shuffled.slice(0, Math.min(splitAt, shuffled.length - 1)));
    test.push(...shuffled.slice(Math.min(splitAt, shuffled.length - 1)));
  }
  return { train, test };
}

export function runClassification(
  samples: ClassificationSample[],
  target: string,
  numericFeatures: string[],
  categoricalFeatures: string[],
  seed = 42,
): ClassificationResult {
  const usable = samples.filter((s) => s.target.length > 0);
  const classes = [...new Set(usable.map((s) => s.target))].sort();
  if (usable.length < 10 || classes.length < 2 || (numericFeatures.length + categoricalFeatures.length) === 0) {
    return emptyClassification(target, [...numericFeatures, ...categoricalFeatures]);
  }

  const { train, test } = stratifiedSplit(usable, 0.2, seed);
  const model = fitModel(train, numericFeatures, categoricalFeatures);

  const evaluate = (featureSubset: { numeric: string[]; categorical: string[] }) => {
    const m = fitModel(train, featureSubset.numeric, featureSubset.categorical);
    let correct = 0;
    for (const sample of test) {
      if (predictSample(m, sample).label === sample.target) correct += 1;
    }
    return test.length > 0 ? correct / test.length : 0;
  };

  const fullAccuracy = evaluate({ numeric: numericFeatures, categorical: categoricalFeatures });

  const confusion = new Map<string, number>();
  const predictions: ClassificationResult["predictions"] = [];
  const classStats = new Map<string, { tp: number; fp: number; fn: number; support: number }>();
  for (const cls of classes) classStats.set(cls, { tp: 0, fp: 0, fn: 0, support: 0 });

  let correct = 0;
  for (const sample of test.slice(0, 3000)) {
    const { label, probability } = predictSample(model, sample);
    const isCorrect = label === sample.target;
    if (isCorrect) correct += 1;
    const key = `${sample.target}→${label}`;
    confusion.set(key, (confusion.get(key) ?? 0) + 1);
    const stats = classStats.get(sample.target);
    if (stats) stats.support += 1;
    if (isCorrect) {
      const own = classStats.get(sample.target);
      if (own) own.tp += 1;
    } else {
      const actual = classStats.get(sample.target);
      const predicted = classStats.get(label);
      if (actual) actual.fn += 1;
      if (predicted) predicted.fp += 1;
    }
    predictions.push({ rowIndex: sample.rowIndex, actual: sample.target, predicted: label, probability, correct: isCorrect });
  }

  const perClass = classes.map((cls) => {
    const stats = classStats.get(cls) ?? { tp: 0, fp: 0, fn: 0, support: 0 };
    const precision = stats.tp + stats.fp === 0 ? 0 : stats.tp / (stats.tp + stats.fp);
    const recall = stats.tp + stats.fn === 0 ? 0 : stats.tp / (stats.tp + stats.fn);
    const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
    return { label: cls, support: stats.support, precision, recall, f1 };
  });

  const macro = (key: "precision" | "recall" | "f1") => (perClass.length === 0 ? 0 : mean(perClass.map((p) => p[key])));
  const accuracy = test.length > 0 ? correct / test.length : 0;
  const baseline = mean(classes.map((cls) => (usable.filter((s) => s.target === cls).length / usable.length) ** 2));
  const balanced = mean(perClass.map((p) => p.recall));

  const allFeatures = [...numericFeatures, ...categoricalFeatures];
  const featureImportance = allFeatures.map((feature) => {
    const reduced = evaluate({
      numeric: numericFeatures.filter((f) => f !== feature),
      categorical: categoricalFeatures.filter((f) => f !== feature),
    });
    return { feature, score: Math.max(0, fullAccuracy - reduced) };
  }).sort((a, b) => b.score - a.score);

  const prior: Record<string, number> = {};
  for (const cls of classes) prior[cls] = usable.filter((s) => s.target === cls).length / usable.length;

  return {
    target,
    features: allFeatures,
    algorithm: "Naive Bayes (Gaussian likelihood for numeric features, Laplace-smoothed multinomial for categorical features)",
    trainSize: train.length,
    testSize: test.length,
    accuracy,
    precision: macro("precision"),
    recall: macro("recall"),
    f1: macro("f1"),
    balancedAccuracy: balanced,
    baselineAccuracy: baseline,
    classes,
    confusionMatrix: classes.flatMap((actual) => classes.map((predicted) => ({ actual, predicted, count: confusion.get(`${actual}→${predicted}`) ?? 0 }))),
    perClass,
    featureImportance,
    predictions: predictions.slice(0, 400),
    prior,
  };
}

/**
 * Information gain of each candidate feature with respect to the target.
 * IG(T, A) = H(T) − Σ_v |T_v|/|T| · H(T_v) — the split criterion of ID3/C4.5.
 * Used by the insight engine to name the "most important variables".
 */
export function informationGainRanking(
  rows: { target: string; values: Record<string, string> }[],
  candidateFeatures: string[],
): { feature: string; gain: number; giniGain: number }[] {
  if (rows.length === 0) return [];
  const targetCounts = countBy(rows.map((r) => r.target));
  const baseEntropy = entropy(Object.values(targetCounts));
  const baseGini = gini(Object.values(targetCounts));

  return candidateFeatures
    .map((feature) => {
      const groups = new Map<string, string[]>();
      for (const row of rows) {
        const key = row.values[feature] ?? "__missing__";
        const list = groups.get(key) ?? [];
        list.push(row.target);
        groups.set(key, list);
      }
      let weightedEntropy = 0;
      let weightedGini = 0;
      for (const [, targets] of groups) {
        const weight = targets.length / rows.length;
        weightedEntropy += weight * entropy(Object.values(countBy(targets)));
        weightedGini += weight * gini(Object.values(countBy(targets)));
      }
      return { feature, gain: baseEntropy - weightedEntropy, giniGain: baseGini - weightedGini };
    })
    .sort((a, b) => b.gain - a.gain);
}

export function countBy(values: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of values) out[v] = (out[v] ?? 0) + 1;
  return out;
}

function emptyClassification(target: string, features: string[]): ClassificationResult {
  return {
    target,
    features,
    algorithm: "Naive Bayes",
    trainSize: 0,
    testSize: 0,
    accuracy: 0,
    precision: 0,
    recall: 0,
    f1: 0,
    balancedAccuracy: 0,
    baselineAccuracy: 0,
    classes: [],
    confusionMatrix: [],
    perClass: [],
    featureImportance: [],
    predictions: [],
    prior: {},
  };
}
