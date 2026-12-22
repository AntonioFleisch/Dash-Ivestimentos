import { ArrowUpRight, CircleAlert, Clock3 } from "lucide-react";
import Link from "next/link";
import { PageHeader, positionValue, shareLabel } from "@/components/portfolio";
import { PositionFilterBar } from "@/components/position-filters";
import { getDb } from "@/lib/db/client";
import { getConnectorOverview, getPortfolioDataset } from "@/lib/db/queries";
import { applyFilters, dimensions, filtersToSearchParams, filterValues, parseFilters, type SearchParams } from "@/lib/domain/filters";
import { formatDateTime } from "@/lib/domain/format";
import { valuePortfolio } from "@/lib/domain/valuation";
import { defaultReferenceDate } from "@/lib/portfolio";
import { getSelectedPortfolio } from "@/lib/portfolio-selection";

export default async function Institutions({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const portfolio = await getSelectedPortfolio();
  const date = defaultReferenceDate(portfolio, new Date());
  const db = getDb();
  const [ds, overview, params] = await Promise.all([
    getPortfolioDataset(db, portfolio, date), getConnectorOverview(db, portfolio), searchParams,
  ]);
  const filters = parseFilters(params);
  const group = dimensions.find((key) => key === params.agrupar);
  const all = valuePortfolio(ds, date);
  const valuation = applyFilters(all, filters);

  return (
    <>
      <PageHeader title="Instituições" date={date} />
      <PositionFilterBar filters={filters} group={group} />
      <div className="grid gap-5 md:grid-cols-2">
        {filterValues.agrupamento.map((id) => {
          const institution = ds.institutions.find((item) => item.id === id)!;
          const query = filtersToSearchParams({ ...filters, agrupamento: [id] });
          if (group) query.set("agrupar", group);
          const total = valuation.porAgrupamento.find((g) => g.agrupamento === id);
          const rows = valuation.posicoes.filter((p) => p.agrupamento === id);
          const missing = rows.filter((p) => p.valor === null).length;
          const stale = rows.filter((p) => p.desatualizada).length;
          const sources = overview.filter(({ connector, capabilities }) =>
            (portfolio === "demo") === (connector.id === "demo") && capabilities.instituicoes.includes(id));
          const successes = sources.flatMap(({ capabilities, status }) => {
            const run = status.ultimoSucesso;
            return capabilities.capacidade === "disponivel" && run ? [run.finalizadoEm ?? run.iniciadoEm] : [];
          });
          const latest = successes.sort((a, b) => b.getTime() - a.getTime())[0];
          const value = total && missing === rows.length ? null : total?.valor ?? "0";
          return (
            <Link key={id} href={"/carteira?" + query} prefetch={false}
              className="panel flex flex-col gap-5 transition-colors hover:border-primary">
              <div className="flex items-center gap-3">
                <span aria-hidden className="grid size-10 place-items-center rounded-full text-base font-bold"
                  style={{ backgroundColor: institution.cor + "36", border: "1px solid " + institution.cor }}>
                  {institution.nome[0]}
                </span>
                <h2 className="flex-1">{institution.nome}</h2>
                <ArrowUpRight size={20} className="text-muted-foreground" aria-hidden />
              </div>
              <div className="space-y-1">
                <p className="text-2xl font-bold tracking-tight">{total ? positionValue(value) : "Sem posições"}</p>
                <p className="text-muted-foreground">
                  {total && value !== null && all.patrimonio !== "0" && shareLabel(value, all.patrimonio) + " da carteira · "}
                  {rows.length} {rows.length === 1 ? "posição" : "posições"}
                </p>
                {missing > 0 && <p className="warning"><CircleAlert size={14} />{missing} sem avaliação</p>}
                {stale > 0 && <p className="warning"><Clock3 size={14} />{stale} {stale === 1 ? "desatualizada" : "desatualizadas"}</p>}
              </div>
              <dl className="mt-auto grid grid-cols-[auto_1fr] gap-2 border-t pt-4 text-xs">
                <dt className="text-muted-foreground">Fontes</dt>
                <dd className="text-right">{sources.map(({ connector, capabilities }) =>
                  connector.nome + (capabilities.capacidade === "nao_implementado" ? " (em breve)" : "")).join(" · ")}</dd>
                <dt className="text-muted-foreground">Última sincronização</dt>
                <dd className="text-right">{latest ? formatDateTime(latest.toISOString()) : "Nunca"}</dd>
              </dl>
            </Link>
          );
        })}
      </div>
    </>
  );
}
