"use client";

import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import type { ReactNode } from "react";
import { cn } from "./ui";

export const CHART_COLORS = ["#2fe0c0", "#6ea8fe", "#f5a524", "#ff6b7a", "#a3e635", "#b39ddb", "#4fd1ff", "#ff9f6e", "#7ce0a6", "#e879f9"];

const AXIS = { stroke: "#5f7291", fontSize: 11, fontFamily: "IBM Plex Mono, monospace" } as const;
const GRID = "#182439";

export function ChartFrame({ title, subtitle, children, height = 260, action, note }: { title: string; subtitle?: string; children: ReactNode; height?: number; action?: ReactNode; note?: string }) {
  return (
    <div className="surface-flat flex flex-col p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="heading truncate text-[13px] font-semibold text-mist-50">{title}</p>
          {subtitle ? <p className="mt-0.5 text-[11px] leading-relaxed text-mist-400">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      <div style={{ height }} className="w-full">
        {children}
      </div>
      {note ? <p className="mt-2 text-[10.5px] leading-relaxed text-mist-500">{note}</p> : null}
    </div>
  );
}

function ChartTooltip({ active, payload, label, formatter }: { active?: boolean; payload?: { name?: string; value?: number | string; color?: string; payload?: Record<string, unknown> }[]; label?: string | number; formatter?: (value: number) => string }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-line bg-ink-900/96 px-3 py-2 text-[11px] shadow-xl backdrop-blur">
      {label !== undefined ? <p className="mb-1 font-semibold text-mist-100">{String(label)}</p> : null}
      {payload.map((entry, index) => (
        <p key={index} className="flex items-center gap-2 text-mist-300">
          <span className="h-2 w-2 rounded-full" style={{ background: entry.color ?? CHART_COLORS[index % CHART_COLORS.length] }} />
          <span className="capitalize">{entry.name}</span>
          <span className="num ml-auto font-semibold text-mist-50">{typeof entry.value === "number" ? (formatter ? formatter(entry.value) : formatValue(entry.value)) : String(entry.value ?? "")}</span>
        </p>
      ))}
    </div>
  );
}

export function formatValue(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${(value / 1000).toFixed(1)}k`;
  if (abs >= 100) return value.toFixed(0);
  if (abs >= 1) return value.toFixed(2);
  if (abs === 0) return "0";
  return value.toPrecision(2);
}

/* ------------------------------------------------------------- histogram */

export function HistogramChart({ bins, mean, median }: { bins: { label: string; count: number; density: number; binStart: number; binEnd: number }[]; mean?: number; median?: number }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={bins} margin={{ top: 6, right: 8, bottom: 4, left: -18 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} interval="preserveStartEnd" minTickGap={18} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(47,224,192,0.07)" }} />
        <Bar dataKey="count" name="frequency" radius={[3, 3, 0, 0]}>
          {bins.map((_, index) => (
            <Cell key={index} fill={CHART_COLORS[0]} fillOpacity={0.42 + 0.58 * (bins[index].count / Math.max(1, Math.max(...bins.map((b) => b.count))))} />
          ))}
        </Bar>
        {typeof mean === "number" && Number.isFinite(mean) ? <ReferenceLine x={nearestLabel(bins, mean)} stroke="#f5a524" strokeDasharray="4 3" label={{ value: "μ", fill: "#f5a524", fontSize: 10, position: "top" }} /> : null}
        {typeof median === "number" && Number.isFinite(median) ? <ReferenceLine x={nearestLabel(bins, median)} stroke="#6ea8fe" strokeDasharray="4 3" label={{ value: "M", fill: "#6ea8fe", fontSize: 10, position: "top" }} /> : null}
      </BarChart>
    </ResponsiveContainer>
  );
}

function nearestLabel(bins: { label: string; binStart: number; binEnd: number }[], value: number): string {
  const bin = bins.find((b) => value >= b.binStart && value <= b.binEnd) ?? bins[bins.length - 1];
  return bin?.label ?? "";
}

/* ------------------------------------------------------------ categories */

export function CategoryBarChart({ data, color = CHART_COLORS[0], horizontal }: { data: { name: string; value: number }[]; color?: string; horizontal?: boolean }) {
  if (horizontal) {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
          <CartesianGrid stroke={GRID} horizontal={false} />
          <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={formatValue} />
          <YAxis type="category" dataKey="name" tick={{ ...AXIS, fontSize: 10 }} width={110} tickLine={false} axisLine={{ stroke: GRID }} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
          <Bar dataKey="value" fill={color} radius={[0, 4, 4, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 6, right: 8, bottom: 4, left: -14 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="name" tick={{ ...AXIS, fontSize: 10 }} tickLine={false} axisLine={{ stroke: GRID }} interval={0} angle={data.length > 6 ? -22 : 0} textAnchor={data.length > 6 ? "end" : "middle"} height={data.length > 6 ? 54 : 28} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={formatValue} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
        <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={46}>
          {data.map((_, index) => (
            <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SharePieChart({ data, donut = true }: { data: { name: string; value: number }[]; donut?: boolean }) {
  const total = data.reduce((acc, d) => acc + d.value, 0);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={donut ? "52%" : 0} outerRadius="80%" paddingAngle={donut ? 2 : 0} stroke="#0b1220" strokeWidth={2}>
          {data.map((_, index) => (
            <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
          ))}
        </Pie>
        <Tooltip content={<ChartTooltip formatter={(v) => `${formatValue(v)} (${total > 0 ? ((v / total) * 100).toFixed(1) : 0}%)`} />} />
        <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, color: "#9db0c9" }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

/* ----------------------------------------------------------------- trend */

export interface TrendPoint {
  label: string;
  actual?: number;
  fitted?: number;
  predicted?: number;
  lower?: number;
  upper?: number;
}

export function TrendChart({ data, showForecast }: { data: TrendPoint[]; showForecast?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 6, right: 10, bottom: 4, left: -12 }}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHART_COLORS[0]} stopOpacity={0.32} />
            <stop offset="100%" stopColor={CHART_COLORS[0]} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="label" tick={{ ...AXIS, fontSize: 10 }} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={26} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={formatValue} domain={["auto", "auto"]} />
        <Tooltip content={<ChartTooltip />} />
        {showForecast ? <Area type="monotone" dataKey="upper" stroke="none" fill={CHART_COLORS[2]} fillOpacity={0.14} name="upper bound" /> : null}
        {showForecast ? <Area type="monotone" dataKey="lower" stroke="none" fill="#0b1220" fillOpacity={1} name="lower bound" /> : null}
        <Area type="monotone" dataKey="actual" stroke={CHART_COLORS[0]} strokeWidth={2} fill="url(#trendFill)" name="actual" dot={false} />
        {data.some((d) => d.fitted !== undefined) ? <Line type="monotone" dataKey="fitted" stroke={CHART_COLORS[1]} strokeWidth={1.4} strokeDasharray="4 3" dot={false} name="fitted" /> : null}
        {showForecast ? <Line type="monotone" dataKey="predicted" stroke={CHART_COLORS[2]} strokeWidth={2} strokeDasharray="6 3" dot={{ r: 2.5, fill: CHART_COLORS[2] }} name="forecast" /> : null}
        <Legend iconType="plainline" iconSize={14} wrapperStyle={{ fontSize: 11, color: "#9db0c9" }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function MultiLineChart({ data, keys }: { data: Record<string, string | number>[]; keys: { key: string; label: string }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 6, right: 10, bottom: 4, left: -12 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="label" tick={{ ...AXIS, fontSize: 10 }} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={24} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={formatValue} />
        <Tooltip content={<ChartTooltip />} />
        {keys.map((entry, index) => (
          <Line key={entry.key} type="monotone" dataKey={entry.key} name={entry.label} stroke={CHART_COLORS[index % CHART_COLORS.length]} strokeWidth={1.8} dot={false} />
        ))}
        <Legend iconType="plainline" iconSize={14} wrapperStyle={{ fontSize: 11, color: "#9db0c9" }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/* --------------------------------------------------------------- scatter */

export function ScatterFitChart({ points, line, xLabel, yLabel }: { points: { x: number; y: number }[]; line?: { x: number; predicted: number }[]; xLabel: string; yLabel: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ScatterChart margin={{ top: 8, right: 12, bottom: 12, left: -8 }}>
        <CartesianGrid stroke={GRID} />
        <XAxis type="number" dataKey="x" name={xLabel} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} tickFormatter={formatValue} label={{ value: xLabel, position: "insideBottom", offset: -6, fill: "#7b8fae", fontSize: 11 }} />
        <YAxis type="number" dataKey="y" name={yLabel} tick={AXIS} tickLine={false} axisLine={false} tickFormatter={formatValue} width={54} />
        <ZAxis range={[16, 16]} />
        <Tooltip content={<ChartTooltip />} cursor={{ strokeDasharray: "3 3", stroke: "#2fe0c0" }} />
        <Scatter name={yLabel} data={points} fill={CHART_COLORS[1]} fillOpacity={0.55} />
        {line && line.length > 0 ? <Scatter name="fit" data={line.map((p) => ({ x: p.x, y: p.predicted }))} fill={CHART_COLORS[2]} line={{ stroke: CHART_COLORS[2], strokeWidth: 2 }} shape={() => <g />} legendType="line" /> : null}
      </ScatterChart>
    </ResponsiveContainer>
  );
}

export function ClusterScatter({ points }: { points: { x: number; y: number; cluster: number; label: string }[] }) {
  const grouped = new Map<number, { x: number; y: number; label: string }[]>();
  for (const point of points) {
    const list = grouped.get(point.cluster) ?? [];
    list.push({ x: point.x, y: point.y, label: point.label });
    grouped.set(point.cluster, list);
  }
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ScatterChart margin={{ top: 8, right: 12, bottom: 10, left: -8 }}>
        <CartesianGrid stroke={GRID} />
        <XAxis type="number" dataKey="x" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} tickFormatter={(v) => Number(v).toFixed(1)} name="PC1" />
        <YAxis type="number" dataKey="y" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v) => Number(v).toFixed(1)} width={46} name="PC2" />
        <ZAxis range={[22, 22]} />
        <Tooltip content={<ChartTooltip />} cursor={{ strokeDasharray: "3 3" }} />
        {[...grouped.entries()].map(([cluster, data]) => (
          <Scatter key={cluster} name={`Cluster ${cluster + 1}`} data={data} fill={CHART_COLORS[cluster % CHART_COLORS.length]} fillOpacity={0.72} />
        ))}
        <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, color: "#9db0c9" }} />
      </ScatterChart>
    </ResponsiveContainer>
  );
}

export function ElbowChart({ data }: { data: { k: number; inertia: number; silhouette: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 8, right: 6, bottom: 4, left: -16 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="k" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} label={{ value: "k clusters", position: "insideBottom", offset: -2, fill: "#7b8fae", fontSize: 10 }} />
        <YAxis yAxisId="left" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={formatValue} />
        <YAxis yAxisId="right" orientation="right" tick={AXIS} tickLine={false} axisLine={false} domain={[-1, 1]} width={38} />
        <Tooltip content={<ChartTooltip />} />
        <Line yAxisId="left" type="monotone" dataKey="inertia" name="inertia (SSW)" stroke={CHART_COLORS[0]} strokeWidth={2} dot={{ r: 2.5 }} />
        <Line yAxisId="right" type="monotone" dataKey="silhouette" name="silhouette" stroke={CHART_COLORS[2]} strokeWidth={2} strokeDasharray="5 3" dot={{ r: 2.5 }} />
        <Legend iconType="plainline" iconSize={14} wrapperStyle={{ fontSize: 11, color: "#9db0c9" }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/* -------------------------------------------------------------- heatmap */

export function CorrelationHeatmap({ columns, matrix, onSelect }: { columns: string[]; matrix: number[][]; onSelect?: (x: string, y: string) => void }) {
  const size = columns.length;
  if (size === 0) return null;
  const cell = size > 10 ? 34 : 46;
  const labelWidth = Math.min(150, 22 + Math.max(...columns.map((c) => c.length)) * 6);

  return (
    <div className="overflow-auto pb-1">
      <div style={{ width: labelWidth + size * cell }} className="min-w-full">
        <div className="flex">
          <div style={{ width: labelWidth }} />
          {columns.map((column) => (
            <div key={column} style={{ width: cell }} className="truncate pb-1 text-center text-[9.5px] leading-tight text-mist-400" title={column}>
              <span className="block -rotate-45 origin-bottom-left translate-x-3 whitespace-nowrap">{column.slice(0, 16)}</span>
            </div>
          ))}
        </div>
        <div className="mt-8">
          {columns.map((rowName, rowIndex) => (
            <div key={rowName} className="flex items-center">
              <div style={{ width: labelWidth }} className="truncate pr-2 text-right text-[10px] text-mist-300" title={rowName}>
                {rowName.slice(0, 22)}
              </div>
              {columns.map((_, colIndex) => {
                const value = matrix[rowIndex]?.[colIndex] ?? 0;
                const isSelf = rowIndex === colIndex;
                return (
                  <button
                    key={colIndex}
                    type="button"
                    onClick={() => onSelect?.(columns[colIndex], rowName)}
                    title={`${rowName} × ${columns[colIndex]} → r = ${value.toFixed(3)}`}
                    style={{ width: cell, height: cell - 8, background: heatColor(value), opacity: isSelf ? 0.55 : 1 }}
                    className="num grid place-items-center border border-ink-900 text-[9.5px] font-medium transition-transform hover:scale-[1.08]"
                  >
                    {value.toFixed(2).replace("0.", ".").replace("-0.", "-.")}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2 pl-2 text-[10px] text-mist-400">
          <span>−1</span>
          <span className="h-2 w-40 rounded-full" style={{ background: "linear-gradient(90deg,#ff6b7a,#2a2f45,#2fe0c0)" }} />
          <span>+1</span>
          <span className="ml-2 text-mist-500">Pearson r · click a cell to scatter the pair</span>
        </div>
      </div>
    </div>
  );
}

function heatColor(value: number): string {
  const clamped = Math.max(-1, Math.min(1, value));
  if (clamped >= 0) {
    const t = clamped;
    return `rgba(${Math.round(47 + (255 - 47) * 0 * t)}, ${Math.round(60 + (224 - 60) * t)}, ${Math.round(90 + (192 - 90) * t)}, ${0.18 + 0.72 * t})`;
  }
  const t = -clamped;
  return `rgba(${Math.round(255 * t + 40 * (1 - t))}, ${Math.round(70 * t + 60 * (1 - t))}, ${Math.round(90 * t + 90 * (1 - t))}, ${0.18 + 0.72 * t})`;
}

/* -------------------------------------------------------------- box plot */

export function BoxPlot({ stats, label }: { stats: { min: number; q1: number; median: number; q3: number; max: number; outliers: number[]; lowerFence: number; upperFence: number }; label: string }) {
  const width = 620;
  const height = 96;
  const pad = 34;
  const all = [stats.min, stats.max, stats.lowerFence, stats.upperFence, ...stats.outliers];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || 1;
  const scale = (value: number) => pad + ((value - lo) / span) * (width - pad * 2);
  const mid = height / 2;
  const boxTop = mid - 18;

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-24 w-full min-w-[520px]" role="img" aria-label={`Box plot of ${label}`}>
        <line x1={pad} y1={mid} x2={width - pad} y2={mid} stroke="#1e2b42" strokeWidth={1} />
        <line x1={scale(stats.lowerFence)} y1={mid - 9} x2={scale(stats.lowerFence)} y2={mid + 9} stroke="#6ea8fe" strokeWidth={1.4} strokeDasharray="3 2" />
        <line x1={scale(stats.upperFence)} y1={mid - 9} x2={scale(stats.upperFence)} y2={mid + 9} stroke="#6ea8fe" strokeWidth={1.4} strokeDasharray="3 2" />
        <line x1={scale(stats.min)} y1={mid} x2={scale(stats.q1)} y2={mid} stroke="#9db0c9" strokeWidth={1.4} />
        <line x1={scale(stats.q3)} y1={mid} x2={scale(stats.max)} y2={mid} stroke="#9db0c9" strokeWidth={1.4} />
        <rect x={scale(stats.q1)} y={boxTop} width={Math.max(2, scale(stats.q3) - scale(stats.q1))} height={36} rx={4} fill="rgba(47,224,192,0.18)" stroke="#2fe0c0" strokeWidth={1.4} />
        <line x1={scale(stats.median)} y1={boxTop} x2={scale(stats.median)} y2={boxTop + 36} stroke="#f5a524" strokeWidth={2.2} />
        {stats.outliers.slice(0, 60).map((value, index) => (
          <circle key={index} cx={scale(value)} cy={mid} r={2.6} fill="#ff6b7a" fillOpacity={0.75} />
        ))}
        <text x={scale(stats.q1)} y={boxTop - 6} fill="#7b8fae" fontSize={9} textAnchor="middle" fontFamily="IBM Plex Mono, monospace">Q1 {formatValue(stats.q1)}</text>
        <text x={scale(stats.median)} y={boxTop + 50} fill="#f5a524" fontSize={9} textAnchor="middle" fontFamily="IBM Plex Mono, monospace">med {formatValue(stats.median)}</text>
        <text x={scale(stats.q3)} y={boxTop - 6} fill="#7b8fae" fontSize={9} textAnchor="middle" fontFamily="IBM Plex Mono, monospace">Q3 {formatValue(stats.q3)}</text>
      </svg>
    </div>
  );
}

/* ------------------------------------------------------ quality / gauges */

export function QualityBars({ breakdown }: { breakdown: { label: string; score: number; detail: string }[] }) {
  return (
    <div className="grid gap-2.5">
      {breakdown.map((item) => {
        const tone = item.score >= 90 ? "bg-signal" : item.score >= 70 ? "bg-sky" : item.score >= 50 ? "bg-amber" : "bg-rose";
        return (
          <div key={item.label}>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-medium text-mist-200">{item.label}</span>
              <span className="num text-[11px] text-mist-400">{item.score.toFixed(1)}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/7">
              <div className={cn("h-full rounded-full transition-[width] duration-700", tone)} style={{ width: `${Math.max(2, item.score)}%` }} />
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-mist-500">{item.detail}</p>
          </div>
        );
      })}
    </div>
  );
}

export function Gauge({ value, label, size = 132 }: { value: number; label: string; size?: number }) {
  const radius = size / 2 - 12;
  const circumference = Math.PI * radius;
  const pct = Math.max(0, Math.min(100, value)) / 100;
  const color = value >= 90 ? "#2fe0c0" : value >= 75 ? "#6ea8fe" : value >= 55 ? "#f5a524" : "#ff6b7a";
  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size / 2 + 22} viewBox={`0 0 ${size} ${size / 2 + 22}`} role="img" aria-label={`${label}: ${value.toFixed(1)} out of 100`}>
        <path d={`M 12 ${size / 2} A ${radius} ${radius} 0 0 1 ${size - 12} ${size / 2}`} fill="none" stroke="#182439" strokeWidth={11} strokeLinecap="round" />
        <path
          d={`M 12 ${size / 2} A ${radius} ${radius} 0 0 1 ${size - 12} ${size / 2}`}
          fill="none"
          stroke={color}
          strokeWidth={11}
          strokeLinecap="round"
          strokeDasharray={`${circumference * pct} ${circumference}`}
          style={{ transition: "stroke-dasharray 900ms cubic-bezier(0.22,1,0.36,1)" }}
        />
        <text x={size / 2} y={size / 2 - 6} textAnchor="middle" className="num" fill="#f1f6fd" fontSize={26} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
          {value.toFixed(0)}
        </text>
        <text x={size / 2} y={size / 2 + 14} textAnchor="middle" fill="#7b8fae" fontSize={10}>
          {label}
        </text>
      </svg>
    </div>
  );
}

/* ------------------------------------------------------ confusion matrix */

export function ConfusionGrid({ cells, classes }: { cells: { actual: string; predicted: string; count: number }[]; classes: string[] }) {
  const max = Math.max(1, ...cells.map((c) => c.count));
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-1 text-[11px]">
        <thead>
          <tr>
            <th className="p-1 text-left text-[10px] font-medium uppercase tracking-wider text-mist-500">actual ↓ / pred →</th>
            {classes.map((cls) => (
              <th key={cls} className="max-w-[92px] truncate p-1 text-center font-medium text-mist-300" title={cls}>{cls}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {classes.map((actual) => (
            <tr key={actual}>
              <td className="max-w-[110px] truncate pr-2 text-right font-medium text-mist-300" title={actual}>{actual}</td>
              {classes.map((predicted) => {
                const cell = cells.find((c) => c.actual === actual && c.predicted === predicted);
                const value = cell?.count ?? 0;
                const diagonal = actual === predicted;
                return (
                  <td key={predicted} className="num p-0">
                    <div
                      className="grid h-9 place-items-center rounded border font-medium"
                      style={{
                        background: diagonal ? `rgba(47,224,192,${0.12 + 0.5 * (value / max)})` : `rgba(255,107,122,${0.06 + 0.4 * (value / max)})`,
                        borderColor: diagonal ? "rgba(47,224,192,0.35)" : "rgba(255,107,122,0.22)",
                        color: value === 0 ? "#5f7291" : "#f1f6fd",
                      }}
                    >
                      {value}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Sparkline({ values, color = CHART_COLORS[0] }: { values: number[]; color?: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - min) / span) * 24}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-7 w-full">
      <polyline points={points} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
