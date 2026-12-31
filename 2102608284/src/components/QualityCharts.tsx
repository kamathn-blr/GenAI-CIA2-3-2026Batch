"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CheckCircle2, Info, Search } from "lucide-react";
import type { ColumnProfile, DatasetProfile } from "@/lib/profiler/types";

const TYPE_COLORS: Record<string, string> = {
  integer: "#22d3ee",
  float: "#38bdf8",
  boolean: "#818cf8",
  date: "#2dd4bf",
  email: "#fbbf24",
  url: "#a78bfa",
  categorical: "#34d399",
  mixed: "#f472b6",
  text: "#64748b",
  empty: "#fb7185",
};

const XENO_TOOLTIP_STYLE = {
  backgroundColor: "rgba(5, 13, 28, 0.94)",
  borderColor: "rgba(34, 211, 238, 0.45)",
  borderRadius: "12px",
  color: "#e2e8f0",
  boxShadow: "0 0 24px rgba(34, 211, 238, 0.18)",
  fontSize: "12px",
};

interface QualityChartsProps {
  profile: DatasetProfile;
}

function getCompletenessBarColor(completenessPct: number): string {
  if (completenessPct >= 95) return "bg-emerald-500";
  if (completenessPct >= 75) return "bg-amber-500";
  return "bg-rose-500";
}

function getCompletenessTextColor(completenessPct: number): string {
  if (completenessPct >= 95) return "text-emerald-700";
  if (completenessPct >= 75) return "text-amber-700";
  return "text-rose-700";
}

function truncateLabel(text: string, max = 16): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function QualityCharts({ profile }: QualityChartsProps) {
  const numericCols = profile.columns.filter((c) => c.numericStats !== null);
  const categoryCols = profile.columns.filter(
    (c) =>
      c.inferredType === "categorical" ||
      c.inferredType === "boolean" ||
      (c.topValues.length > 0 && !c.numericStats && c.inferredType !== "date")
  );
  const dateCols = profile.columns.filter((c) => c.dateStats !== null);

  const [selectedNumericName, setSelectedNumericName] = useState<string>(
    numericCols[0]?.name ?? ""
  );
  const [selectedCategoryName, setSelectedCategoryName] = useState<string>(
    categoryCols.find((c) => c.inferredType === "categorical")?.name ??
      categoryCols[0]?.name ??
      ""
  );
  const [inspectedColName, setInspectedColName] = useState<string>(
    dateCols[0]?.name ?? numericCols[0]?.name ?? profile.columns[0]?.name ?? ""
  );

  const selectedNumeric: ColumnProfile | undefined =
    numericCols.find((c) => c.name === selectedNumericName) ?? numericCols[0];

  const selectedCategory: ColumnProfile | undefined =
    categoryCols.find((c) => c.name === selectedCategoryName) ??
    categoryCols[0];

  const inspectedCol: ColumnProfile | undefined =
    profile.columns.find((c) => c.name === inspectedColName) ??
    profile.columns[0];

  const typeChartData = profile.typeBreakdown.map((entry) => ({
    ...entry,
    percentage:
      profile.columnCount > 0
        ? Math.round((entry.count / profile.columnCount) * 1000) / 10
        : 0,
  }));

  const missingData = profile.columns
    .map((c) => ({
      name: truncateLabel(c.name, 16),
      fullName: c.name,
      missingPct: c.missingPct,
      missingCount: c.missingCount,
      totalValues: c.totalValues,
    }))
    .sort((a, b) => b.missingPct - a.missingPct);

  const hasAnyMissing = profile.missingCells > 0;

  const histogramData =
    selectedNumeric?.numericStats?.histogram.map((b) => ({
      label: b.label,
      count: b.count,
    })) ?? [];

  const categoryData = (selectedCategory?.topValues ?? []).map((v) => ({
    label: truncateLabel(v.value, 18),
    fullLabel: v.value,
    count: v.count,
    percentage: v.percentage,
  }));

  const completenessList = profile.columns
    .map((c) => ({
      name: c.name,
      inferredType: c.inferredType,
      completenessPct: Math.round((100 - c.missingPct) * 10) / 10,
      nonNullCount: c.nonNullCount,
      totalValues: c.totalValues,
    }))
    .sort((a, b) => a.completenessPct - b.completenessPct);

  return (
    <div className="space-y-6">
      {/* Row 1: Column Data-Type Distribution & Missing Values Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="xeno-card print-card min-w-0 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Column Data-Type Distribution
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Inferred types across {profile.columnCount} columns
              </p>
            </div>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              Count &amp; %
            </span>
          </div>

          <div className="h-60 w-full min-w-0 mt-3">
            <ResponsiveContainer width="100%" height={240} minWidth={0} debounce={30}>
              <PieChart>
                <Pie
                  data={typeChartData}
                  dataKey="count"
                  nameKey="type"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={84}
                  paddingAngle={2}
                  isAnimationActive={false}
                >
                  {typeChartData.map((entry) => (
                    <Cell
                      key={entry.type}
                      fill={TYPE_COLORS[entry.type] ?? "#64748b"}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={XENO_TOOLTIP_STYLE}
                  itemStyle={{ color: "#e2e8f0" }}
                  formatter={(value, name) => {
                    const n = Number(value ?? 0);
                    const pct =
                      profile.columnCount > 0
                        ? ((n / profile.columnCount) * 100).toFixed(1)
                        : "0";
                    return [`${n} col(s) (${pct}%)`, String(name)];
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap gap-2 mt-2">
            {typeChartData.map((entry) => (
              <span
                key={entry.type}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: TYPE_COLORS[entry.type] ?? "#64748b" }}
                />
                <span className="font-mono">{entry.type}</span>:{" "}
                <strong>{entry.count}</strong> ({entry.percentage}%)
              </span>
            ))}
          </div>
        </div>

        <div className="xeno-card print-card min-w-0 rounded-xl border border-slate-200 bg-white p-5 flex flex-col">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Missing Values by Column (%)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {profile.missingCells} missing cell(s) out of {profile.totalCells}{" "}
                total ({profile.missingPct}%)
              </p>
            </div>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              Unit: %
            </span>
          </div>

          {!hasAnyMissing ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
              <CheckCircle2 className="h-8 w-8 text-emerald-500" />
              <p className="mt-2 text-sm font-medium text-slate-800">
                No missing values detected
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                All {profile.totalCells} cells in this dataset contain valid entries.
              </p>
            </div>
          ) : (
            <div className="h-72 w-full min-w-0 mt-3">
              <ResponsiveContainer width="100%" height={288} minWidth={0} debounce={30}>
                <BarChart
                  data={missingData}
                  layout="vertical"
                  margin={{ top: 4, right: 28, left: 4, bottom: 26 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fill: "#94a3b8", fontSize: 11 }}
                    stroke="#334155"
                    label={{
                      value: "Missing (%)",
                      position: "insideBottom",
                      offset: -14,
                      fontSize: 11,
                      fill: "#94a3b8",
                    }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={112}
                    interval={0}
                    tick={{ fill: "#cbd5e1", fontSize: 10 }}
                    stroke="#334155"
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(34, 211, 238, 0.08)" }}
                    contentStyle={XENO_TOOLTIP_STYLE}
                    itemStyle={{ color: "#fcd34d" }}
                    labelStyle={{ color: "#67e8f9", fontWeight: 600 }}
                    labelFormatter={(_label, payload) =>
                      String(payload?.[0]?.payload?.fullName ?? _label)
                    }
                    formatter={(value, _name, item) => {
                      const p = item?.payload as {
                        missingCount?: number;
                        totalValues?: number;
                      };
                      return [
                        `${value}% (${p?.missingCount ?? 0} of ${p?.totalValues ?? 0} rows)`,
                        "Missing",
                      ];
                    }}
                  />
                  <Bar
                    dataKey="missingPct"
                    fill="#fbbf24"
                    radius={[0, 4, 4, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Numeric Distribution Histogram & Most Frequent Category Values */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Numeric Histogram */}
        <div className="xeno-card print-card min-w-0 rounded-xl border border-slate-200 bg-white p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Numeric Distribution Histogram
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedNumeric?.numericStats
                  ? `Range ${selectedNumeric.numericStats.min}–${selectedNumeric.numericStats.max} • mean ${selectedNumeric.numericStats.mean} • median ${selectedNumeric.numericStats.median} • σ ${selectedNumeric.numericStats.stdDev}`
                  : "Equal-width value bins for numeric columns"}
              </p>
            </div>
            {numericCols.length > 0 && (
              <select
                value={selectedNumeric?.name ?? ""}
                aria-label="Select numeric column for histogram"
                onChange={(e) => setSelectedNumericName(e.target.value)}
                className="no-print rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none shrink-0"
              >
                {numericCols.map((col) => (
                  <option key={col.name} value={col.name}>
                    {col.name} ({col.inferredType})
                  </option>
                ))}
              </select>
            )}
          </div>

          {!selectedNumeric || histogramData.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
              <Info className="h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                No numeric columns available
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload a CSV containing integer or decimal columns to view a
                histogram.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full min-w-0 mt-4">
              <ResponsiveContainer width="100%" height={256} minWidth={0} debounce={30}>
                <BarChart
                  data={histogramData}
                  margin={{ top: 8, right: 16, left: 0, bottom: 32 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#94a3b8", fontSize: 10 }}
                    stroke="#334155"
                    angle={-20}
                    textAnchor="end"
                    height={52}
                    label={{
                      value: "Value Range",
                      position: "insideBottom",
                      offset: -2,
                      fontSize: 11,
                      fill: "#94a3b8",
                    }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "#94a3b8", fontSize: 11 }}
                    stroke="#334155"
                    label={{
                      value: "Rows",
                      angle: -90,
                      position: "insideLeft",
                      fontSize: 11,
                      fill: "#94a3b8",
                    }}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(34, 211, 238, 0.08)" }}
                    contentStyle={XENO_TOOLTIP_STYLE}
                    itemStyle={{ color: "#67e8f9" }}
                    labelStyle={{ color: "#e2e8f0" }}
                    formatter={(value) => [`${value} row(s)`, "Frequency"]}
                  />
                  <Bar
                    dataKey="count"
                    fill="#22d3ee"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Most Frequent Category Values */}
        <div className="xeno-card print-card min-w-0 rounded-xl border border-slate-200 bg-white p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Most Frequent Category Values
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedCategory
                  ? `Top values in "${selectedCategory.name}" (${selectedCategory.uniqueCount} unique)`
                  : "Top repeating values across categorical/label columns"}
              </p>
            </div>
            {categoryCols.length > 0 && (
              <select
                value={selectedCategory?.name ?? ""}
                aria-label="Select category column for frequency chart"
                onChange={(e) => setSelectedCategoryName(e.target.value)}
                className="no-print rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none shrink-0"
              >
                {categoryCols.map((col) => (
                  <option key={col.name} value={col.name}>
                    {col.name} ({col.inferredType})
                  </option>
                ))}
              </select>
            )}
          </div>

          {!selectedCategory || categoryData.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
              <Info className="h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                No categorical columns found
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                This dataset has no non-numeric label columns to rank.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full min-w-0 mt-4">
              <ResponsiveContainer width="100%" height={256} minWidth={0} debounce={30}>
                <BarChart
                  data={categoryData}
                  layout="vertical"
                  margin={{ top: 4, right: 24, left: 8, bottom: 22 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: "#94a3b8", fontSize: 11 }}
                    stroke="#334155"
                    label={{
                      value: "Row Count",
                      position: "insideBottom",
                      offset: -12,
                      fontSize: 11,
                      fill: "#94a3b8",
                    }}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={112}
                    tick={{ fill: "#cbd5e1", fontSize: 11 }}
                    stroke="#334155"
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(34, 211, 238, 0.08)" }}
                    contentStyle={XENO_TOOLTIP_STYLE}
                    itemStyle={{ color: "#6ee7b7" }}
                    labelStyle={{ color: "#e2e8f0" }}
                    labelFormatter={(_label, payload) =>
                      String(payload?.[0]?.payload?.fullLabel ?? _label)
                    }
                    formatter={(value, _name, item) => {
                      const p = item?.payload as { percentage?: number };
                      return [
                        `${value} row(s) (${p?.percentage ?? 0}%)`,
                        "Count",
                      ];
                    }}
                  />
                  <Bar
                    dataKey="count"
                    fill="#34d399"
                    radius={[0, 4, 4, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Column Completeness Indicators & Interactive Column Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Completeness Indicators */}
        <div className="xeno-card print-card min-w-0 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Column Completeness Indicators
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any column to inspect full details on the right
              </p>
            </div>
            <div className="hidden sm:flex items-center gap-2 text-[10px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                ≥95%
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                75–94%
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                &lt;75%
              </span>
            </div>
          </div>

          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {completenessList.map((item) => {
              const isSelected = inspectedCol?.name === item.name;
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => setInspectedColName(item.name)}
                  className={`w-full text-left rounded-lg border px-3 py-2 transition-colors ${
                    isSelected
                      ? "border-indigo-400 bg-indigo-50/50"
                      : "border-slate-100 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-slate-800 truncate">
                      {item.name}
                    </span>
                    <span
                      className={`font-semibold shrink-0 ${getCompletenessTextColor(
                        item.completenessPct
                      )}`}
                    >
                      {item.completenessPct}% ({item.nonNullCount}/
                      {item.totalValues})
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${getCompletenessBarColor(
                        item.completenessPct
                      )}`}
                      style={{ width: `${Math.max(0, Math.min(100, item.completenessPct))}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Column Inspector */}
        <div className="xeno-card print-card min-w-0 rounded-xl border border-slate-200 bg-white p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Column Inspector
              </h3>
            </div>
            <select
              value={inspectedCol?.name ?? ""}
              aria-label="Select column to inspect details"
              onChange={(e) => setInspectedColName(e.target.value)}
              className="no-print rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              {profile.columns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.inferredType})
                </option>
              ))}
            </select>
          </div>

          {!inspectedCol ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Select a column to inspect its profiling details.
            </div>
          ) : (
            <div className="mt-4 space-y-4 text-xs flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-bold text-slate-900">
                  {inspectedCol.name}
                </span>
                <span className="rounded bg-indigo-50 border border-indigo-200 px-2 py-0.5 font-mono text-indigo-700 font-medium">
                  {inspectedCol.inferredType} ({inspectedCol.typeConfidence}%)
                </span>
                {inspectedCol.isConstant && (
                  <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 font-medium text-amber-800">
                    Constant
                  </span>
                )}
                {inspectedCol.isMixedType && (
                  <span className="rounded bg-pink-50 border border-pink-200 px-2 py-0.5 font-medium text-pink-700">
                    Mixed types
                  </span>
                )}
                {inspectedCol.isEmpty && (
                  <span className="rounded bg-red-50 border border-red-200 px-2 py-0.5 font-medium text-red-700">
                    Empty
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: "Total Values", val: inspectedCol.totalValues },
                  {
                    label: "Missing",
                    val: `${inspectedCol.missingCount} (${inspectedCol.missingPct}%)`,
                  },
                  {
                    label: "Unique",
                    val: `${inspectedCol.uniqueCount} (${inspectedCol.uniquePct}%)`,
                  },
                  {
                    label: "Repeated",
                    val: `${inspectedCol.duplicateValueCount} (${inspectedCol.duplicateValuePct}%)`,
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-slate-100 bg-slate-50 p-2.5"
                  >
                    <div className="text-[10px] uppercase text-slate-500 font-medium">
                      {stat.label}
                    </div>
                    <div className="mt-0.5 font-semibold text-slate-900">
                      {stat.val}
                    </div>
                  </div>
                ))}
              </div>

              {inspectedCol.numericStats && (
                <div className="rounded-lg border border-indigo-100 bg-indigo-50/40 p-3 space-y-1">
                  <div className="font-semibold text-indigo-900">
                    Numeric Summary
                  </div>
                  <div className="text-indigo-950">
                    Min: <strong>{inspectedCol.numericStats.min}</strong> • Max:{" "}
                    <strong>{inspectedCol.numericStats.max}</strong> • Mean:{" "}
                    <strong>{inspectedCol.numericStats.mean}</strong> • Median:{" "}
                    <strong>{inspectedCol.numericStats.median}</strong> • Pop. Std
                    Dev (σ): <strong>{inspectedCol.numericStats.stdDev}</strong>
                  </div>
                </div>
              )}

              {inspectedCol.dateStats && (
                <div className="rounded-lg border border-teal-100 bg-teal-50/50 p-3 space-y-1">
                  <div className="font-semibold text-teal-900">Date Range</div>
                  <div className="text-teal-950 font-mono">
                    {inspectedCol.dateStats.minDate} →{" "}
                    {inspectedCol.dateStats.maxDate}{" "}
                    <span className="font-sans">
                      ({inspectedCol.dateStats.spanDays} day span •{" "}
                      {inspectedCol.dateStats.validCount} valid dates)
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="font-semibold text-slate-700 mb-1">
                    Text Length &amp; Validity
                  </div>
                  <div className="text-slate-600 space-y-0.5">
                    <div>
                      Length:{" "}
                      {inspectedCol.minLength !== null
                        ? `${inspectedCol.minLength}–${inspectedCol.maxLength} chars`
                        : "—"}
                    </div>
                    <div>
                      Invalid values:{" "}
                      <strong
                        className={
                          inspectedCol.invalidCount > 0
                            ? "text-rose-700"
                            : "text-emerald-700"
                        }
                      >
                        {inspectedCol.invalidCount}
                      </strong>
                      {inspectedCol.invalidExamples.length > 0 &&
                        ` (${inspectedCol.invalidExamples.join(", ")})`}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="font-semibold text-slate-700 mb-1">
                    Sample Values
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {inspectedCol.sampleValues.length === 0 ? (
                      <span className="text-slate-400">No non-missing values</span>
                    ) : (
                      inspectedCol.sampleValues.slice(0, 5).map((v) => (
                        <span
                          key={v}
                          className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700 max-w-[160px] truncate"
                          title={v}
                        >
                          {v}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
