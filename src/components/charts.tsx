"use client";

import { Area, AreaChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatBRL, formatDate, formatPercent } from "@/lib/domain/format";

type Point = { date: string; amount: string | null; status: string };
type Slice = { name: string; amount: string; percent: string; fill: string };

export function HistoryChart({ points, ticks }: { points: Point[]; ticks: string[] }) {
  const data = points.map((p) => ({ ...p, y: p.amount === null ? null : Number(p.amount) }));
  const axis = new Map(ticks.map((s) => [Number(s), formatBRL(s)]));
  const partial = points.some((p) => p.status);
  const showYear = points[0]?.date.slice(0, 4) !== points.at(-1)?.date.slice(0, 4);
  return (
    <>
      <div className="h-60 w-full text-[11px] text-muted-foreground">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <AreaChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="history" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--series)" stopOpacity={0.23} />
                <stop offset="100%" stopColor="var(--series)" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
            <XAxis dataKey="date" tickFormatter={(s: string) => showYear ? formatDate(s) : formatDate(s).slice(0, 5)}
              axisLine={false} tickLine={false} tickMargin={10} minTickGap={20} stroke="currentColor" />
            <YAxis ticks={[...axis.keys()]} tickFormatter={(n: number) => axis.get(n) ?? ""}
              domain={["dataMin", "dataMax"]} width="auto" tickMargin={8} stroke="currentColor" axisLine={false} tickLine={false} />
            <Tooltip cursor={{ stroke: "var(--muted-foreground)" }} content={({ payload }) => {
              const point: Point | undefined = payload[0]?.payload;
              return point && point.amount !== null ? (
                <div className="rounded-lg border bg-card px-3 py-2 text-xs shadow-md">
                  {formatDate(point.date)}
                  <strong className="block text-sm text-foreground">{formatBRL(point.amount)}</strong>
                  {point.status && <span className="text-warning">{point.status}</span>}
                </div>
              ) : null;
            }} />
            <Area dataKey="y" name="Patrimônio" type="linear" stroke="var(--series)" strokeWidth={2.5}
              fill="url(#history)" isAnimationActive={false} connectNulls={false}
              dot={({ cx, cy, payload, index }) => {
                if (payload.amount === null || cy == null) return null;
                const isolated = data[index - 1]?.y == null && data[index + 1]?.y == null;
                if (!payload.status && !isolated) return null;
                return <circle key={payload.date} cx={cx} cy={cy} r={4}
                  stroke="var(--card)" fill={payload.status ? "var(--partial)" : "var(--series)"} />;
              }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
        <span className="h-0.5 w-4 bg-[var(--series)]" />Patrimônio (R$)
        {partial && <><span className="ml-2 size-2 rounded-full bg-[var(--partial)]" />Avaliação parcial</>}
      </p>
    </>
  );
}

export function AllocationChart({ slices }: { slices: Slice[] }) {
  const data = slices.map((slice) => ({ ...slice, weight: Number(slice.percent) }));
  return (
    <>
      <div className="flex justify-center">
        <PieChart width={158} height={158}>
          <Pie data={data} dataKey="weight" innerRadius={53} outerRadius={76} stroke="var(--card)" strokeWidth={2}
            isAnimationActive={false} />
          <Tooltip content={({ payload }) => {
            const slice: Slice | undefined = payload[0]?.payload;
            return slice ? <div className="rounded-md border bg-card p-2 text-xs shadow">
              {slice.name} · {formatPercent(slice.percent)}<br />{formatBRL(slice.amount)}
            </div> : null;
          }} />
        </PieChart>
      </div>
      <ul className="space-y-2 text-[13px]">
        {slices.map((s) => (
          <li className="flex items-center gap-2" key={s.name}>
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: s.fill }} />
            <span className="flex-1">{s.name}</span>
            <span className="text-muted-foreground">{formatPercent(s.percent)}</span>
            <span className="min-w-24 text-right font-medium">{formatBRL(s.amount)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
