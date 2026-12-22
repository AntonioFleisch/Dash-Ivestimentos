import { Info } from "lucide-react";
import { DimensionSelect } from "@/components/dimension-select";
import { accountDescriptions, EmptyPortfolio, label, PageHeader, PartialNotice, positionValue, rowId, shareLabel, Sources } from "@/components/portfolio";
import { PositionFilterBar } from "@/components/position-filters";
import { PositionRow } from "@/components/position-row";
import { getDb } from "@/lib/db/client";
import { getPortfolioDataset } from "@/lib/db/queries";
import { applyFilters, dimensions, groupPositions, parseFilters, type SearchParams } from "@/lib/domain/filters";
import { assessedPatrimony } from "@/lib/domain/series";
import { valuePortfolio } from "@/lib/domain/valuation";
import { defaultReferenceDate } from "@/lib/portfolio";
import { getSelectedPortfolio } from "@/lib/portfolio-selection";

export default async function Portfolio({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const portfolio = await getSelectedPortfolio();
  const date = defaultReferenceDate(portfolio, new Date());
  const ds = await getPortfolioDataset(getDb(), portfolio, date);
  const all = valuePortfolio(ds, date);
  const params = await searchParams;
  const filters = parseFilters(params);
  const dimension = dimensions.find((key) => key === params.agrupar) ?? "classe";
  const filtered = applyFilters(all, filters);
  const accounts = new Map(ds.accounts.map((a) => [a.id, a]));
  const description = accountDescriptions(all, ds.accounts);
  const groups = groupPositions(filtered, dimension);
  const total = assessedPatrimony(filtered);

  return (
    <>
      <PageHeader title="Carteira" date={date} />
      {!all.posicoes.length ? <EmptyPortfolio portfolio={portfolio} /> : (
        <>
          <PositionFilterBar filters={filters} group={dimension} />
          <section className="panel overflow-hidden p-0 sm:p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="space-y-1">
                <p className="text-muted-foreground">{Object.keys(filters).length ? "Patrimônio filtrado" : "Patrimônio total"}</p>
                {groups.length > 0 && <h2 className="text-2xl font-bold">{positionValue(total)}</h2>}
                <PartialNotice valuation={filtered} />
              </div>
              <label className="flex items-center gap-2 text-sm">Agrupar por <DimensionSelect name="agrupar" value={dimension} /></label>
            </div>
            {!groups.length ? <p className="border-t p-5">Nenhuma posição corresponde aos filtros.</p> : (
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Posições por grupo">
                <table className="w-full text-right text-[13px] whitespace-nowrap">
                  <thead className="border-t bg-muted/60 text-xs">
                    <tr>
                      <th className="text-left">Ativo</th><th className="text-left">Classe</th><th className="text-left">Instituição</th>
                      <th>Quantidade</th><th title="Não é custo fiscal">Preço médio <Info aria-label="Não é custo fiscal" size={13} className="inline" /></th>
                      <th>Preço atual ou<br />valor de referência</th><th>Valor da posição</th><th>% da carteira</th>
                    </tr>
                  </thead>
                  {groups.map(({ key, rows, subtotal, partial }) => (
                    <tbody key={key}>
                      <tr className="bg-highlight text-primary">
                        <th colSpan={6} scope="rowgroup" className="text-left font-semibold text-primary">
                          {label(key)} · {rows.length} {rows.length === 1 ? "posição" : "posições"}
                        </th>
                        <td className="font-bold">{positionValue(subtotal)}{partial && <span className="block text-xs">Subtotal parcial</span>}</td>
                        <td>{shareLabel(subtotal, all.patrimonio)}</td>
                      </tr>
                      {rows.map((p) => <PositionRow key={rowId(p)} p={p} total={all.patrimonio} account={description(p)}
                        custodian={accounts.get(p.accountId)?.custodiante || label(p.institutionId)} />)}
                    </tbody>
                  ))}
                </table>
              </div>
            )}
            <div className="space-y-1 border-t p-4 text-xs text-muted-foreground">
              <p>Percentuais sobre o patrimônio avaliado da carteira inteira. O preço médio não é custo fiscal.</p>
              <Sources portfolio={portfolio} />
            </div>
          </section>
        </>
      )}
    </>
  );
}
