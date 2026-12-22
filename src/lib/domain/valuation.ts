import { CASH_CLASSIFICATION, isFixedIncomeClass, isMarketClass } from "./classification";
import { daysBetween } from "./dates";
import { dec, toDecimalString } from "./decimal";
import { displayGroup } from "./grouping";
import { cashEffect } from "./movements";
import { averageCost, cashBalance, latestSnapshot, marketQuantity } from "./positions";
import { FIXED_INCOME_STALE_DAYS, MARKET_STALE_DAYS, pickPrice } from "./prices";
import type {
  Account, Asset, Classe, DecimalString, Exposicao, Indexador, InstitutionId,
  IsoDate, Natureza, PortfolioDataset, Snapshot, Transaction,
} from "./types";

export type ValuationStatus = "avaliada" | "zerada" | "sem_avaliacao" | "nao_avaliada_brl";
export type Alert =
  | { tipo: "desatualizado"; desde: IsoDate }
  | { tipo: "divergencia_snapshot"; quantidadeCalculada: DecimalString; quantidadeInformada: DecimalString; data: IsoDate }
  | { tipo: "quantidade_negativa" }
  | { tipo: "sem_preco" }
  | { tipo: "sem_saldo" }
  | { tipo: "caixa_negativo"; saldoCalculado: DecimalString };

export interface PositionValuation {
  tipo: "ativo" | "caixa";
  accountId: string;
  assetId: string | null;
  nome: string;
  classificacao: { classe: Classe; natureza: Natureza; exposicao: Exposicao; indexador: Indexador | null };
  institutionId: InstitutionId;
  agrupamento: InstitutionId;
  moeda: string;
  quantidade: DecimalString | null;
  precoUnitario: DecimalString | null;
  precoMedio: DecimalString | null;
  valor: DecimalString | null;
  status: ValuationStatus;
  dataValor: IsoDate | null;
  fonte: string | null;
  desatualizada: boolean;
  alertas: Alert[];
}

export interface GroupTotal {
  agrupamento: InstitutionId;
  valor: DecimalString;
  numPosicoes: number;
  parcial: boolean;
}

export interface PortfolioValuation {
  dataReferencia: IsoDate;
  patrimonio: DecimalString;
  parcial: boolean;
  posicoes: PositionValuation[];
  porAgrupamento: GroupTotal[];
}

function position(account: Account, asset: Asset | null, moeda: string): PositionValuation {
  const classificacao = asset ? {
    classe: asset.classe, natureza: asset.natureza, exposicao: asset.exposicao, indexador: asset.indexador,
  } : CASH_CLASSIFICATION;
  return {
    tipo: asset ? "ativo" : "caixa", accountId: account.id, assetId: asset?.id ?? null,
    nome: asset?.nome ?? `Saldo em conta — ${account.descricao}`, classificacao,
    institutionId: account.institutionId, agrupamento: displayGroup(classificacao.classe, account),
    moeda, quantidade: null, precoUnitario: null, precoMedio: null, valor: null,
    status: moeda === "BRL" ? "sem_avaliacao" : "nao_avaliada_brl",
    dataValor: null, fonte: null, desatualizada: false, alertas: [],
  };
}

function setValue(p: PositionValuation, value: DecimalString) {
  if (p.status !== "nao_avaliada_brl") {
    p.valor = toDecimalString(dec(value));
    p.status = "avaliada";
  }
}

function markStale(p: PositionValuation, refDate: IsoDate, limit: number) {
  if (p.dataValor && daysBetween(p.dataValor, refDate) > limit) {
    p.desatualizada = true;
    p.alertas.push({ tipo: "desatualizado", desde: p.dataValor });
  }
}

function valueFixedIncome(p: PositionValuation, snapshot: Snapshot | null, refDate: IsoDate) {
  p.quantidade = snapshot?.quantidade ?? null;
  if (snapshot?.saldoInformado == null) {
    p.alertas.push({ tipo: "sem_saldo" });
    return;
  }
  p.dataValor = snapshot.data;
  p.fonte = snapshot.connectorId;
  setValue(p, snapshot.saldoInformado);
  markStale(p, refDate, FIXED_INCOME_STALE_DAYS);
}

function valueMarket(
  p: PositionValuation, assetId: string, history: Transaction[], snapshots: Snapshot[],
  prices: PortfolioDataset["prices"], refDate: IsoDate,
) {
  // Snapshot isolado não comprova posição zerada e nunca fornece quantidade para avaliação.
  if (!history.some((t) => t.accountId === p.accountId)) return;
  p.quantidade = marketQuantity(history, p.accountId, assetId, refDate);
  const quantity = dec(p.quantidade);
  if (quantity.isZero()) {
    p.status = "zerada";
    return;
  }
  for (const s of snapshots) {
    if (s.quantidade === null || !history.some((t) => t.accountId === p.accountId && t.data <= s.data)) continue;
    const calculated = marketQuantity(history, p.accountId, assetId, s.data);
    if (!dec(calculated).eq(s.quantidade)) {
      p.alertas.push({
        tipo: "divergencia_snapshot", quantidadeCalculada: calculated,
        quantidadeInformada: s.quantidade, data: s.data,
      });
    }
  }
  if (quantity.lt("0")) {
    p.alertas.push({ tipo: "quantidade_negativa" });
    return;
  }
  p.precoMedio = averageCost(history, p.accountId, assetId, refDate);
  const price = pickPrice(prices, assetId, refDate);
  if (!price) {
    p.alertas.push({ tipo: "sem_preco" });
    return;
  }
  p.dataValor = price.data;
  p.fonte = price.fonte;
  p.precoUnitario = price.valor;
  if (price.moeda !== "BRL") p.status = "nao_avaliada_brl";
  else setValue(p, toDecimalString(quantity.times(price.valor)));
  markStale(p, refDate, MARKET_STALE_DAYS);
}

function totals(posicoes: PositionValuation[], dataReferencia: IsoDate): PortfolioValuation {
  const groups = new Map<InstitutionId, GroupTotal>();
  for (const p of posicoes) {
    const agrupamento = p.agrupamento;
    const group = groups.get(agrupamento) ?? { agrupamento, valor: "0", numPosicoes: 0, parcial: false };
    group.numPosicoes++;
    if (p.valor === null) group.parcial = true;
    else group.valor = toDecimalString(dec(group.valor).plus(p.valor));
    groups.set(agrupamento, group);
  }
  const porAgrupamento = [...groups.values()];
  const total = porAgrupamento.reduce((sum, g) => sum.plus(g.valor), dec("0"));
  return {
    dataReferencia, patrimonio: toDecimalString(total), parcial: porAgrupamento.some((g) => g.parcial),
    posicoes, porAgrupamento,
  };
}

export function valuePortfolio(ds: PortfolioDataset, refDate: IsoDate): PortfolioValuation {
  const positions: PositionValuation[] = [];
  const accounts = ds.accounts.filter((a) => a.portfolioId === ds.portfolioId);
  const accountIds = new Set(accounts.map((a) => a.id));
  const assets = ds.assets.filter((a) => a.portfolioId === ds.portfolioId);
  const byId = new Map(assets.map((a) => [a.id, a]));
  const transactions = ds.transactions.filter((t) =>
    t.data <= refDate && accountIds.has(t.accountId) && (t.assetId === null || byId.has(t.assetId)),
  );

  for (const asset of assets) {
    const history = transactions.filter((t) => t.assetId === asset.id);
    const snapshots = ds.snapshots.filter((s) => s.data <= refDate && s.assetId === asset.id);
    for (const account of accounts) {
      const observed = snapshots.filter((s) => s.accountId === account.id);
      if (!observed.length && !history.some((t) => t.accountId === account.id)) continue;
      const p = position(account, asset, asset.moeda);
      if (isMarketClass(asset.classe)) {
        valueMarket(p, asset.id, history, observed, ds.prices, refDate);
      } else if (isFixedIncomeClass(asset.classe)) {
        valueFixedIncome(p, latestSnapshot(observed, account.id, asset.id, refDate), refDate);
      }
      if (p.status !== "zerada") positions.push(p);
    }
  }

  for (const account of accounts) {
    const history = transactions.filter((t) => t.accountId === account.id);
    const currencies = new Set<string>();
    for (const t of history) {
      const classe = t.assetId === null ? null : byId.get(t.assetId)?.classe ?? null;
      if (!dec(cashEffect(t, classe)).isZero()) currencies.add(t.moeda);
    }
    for (const moeda of currencies) {
      const balance = cashBalance(history, assets, account.id, moeda, refDate);
      if (dec(balance).isZero()) continue;
      const p = position(account, null, moeda);
      p.fonte = "movimentações";
      p.dataValor = refDate;
      if (dec(balance).lt("0")) p.alertas.push({ tipo: "caixa_negativo", saldoCalculado: balance });
      else setValue(p, balance);
      positions.push(p);
    }
  }
  return totals(positions, refDate);
}

export function patrimonySeries(ds: PortfolioDataset, dates: IsoDate[]) {
  return dates.map((data) => {
    const { patrimonio, parcial } = valuePortfolio(ds, data);
    return { data, patrimonio, parcial };
  });
}
