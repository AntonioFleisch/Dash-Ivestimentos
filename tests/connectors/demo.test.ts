import { expect, it } from "vitest";
import { buildDemoDataset, DEMO_ANCHOR_DATE } from "@/lib/connectors/demo";
import { isFixedIncomeClass, validateClassification } from "@/lib/domain/classification";
import { endOfMonth } from "@/lib/domain/dates";
import { dec } from "@/lib/domain/decimal";
import { transactionHash } from "@/lib/domain/identity";
import { validateTransaction, validateTransferPair } from "@/lib/domain/movements";
import { cashBalance, marketQuantity } from "@/lib/domain/positions";
import { valuePortfolio } from "@/lib/domain/valuation";
import { createSimulatedProvider } from "@/lib/market/simulated";
import { defaultReferenceDate, parsePortfolioId } from "@/lib/portfolio";

it("reconhece apenas as carteiras válidas e usa a data civil de São Paulo na pessoal", () => {
  expect(["demo", "pessoal", "Demo", null, {}].map(parsePortfolioId)).toEqual(["demo", "pessoal", null, null, null]);
  const now = new Date("2026-12-05T01:00:00Z");
  expect(defaultReferenceDate("demo", now)).toBe("2026-11-30");
  expect(defaultReferenceDate("pessoal", now)).toBe("2026-12-04");
});

it("simula séries repetíveis, positivas, com duas casas e o calendário de cada instrumento", async () => {
  const settings = { precoInicial: "1", moeda: "BRL", diasUteis: true };
  const config = { seed: 42, instruments: { a: settings, b: { ...settings, diasUteis: false } } };
  const provider = createSimulatedProvider(config);
  const req = { from: "2026-11-27", to: DEMO_ANCHOR_DATE, instrumentKey: "a" };
  const quotes = await provider.getDailyPrices(req);
  expect(quotes).toEqual(await createSimulatedProvider(config).getDailyPrices(req));
  expect(quotes.map((q) => q.data)).toEqual([req.from, req.to]);
  const daily = await provider.getDailyPrices({ ...req, instrumentKey: "b" });
  expect(daily).toHaveLength(4);
  for (const q of [...quotes, ...daily]) {
    expect(q.valor).toMatch(/^\d+\.\d{2}$/);
    expect(dec(q.valor).gt("0")).toBe(true);
  }
});

it("gera os mesmos dados válidos e não vende a descoberto nem deixa caixa negativo", async () => {
  const ds = await buildDemoDataset();
  expect(ds).toEqual(await buildDemoDataset());
  const { accounts, assets, transactions, snapshots, prices } = ds;
  expect([...accounts, ...assets].every((row) => row.connectorId === "demo")).toBe(true);
  expect(accounts.filter((a) => a.institutionId === "rico")).toHaveLength(2);
  for (const a of assets) {
    expect(validateClassification(a)).toEqual([]);
    if (isFixedIncomeClass(a.classe)) {
      const history = snapshots.filter((s) => s.assetId === a.id);
      expect(history.filter((s) => endOfMonth(s.data) === s.data)).toHaveLength(24);
      expect(history.at(-1)?.data).toBe(DEMO_ANCHOR_DATE);
      for (const [i, s] of history.entries()) {
        if (!i) continue;
        const withdrawal = transactions.some((t) => t.assetId === a.id && t.data === s.data &&
          (t.tipo === "resgate" || t.tipo === "venda"));
        expect(dec(s.saldoInformado!).lt(history[i - 1]!.saldoInformado!)).toBe(withdrawal);
      }
    } else {
      expect(prices.some((p) => p.assetId === a.id && p.fonte === "simulado" && p.data === DEMO_ANCHOR_DATE)).toBe(true);
    }
  }
  for (const t of transactions) {
    const asset = assets.find((a) => a.id === t.assetId) ?? null;
    expect(validateTransaction(t, asset)).toEqual([]);
    expect(t.hash).toBe(transactionHash(t));
    if (asset && isFixedIncomeClass(asset.classe)) {
      expect(snapshots).toContainEqual(expect.objectContaining({ data: t.data, assetId: t.assetId, accountId: t.accountId }));
      if (asset.classe === "tesouro") {
        expect(accounts.find((a) => a.id === t.accountId)).toMatchObject({ institutionId: "rico", custodiante: "Rico" });
      }
    }
  }
  const transfers = new Set(transactions.flatMap((t) => t.transferRef ? [t.transferRef] : []));
  expect(transfers.size).toBeGreaterThan(0);
  for (const ref of transfers) {
    const pair = transactions.filter((t) => t.transferRef === ref);
    expect(pair).toHaveLength(2);
    expect(validateTransferPair(pair[0]!, pair[1]!)).toEqual([]);
  }
  for (const date of new Set(transactions.map((t) => t.data))) {
    for (const account of accounts) {
      expect(dec(cashBalance(transactions, assets, account.id, "BRL", date)).gte("0")).toBe(true);
      for (const a of assets) {
        expect(dec(marketQuantity(transactions, account.id, a.id, date)).gte("0")).toBe(true);
      }
    }
  }
  const valuation = valuePortfolio(ds, DEMO_ANCHOR_DATE);
  expect(valuation.porAgrupamento.map((g) => g.agrupamento).sort()).toEqual(["mercado_bitcoin", "nubank", "rico", "tesouro_direto"]);
  expect(valuation.parcial).toBe(false);
  expect(valuation.posicoes.every((p) => !p.desatualizada && !p.alertas.length)).toBe(true);
});
