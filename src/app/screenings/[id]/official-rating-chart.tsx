"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  formatScore,
  ratingValueLabels,
  ratingValueOrder,
  type RatingValue,
} from "@/lib/labels";
import { scoreFromBreakdown, type OfficialBreakdown } from "@/lib/stats";

const percentFormat = new Intl.NumberFormat("de-DE", {
  maximumFractionDigits: 1,
});

function formatPercent(value: unknown): string {
  return `${percentFormat.format(Number(value))} %`;
}

export function OfficialRatingChart({
  breakdown,
  counts,
  percentile,
}: {
  breakdown: OfficialBreakdown;
  /** Absolute Stimmen, falls so eingetragen. */
  counts: Record<RatingValue, number> | null;
  /** "Besser als X % aller Filme" (Kino-Score). */
  percentile: number | null;
}) {
  const percents: Record<RatingValue, number> = {
    GUT: breakdown.gut,
    SO_LALA: breakdown.soLala,
    HUNDSMISERABEL: breakdown.hundsmiserabel,
  };
  const data = ratingValueOrder.map((value) => ({
    value,
    label: counts
      ? `${ratingValueLabels[value]} (${counts[value]})`
      : ratingValueLabels[value],
    percent: percents[value],
  }));

  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
      <p className="text-sm text-zinc-500 dark:text-zinc-400">Kino-Wertung</p>
      <p className="mt-1 text-lg font-semibold text-zinc-950 dark:text-zinc-50">
        Score: {formatScore(scoreFromBreakdown(breakdown))}
      </p>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        {breakdown.voters !== null && <>{breakdown.voters} Stimmen</>}
        {breakdown.voters !== null && percentile !== null && " · "}
        {percentile !== null && (
          <>besser als {Math.round(percentile)} % aller Filme</>
        )}
      </p>

      <div className="mt-4 h-40 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 48, bottom: 4, left: 4 }}
          >
            <CartesianGrid horizontal={false} stroke="var(--chart-grid)" />
            <XAxis type="number" hide domain={[0, 100]} />
            <YAxis
              type="category"
              dataKey="label"
              width={130}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--chart-muted)", fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: "var(--chart-grid)" }}
              formatter={formatPercent}
              contentStyle={{
                background: "var(--chart-surface)",
                border: "1px solid var(--chart-grid)",
                borderRadius: 6,
                fontSize: 12,
              }}
            />
            <Bar
              dataKey="percent"
              fill="var(--chart-series-1)"
              radius={4}
              barSize={20}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="percent"
                position="right"
                formatter={formatPercent}
                style={{ fill: "var(--chart-muted)", fontSize: 12 }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
