"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatBRL, formatDate, formatDecimal } from "@/lib/domain/format";
import { axisTicks } from "@/lib/domain/series";

export type Series = { name: string; points: { date: string; amount: string }[] };
const colors = ["#27a095", "#b35345", "#1a74b4", "#a38b10", "#9781d8"];

export function HistoryChart({ series, currency }: { series: Series[]; currency: string }) {
  function money(amount: string) {
    return currency === "BRL" ? formatBRL(amount) : currency + " " + formatDecimal(amount, 2);
  }
  const dates = new Map<string, (string | null)[]>();
  series.forEach(({ points }, i) => {
    for (const { date, amount } of points) {
      const values = dates.get(date) ?? Array(series.length).fill(null);
      values[i] = amount;
      dates.set(date, values);
    }
  });
  const data = [...dates.keys()].sort().map((date) => {
    const values = dates.get(date)!;
    return { date, time: Date.parse(date), values, y: values.map((v) => v === null ? null : Number(v)) };
  });
  const ticks = axisTicks(series.flatMap(({ points }) => points.map(({ amount }) => ({ patrimonio: amount }))));
  const axis = new Map(ticks.map((s) => [Number(s), money(s)]));
  return (
    <>
      <div className="h-60 w-full text-[11px] text-muted-foreground">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
            <XAxis type="number" dataKey="time" domain={["dataMin", "dataMax"]} ticks={data.map((d) => d.time)}
              minTickGap={20} tickMargin={8} axisLine={false} tickLine={false} stroke="currentColor"
              tickFormatter={(time: number) => formatDate(new Date(time).toISOString().slice(0, 10))} />
            <YAxis domain={["dataMin", "dataMax"]} ticks={[...axis.keys()]} width="auto" tickMargin={8}
              tickFormatter={(n: number) => axis.get(n) ?? ""} stroke="currentColor" axisLine={false} tickLine={false} />
            <Tooltip content={({ payload }) => {
              const point: typeof data[number] | undefined = payload[0]?.payload;
              return point ? (
                <div className="rounded-lg border bg-card px-3 py-2 text-xs shadow-md">
                  {formatDate(point.date)}
                  {point.values.map((amount, i) => amount !== null && (
                    <p key={i}>{series[i]?.name} · <strong className="text-foreground">{money(amount)}</strong></p>
                  ))}
                </div>
              ) : null;
            }} />
            {series.map(({ name, points }, i) => (
              <Line key={i} dataKey={"y." + i} name={name} stroke={colors[i % colors.length]} strokeWidth={2}
                type="linear" dot={points.length < 80 ? { r: 3 } : false} connectNulls isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
        {series.map(({ name }, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="h-0.5 w-4" style={{ background: colors[i % colors.length] }} />
            {name} ({currency})
          </li>
        ))}
      </ul>
    </>
  );
}
