import Link from "next/link";
import { label, PageHeader, positionValue } from "@/components/portfolio";
import { alertMessage } from "@/components/position-row";
import { requireSession } from "@/lib/auth/session";
import { getConnector } from "@/lib/connectors/registry";
import { getDb } from "@/lib/db/client";
import { getPortfolioDataset } from "@/lib/db/queries";
import type { AssetRow } from "@/lib/db/schema";
import { getAssetDetail, listTransactions } from "@/lib/db/transaction-queries";
import { isFixedIncomeClass } from "@/lib/domain/classification";
import { groupPositions } from "@/lib/domain/filters";
import { formatDate, formatPlainDecimal, formatQuantity } from "@/lib/domain/format";
import type { ConnectorId, PortfolioDataset } from "@/lib/domain/types";
import { valuePortfolio } from "@/lib/domain/valuation";
import { defaultReferenceDate } from "@/lib/portfolio";
import { getSelectedPortfolio } from "@/lib/portfolio-selection";
import { TransactionTable } from "../../movimentacoes/transaction-table";
import NotFound from "../../not-found";
import { History } from "./history";

function percent(value: string | null) {
  return value === null ? null : formatPlainDecimal(value) + "%";
}

function Details({ asset }: { asset: AssetRow }) {
  const fields = [
    ["Ticker", asset.ticker], ["Mercado", asset.mercado], ["ISIN", asset.isin], ["Emissor", asset.emissor],
    ["Vencimento", asset.vencimento && formatDate(asset.vencimento)], ["Moeda", asset.moeda],
    ["Natureza", label(asset.natureza)], ["Classe", label(asset.classe)], ["Exposição", label(asset.exposicao)],
    ["Indexador", asset.indexador && label(asset.indexador)], ["Taxa contratada", percent(asset.taxaContratada)],
    ["% do indexador", percent(asset.percentualIndexador)], ["Spread", percent(asset.spread)],
    ["Origem", getConnector(asset.connectorId as ConnectorId).nome],
  ];
  return (
    <dl className="panel grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
      {fields.map(([name, value]) => value && (
        <div key={name}>
          <dt className="text-xs text-muted-foreground">{name}</dt>
          <dd className="mt-1 font-medium wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Positions({ asset, ds, date }: { asset: AssetRow; ds: PortfolioDataset; date: string }) {
  const posicoes = valuePortfolio(ds, date).posicoes.filter((p) => p.assetId === asset.id);
  const [group] = groupPositions({ posicoes }, "classe");
  if (!group) return <p className="panel">Sem posição em {formatDate(date)}.</p>;
  const accounts = new Map(ds.accounts.map((a) => [a.id, a]));
  const fixed = isFixedIncomeClass(asset.classe);
  return (
    <section className="panel overflow-hidden p-0 sm:p-0">
      <div className="p-4">
        <p className="text-muted-foreground">Valor total</p>
        <h2 className="text-2xl font-bold">{positionValue(group.subtotal)}</h2>
        {group.partial && group.subtotal !== null && <p className="warning">Total parcial</p>}
      </div>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Posições por conta">
        <table className="w-full text-right text-[13px] whitespace-nowrap">
          <thead className="border-t bg-muted/60 text-xs">
            <tr>
              <th className="text-left">Conta</th><th className="text-left">Instituição</th>
              <th className="text-left">Custodiante</th><th>Quantidade</th>
              <th>{fixed ? "Saldo informado" : "Preço unitário"}</th><th>Valor</th>
            </tr>
          </thead>
          <tbody>
            {group.rows.map((p) => {
              const account = accounts.get(p.accountId)!;
              const foreign = p.status === "nao_avaliada_brl";
              const source = fixed && p.fonte ? getConnector(p.fonte as ConnectorId).nome : "Preço simulado";
              return (
                <tr key={p.accountId}>
                  <td className="text-left font-medium">{account.descricao}
                    {p.alertas.map((alert, i) => <p key={i} className="warning mt-1">{alertMessage(alert)}</p>)}
                  </td>
                  <td className="text-left">{label(p.agrupamento)}</td>
                  <td className="text-left">{account.custodiante ?? label(p.institutionId)}</td>
                  <td>{p.quantidade === null ? "—" : formatQuantity(p.quantidade)}</td>
                  <td colSpan={foreign ? 2 : 1}>
                    {foreign ? "Sem conversão para BRL" : positionValue(fixed ? p.valor : p.precoUnitario)}
                    {p.dataValor && <p className="text-xs text-muted-foreground">{formatDate(p.dataValor)} · {source}</p>}
                  </td>
                  {!foreign && <td className="font-semibold">{positionValue(p.valor)}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default async function AssetPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const portfolio = await getSelectedPortfolio();
  const db = getDb();
  const asset = await getAssetDetail(db, portfolio, (await params).id);
  if (!asset) return <NotFound />;
  const date = defaultReferenceDate(portfolio, new Date());
  const [ds, { linhas }] = await Promise.all([
    getPortfolioDataset(db, portfolio, date),
    listTransactions(db, portfolio, { filtros: { assetId: asset.id }, ordem: "data_desc" }, 1, 10),
  ]);
  return (
    <>
      <PageHeader title={asset.nome} date={date} />
      <Details asset={asset} />
      <Positions asset={asset} ds={ds} date={date} />
      <History asset={asset} ds={ds} />
      <section className="panel overflow-hidden p-0 sm:p-0">
        <div className="flex items-center justify-between gap-2 p-4">
          <h2>Últimas movimentações</h2>
          <Link className="text-primary hover:underline" href={"/movimentacoes?ativo=" + asset.id}>Ver todas</Link>
        </div>
        {linhas.length ? <TransactionTable rows={linhas} />
          : <p className="p-4 text-muted-foreground">Nenhuma movimentação deste ativo.</p>}
      </section>
    </>
  );
}
