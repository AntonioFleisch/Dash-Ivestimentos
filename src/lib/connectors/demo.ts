import { createHash } from "node:crypto";
import type { AssetRow, PositionSnapshotRow, TransactionRow } from "@/lib/db/schema";
import { isFixedIncomeClass, suggestNatureza } from "@/lib/domain/classification";
import { addMonths, daysBetween, endOfMonth } from "@/lib/domain/dates";
import { dec } from "@/lib/domain/decimal";
import { transactionHash } from "@/lib/domain/identity";
import { MOVEMENT_RULES, validateTransaction, validateTransferPair } from "@/lib/domain/movements";
import type {
  Account, Asset, AssetClasse, IsoDate, PortfolioDataset, Snapshot, Transaction,
} from "@/lib/domain/types";
import { createSimulatedProvider } from "@/lib/market/simulated";

export const DEMO_ANCHOR_DATE: IsoDate = "2026-11-30";
export const DEMO_SEED = 20261130;
const start = "2024-12-01";
const origin = { portfolioId: "demo", connectorId: "demo" } as const;

export interface DemoDataset extends PortfolioDataset {
  assets: (Asset & AssetRow)[];
  transactions: (Transaction & TransactionRow)[];
  snapshots: (Snapshot & PositionSnapshotRow)[];
}

function uuid(key: string) {
  const hex = createHash("sha256").update("demo:" + key).digest("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), "8" + hex.slice(13, 16),
    "a" + hex.slice(17, 20), hex.slice(20, 32)].join("-");
}

function account(key: string, institutionId: string, custodiante: string, descricao: string): Account {
  return { ...origin, id: uuid("account:" + key), institutionId, custodiante, descricao };
}

function asset(key: string, nome: string, classe: AssetClasse, details: Partial<AssetRow>): Asset & AssetRow {
  return {
    ticker: null, mercado: null, isin: null, emissor: null, vencimento: null, indexador: null,
    taxaContratada: null, percentualIndexador: null, spread: null, sourceId: null,
    exposicao: "nacional", ...details, ...origin,
    id: uuid("asset:" + key), nome, classe, natureza: suggestNatureza(classe), moeda: "BRL",
  };
}

export async function buildDemoDataset(): Promise<DemoDataset> {
  const rico = account("rico-1", "rico", "Rico", "Rico principal");
  const reserve = account("rico-2", "rico", "Rico", "Rico reserva");
  const nu = account("nu", "nubank", "Nubank", "Nubank");
  const mb = account("mb", "mercado_bitcoin", "Mercado Bitcoin", "Mercado Bitcoin");
  const stock = asset("acao", "Ação exemplo", "acao", { ticker: "DEMO3" });
  const fund = asset("fii", "Fundo imobiliário exemplo", "fii", { ticker: "FICT11" });
  const etf = asset("etf", "Fundo de índice exemplo", "etf", { ticker: "EXEM11" });
  const bdr = asset("bdr", "Certificado exemplo", "bdr", { ticker: "FICT34", exposicao: "internacional" });
  const coinA = asset("cripto-a", "Moeda digital A", "cripto", { ticker: "DCA" });
  const coinB = asset("cripto-b", "Moeda digital B", "cripto", { ticker: "DCB" });
  const selic = asset("selic", "Tesouro Selic", "tesouro", { indexador: "selic" });
  const ipca = asset("ipca", "Tesouro IPCA+", "tesouro", { indexador: "ipca", spread: "5" });
  const fixed = asset("pre", "Tesouro Prefixado", "tesouro", { indexador: "prefixado", taxaContratada: "10" });
  const liquid = asset("rdb-1", "RDB Reserva", "rdb", { indexador: "cdi", percentualIndexador: "100" });
  const term = asset("rdb-2", "RDB Prazo", "rdb", { indexador: "cdi", percentualIndexador: "105" });
  const assets = [stock, fund, etf, bdr, coinA, coinB, selic, ipca, fixed, liquid, term];
  const ds: DemoDataset = {
    portfolioId: "demo", accounts: [rico, reserve, nu, mb], assets,
    transactions: [], snapshots: [], prices: [],
    institutions: [
      { id: "rico", nome: "Rico", cor: "#617C92" },
      { id: "tesouro_direto", nome: "Tesouro Direto", cor: "#758D80" },
      { id: "nubank", nome: "Nubank", cor: "#B39E7D" },
      { id: "mercado_bitcoin", nome: "Mercado Bitcoin", cor: "#505866" },
    ],
  };

  const market = [
    [stock, "24"], [fund, "95"], [etf, "125"], [bdr, "40"], [coinA, "18000"], [coinB, "720"],
  ] as const;
  const provider = createSimulatedProvider({
    seed: DEMO_SEED,
    instruments: Object.fromEntries(market.map(([a, precoInicial]) => [
      a.id, { precoInicial, moeda: a.moeda, diasUteis: a.classe !== "cripto" },
    ])),
  });
  for (const [a] of market) {
    const quotes = await provider.getDailyPrices({ instrumentKey: a.id, from: start, to: DEMO_ANCHOR_DATE });
    ds.prices.push(...quotes.map((q) => ({ ...q, assetId: a.id, fonte: provider.fonte })));
  }

  function record(
    data: IsoDate, account: Account, tipo: Transaction["tipo"], a: Asset | null,
    valor: string | null, quantidade: string | null = null, precoUnitario: string | null = null,
    transferRef: string | null = null,
  ) {
    const sourceRef = "demo:" + (ds.transactions.length + 1);
    const t = {
      ...origin, id: uuid(sourceRef), accountId: account.id, assetId: a?.id ?? null,
      data, tipo, quantidade, precoUnitario, valor, taxas: null, moeda: "BRL",
      fluxo: MOVEMENT_RULES[tipo].fluxo, transferRef, sourceRef, syncRunId: null,
      hash: transactionHash({ connectorId: "demo", accountId: account.id, sourceRef }),
    };
    const errors = validateTransaction(t, a);
    if (errors.length) throw new Error(errors.join(" "));
    ds.transactions.push(t);
    return t;
  }

  function trade(date: IsoDate, account: Account, a: Asset, quantity: string) {
    const quote = ds.prices.find((p) => p.assetId === a.id && p.data === date);
    if (!quote) throw new Error("Cotação de demonstração ausente.");
    const q = dec(quantity);
    record(date, account, q.isNegative() ? "venda" : "compra", a,
      q.abs().times(quote.valor).toFixed(), quantity, quote.valor);
  }

  record(start, rico, "aporte", null, "30000");
  record(start, mb, "aporte", null, "5000");
  trade("2024-12-02", rico, stock, "150");
  trade("2024-12-03", rico, fund, "30");
  trade("2024-12-04", rico, etf, "25");
  trade("2024-12-05", rico, bdr, "60");
  trade("2024-12-07", mb, coinA, "0.12");
  trade("2024-12-08", mb, coinB, "1.5");
  record("2024-12-09", rico, "compra", selic, "3500");
  record("2024-12-10", rico, "compra", ipca, "3000");
  record("2024-12-11", rico, "compra", fixed, "4000");
  record("2024-12-12", nu, "aporte", liquid, "2500");
  record("2024-12-13", nu, "aporte", term, "5000");
  for (let month = 1; month < 24; month++) {
    record(addMonths("2024-12-15", month), rico, "provento", fund, "19.50");
  }
  record("2025-02-05", rico, "taxa", null, "5");
  trade("2025-03-10", rico, stock, "-25");
  record("2025-04-14", nu, "aporte", liquid, "750");
  const ref = uuid("transfer:1");
  const out = record("2025-06-10", rico, "transferencia", stock, null, "-40", null, ref);
  const incoming = record("2025-06-10", reserve, "transferencia", stock, null, "40", null, ref);
  const errors = validateTransferPair(out, incoming);
  if (errors.length) throw new Error(errors.join(" "));
  record("2025-09-12", rico, "resgate", null, "500");
  trade("2026-01-19", reserve, stock, "-10");
  record("2026-03-17", nu, "resgate", liquid, "800");
  trade("2026-05-25", mb, coinB, "-0.25");
  record("2026-08-06", rico, "venda", selic, "1000");
  ds.transactions.sort((a, b) => a.data.localeCompare(b.data));
  addFixedIncomeSnapshots(ds);
  return ds;
}

function addFixedIncomeSnapshots(ds: DemoDataset) {
  const monthEnds = Array.from({ length: 24 }, (_, i) => endOfMonth(addMonths(start, i)));
  for (const a of ds.assets.filter((item) => isFixedIncomeClass(item.classe))) {
    const history = ds.transactions.filter((t) => t.assetId === a.id);
    const first = history[0];
    if (!first) continue;
    const dates = new Set([...monthEnds, ...history.map((t) => t.data)]);
    let previous = first.data;
    let balance = dec("0");
    // Crescimento diário fictício sobre o saldo anterior, antes dos fluxos do dia.
    const factor = dec(a.percentualIndexador === "105" ? "1.000273" : "1.00026");
    for (const data of [...dates].sort()) {
      if (data < first.data) continue;
      balance = balance.times(factor.pow(daysBetween(previous, data)));
      for (const t of history) {
        if (t.data !== data || t.valor === null) continue;
        balance = t.tipo === "resgate" || t.tipo === "venda" ? balance.minus(t.valor) : balance.plus(t.valor);
      }
      ds.snapshots.push({
        ...origin, id: uuid("snapshot:" + a.id + ":" + data), data, assetId: a.id,
        accountId: first.accountId, quantidade: null, saldoInformado: balance.toFixed(10),
      });
      previous = data;
    }
  }
}
