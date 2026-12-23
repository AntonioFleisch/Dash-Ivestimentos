import type { AssetRow } from "@/lib/db/schema";
import { isFixedIncomeClass } from "@/lib/domain/classification";
import { latestSnapshot } from "@/lib/domain/positions";
import type { PortfolioDataset, Snapshot } from "@/lib/domain/types";
import { HistoryChart, type Series } from "./history-chart";

function balances(ds: PortfolioDataset, assetId: string): Series[] {
  // O mesmo saldo pode chegar por mais de um conector na mesma data.
  const accounts = [...ds.accounts].sort((a, b) =>
    a.descricao.localeCompare(b.descricao, "pt-BR") || a.id.localeCompare(b.id));
  return accounts.flatMap((account) => {
    const days = new Map<string, Snapshot[]>();
    for (const s of ds.snapshots) {
      if (s.assetId !== assetId || s.accountId !== account.id) continue;
      const day = days.get(s.data) ?? [];
      day.push(s);
      days.set(s.data, day);
    }
    const points = [...days].flatMap(([date, snapshots]) => {
      const amount = latestSnapshot(snapshots, account.id, assetId, date)?.saldoInformado;
      return amount == null ? [] : [{ date, amount }];
    });
    return points.length ? [{ name: account.descricao, points }] : [];
  });
}

export function History({ asset, ds }: { asset: AssetRow; ds: PortfolioDataset }) {
  const fixed = isFixedIncomeClass(asset.classe);
  const prices = ds.prices.filter((price) => price.assetId === asset.id && price.fonte === "simulado" && price.moeda === asset.moeda);
  const series = fixed ? balances(ds, asset.id) : prices.length ? [{
    name: "Preço simulado", points: prices.map((p) => ({ date: p.data, amount: p.valor })),
  }] : [];
  return (
    <section className="panel space-y-3">
      <h2>{fixed ? "Saldos informados" : "Histórico de preços"}</h2>
      {series.length ? <HistoryChart series={series} currency={asset.moeda} />
        : <p className="text-muted-foreground">{fixed ? "Nenhum saldo informado." : "Sem histórico de preços."}</p>}
    </section>
  );
}
