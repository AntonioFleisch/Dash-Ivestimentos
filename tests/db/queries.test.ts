import { beforeAll, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { requireSession } from "@/lib/auth/session";
import { DEMO_ANCHOR_DATE } from "@/lib/connectors/demo";
import { deleteDemoPortfolio, replaceDemoPortfolio } from "@/lib/connectors/demo-seed";
import { createAccount, createAsset, createTransaction } from "@/lib/connectors/manual";
import { accountInput, assetInput, transactionInput } from "@/lib/connectors/manual-schemas";
import type { Db } from "@/lib/db/create";
import * as queries from "@/lib/db/queries";
import { portfolios, prices, syncRuns, transactions } from "@/lib/db/schema";
import { valuePortfolio } from "@/lib/domain/valuation";
import { createTestDb } from "../helpers/db";

vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
let db: Db;

beforeAll(async () => {
  db = await createTestDb();
}, 30000);

it("todas as queries exigem sessão antes do primeiro acesso ao banco", async () => {
  const get = vi.fn(() => { throw new Error("Acesso indevido"); });
  const blocked = new Proxy(db, { get });
  vi.mocked(requireSession).mockRejectedValue(new Error("Sem sessão"));
  for (const query of Object.values(queries)) {
    await expect(query(blocked, "pessoal", DEMO_ANCHOR_DATE)).rejects.toThrow("Sem sessão");
  }
  expect(get).not.toHaveBeenCalled();
  vi.mocked(requireSession).mockReset();
});

it("isola carteiras com o mesmo ticker, repete o seed e apaga apenas a demo", async () => {
  vi.mocked(requireSession).mockResolvedValue({ expiresAt: new Date() });
  const account = await createAccount(db, accountInput.parse({ institutionId: "rico", descricao: "Conta" }));
  const stock = await createAsset(db, assetInput.parse({
    nome: "Ação pessoal", ticker: "DEMO3", classe: "acao", natureza: "renda_variavel", exposicao: "nacional",
  }));
  await createTransaction(db, transactionInput.parse({
    accountId: account.id, assetId: stock.id, data: "2025-01-01", tipo: "compra", quantidade: "1", valor: "1",
  }));
  await db.insert(prices).values({ assetId: stock.id, data: "2025-01-01", valor: "1", moeda: "BRL", fonte: "manual" });
  const personal = () => queries.getPortfolioDataset(db, "pessoal", DEMO_ANCHOR_DATE);
  const before = await personal();
  expect(before.assets).toHaveLength(1);
  expect(before.prices).toHaveLength(1);
  expect(await queries.listInstitutions(db)).toHaveLength(4);
  const now = new Date();
  const demoMovements = () => db.select({ hash: transactions.hash, syncRunId: transactions.syncRunId })
    .from(transactions).where(eq(transactions.portfolioId, "demo")).orderBy(transactions.hash);
  const counts = await replaceDemoPortfolio(db, now);
  const originalHashes = (await demoMovements()).map((t) => t.hash);
  const first = await queries.getPortfolioDataset(db, "demo", DEMO_ANCHOR_DATE);
  expect(first.assets.find((a) => a.ticker === stock.ticker)?.id).toBeDefined();
  expect(valuePortfolio(first, DEMO_ANCHOR_DATE).parcial).toBe(false);
  expect(await personal()).toEqual(before);
  expect(await replaceDemoPortfolio(db, now)).toEqual(counts);
  const second = await queries.getPortfolioDataset(db, "demo", DEMO_ANCHOR_DATE);
  const runs = await db.select().from(syncRuns).where(eq(syncRuns.portfolioId, "demo"));
  expect(runs).toHaveLength(1);
  expect(runs[0]).toMatchObject({ resultado: "sucesso", connectorId: "demo" });
  const movements = await demoMovements();
  expect(movements.map((t) => t.hash)).toEqual(originalHashes);
  expect(new Set(originalHashes).size).toBe(counts.transacoes);
  expect(movements.every((t) => t.syncRunId === runs[0]!.id)).toBe(true);
  expect(second.snapshots).toHaveLength(counts.snapshots);
  expect(second.prices).toHaveLength(counts.precos);
  expect(typeof second.prices[0]!.valor).toBe("string");
  expect(await personal()).toEqual(before);

  const cutoff = "2025-02-01";
  const early = await queries.getPortfolioDataset(db, "demo", cutoff);
  for (const field of ["prices", "transactions", "snapshots"] as const) {
    expect(early[field].length).toBeGreaterThan(0);
    expect(early[field].length).toBeLessThan(second[field].length);
    expect(early[field].every((row) => row.data <= cutoff)).toBe(true);
  }
  const overview = await queries.getConnectorOverview(db, "demo");
  expect(overview).toHaveLength(4);
  expect(overview.find((o) => o.connector.id === "demo")?.status.ultimoSucesso).toEqual(runs[0]);
  await deleteDemoPortfolio(db);
  expect(await personal()).toEqual(before);
  expect(await queries.getPortfolioDataset(db, "demo", DEMO_ANCHOR_DATE)).toMatchObject({
    accounts: [], assets: [], prices: [], transactions: [], snapshots: [],
  });
  expect(await db.select().from(syncRuns)).toHaveLength(0);
  expect(await db.select().from(portfolios)).toHaveLength(2);
}, 30000);
