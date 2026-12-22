import { ArrowRight, Clock3 } from "lucide-react";
import Link from "next/link";
import { AllocationChart, HistoryChart } from "@/components/charts";
import { DimensionSelect } from "@/components/dimension-select";
import { accountDescriptions, EmptyPortfolio, label, PageHeader, PartialNotice, PositionName, rowId, shareLabel, Sources } from "@/components/portfolio";
import { getDb } from "@/lib/db/client";
import { getPortfolioDataset } from "@/lib/db/queries";
import { addMonths, endOfMonth } from "@/lib/domain/dates";
import { dimensions, filterValues, largestPositions, sortedAllocation, type SearchParams } from "@/lib/domain/filters";
import { formatBRL, formatPercent } from "@/lib/domain/format";
import { assessedPatrimony, axisTicks, firstDataDate, patrimonyPoint, seriesDates, variationBetween, type SeriesRange } from "@/lib/domain/series";
import { valuePortfolio } from "@/lib/domain/valuation";
import { defaultReferenceDate } from "@/lib/portfolio";
import { getSelectedPortfolio } from "@/lib/portfolio-selection";

const periods: SeriesRange[] = ["1M", "6M", "12M", "TUDO"];
const colors = ["#27a095", "#b35345", "#1a74b4", "#a38b10", "#9781d8", "#469266",
  "#8e609c", "#5c7b16", "#b875be", "#9f7014", "#278fcb", "#b05b77"];

function signed(value: string, format: (value: string) => string) {
  return value.startsWith("-") ? format(value).replace("-", "−") : (value === "0" ? "" : "+") + format(value);
}

function Variation({ title, change, beforeHistory }: {
  title: string; change: ReturnType<typeof variationBetween>; beforeHistory: boolean;
}) {
  const { diferenca, percentual, parcialInicio, parcialFim } = change;
  const reason = beforeHistory ? "Sem histórico no início do período"
    : diferenca === null ? "Nenhuma posição avaliada em uma das datas" : "Patrimônio inicial não positivo";
  return (
    <div className="space-y-1">
      <h3 className="text-sm text-muted-foreground">{title}</h3>
      {diferenca !== null && <p className="text-lg font-semibold tracking-tight">{signed(diferenca, formatBRL)}</p>}
      {percentual === null
        ? <p className="text-xs">Indisponível · {reason}</p>
        : <p className={percentual.startsWith("-") ? "font-medium text-destructive" : "font-medium text-primary"}>{signed(percentual, formatPercent)}</p>}
      {(parcialInicio || parcialFim) && <p className="warning">Avaliação parcial {parcialInicio && parcialFim ? "nas duas datas" : parcialInicio ? "no início" : "no fim"}</p>}
    </div>
  );
}

export default async function Overview({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const portfolio = await getSelectedPortfolio();
  const date = defaultReferenceDate(portfolio, new Date());
  const ds = await getPortfolioDataset(getDb(), portfolio, date);
  const header = <PageHeader title="Visão geral" date={date} />;
  const first = firstDataDate(ds);
  if (first === null) return <>{header}<EmptyPortfolio portfolio={portfolio} /></>;

  const valuation = valuePortfolio(ds, date);
  const total = assessedPatrimony(valuation);
  const params = await searchParams;
  const period = periods.find((p) => p === params.periodo) ?? "12M";
  const dimension = dimensions.find((d) => d === params.alocacao) ?? "natureza";
  const history = seriesDates(period, date, first).map((day) => patrimonyPoint(ds, day));
  const ticks = axisTicks(history);
  const variation = (start: string) => ({
    change: variationBetween(ds, start, date), beforeHistory: start < first,
  });
  const allocation = sortedAllocation(valuation, dimension);
  const categories: string[] = filterValues[dimension];
  const largest = largestPositions(valuation);
  const description = accountDescriptions(valuation, ds.accounts);

  return (
    <>
      {header}
      <section className="panel">
        <div className="grid items-center gap-5 md:grid-cols-[1fr_1.2fr] xl:grid-cols-[1fr_1.35fr_auto]">
          <div className="space-y-2">
            <h2 className="text-sm font-medium tracking-normal text-muted-foreground">Patrimônio total</h2>
            <p className="text-3xl font-bold tracking-tight sm:text-4xl">{total === null ? "Sem avaliação" : formatBRL(total)}</p>
            <PartialNotice valuation={valuation} />
          </div>
          <div className="grid grid-cols-2 gap-3 md:border-l md:pl-6">
            <Variation title="Variação no mês" {...variation(endOfMonth(addMonths(date, -1)))} />
            <Variation title="Em 12 meses" {...variation(addMonths(date, -12))} />
            <p className="col-span-2 text-xs text-muted-foreground">Inclui aportes e resgates. Não representa rentabilidade.</p>
          </div>
          <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-3 text-xs font-medium text-muted-foreground md:col-span-2 xl:col-span-1">
            <Clock3 size={16} aria-hidden />Rentabilidade — em breve
          </div>
        </div>
        <div className="mt-4 border-t pt-3"><Sources portfolio={portfolio} /></div>
      </section>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(345px,1fr)]">
        <section className="panel">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <h2>Evolução do patrimônio</h2>
            <div className="segments">
              {periods.map((p) => <Link key={p} scroll={false} prefetch={false}
                aria-current={p === period ? "true" : undefined}
                href={{ pathname: "/", query: { periodo: p, alocacao: dimension } }}>{p === "TUDO" ? "Tudo" : p}</Link>)}
            </div>
          </div>
          {ticks.length === 0 ? <p>Sem posições avaliadas no período.</p> : (
            <HistoryChart ticks={ticks} points={history.map((p) => ({
              date: p.data, amount: p.patrimonio, status: p.parcial && p.patrimonio !== null ? "Avaliação parcial" : "",
            }))} />
          )}
        </section>
        <section className="panel space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>Alocação</h2><DimensionSelect name="alocacao" value={dimension} />
          </div>
          {allocation.vazia ? <p>Sem base para alocação.</p> : (
            <AllocationChart slices={allocation.fatias.map((slice) => ({
              name: label(slice.chave), amount: slice.valor, percent: slice.percentual,
              fill: colors[categories.indexOf(slice.chave)] ?? colors[0]!,
            }))} />
          )}
          {allocation.coberturaParcial && <p className="warning">Considera só a parcela avaliada</p>}
        </section>
      </div>
      <section className="panel overflow-hidden p-0 sm:p-0">
        <div className="flex items-center justify-between gap-2 p-4">
          <h2>Maiores posições</h2>
          <Link className="flex items-center gap-1 text-sm font-medium text-primary hover:underline" href="/carteira">
            Ver carteira <ArrowRight size={16} />
          </Link>
        </div>
        {!largest.length && <p className="p-4">Sem posições avaliadas.</p>}
        {largest.length > 0 && <div className="overflow-x-auto">
          <table className="w-full text-right sm:whitespace-nowrap">
            <thead className="bg-muted/60 text-xs">
              <tr>
                <th className="text-left">Posição</th><th className="hidden text-left sm:table-cell">Instituição</th>
                <th>Valor<span className="sm:hidden"> e %</span></th><th className="hidden sm:table-cell">% da carteira</th>
              </tr>
            </thead>
            <tbody>{largest.map((p) => (
              <tr key={rowId(p)}>
                <td className="text-left">
                  <PositionName position={p} account={description(p)} />
                  <span className="block text-xs text-muted-foreground sm:hidden">{label(p.agrupamento)}</span>
                </td>
                <td className="hidden text-left text-muted-foreground sm:table-cell">{label(p.agrupamento)}</td>
                <td className="font-semibold whitespace-nowrap">
                  {formatBRL(p.valor)}
                  <span className="block text-xs font-normal text-muted-foreground sm:hidden">{shareLabel(p.valor, valuation.patrimonio)}</span>
                </td>
                <td className="hidden sm:table-cell">{shareLabel(p.valor, valuation.patrimonio)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>}
      </section>
    </>
  );
}
