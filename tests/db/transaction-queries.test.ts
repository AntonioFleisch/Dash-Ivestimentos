import { beforeAll, expect, it, vi } from "vitest";
import { requireSession } from "@/lib/auth/session";
import type { Db } from "@/lib/db/create";
import { accounts, assets, transactions, type NewAsset, type NewTransaction } from "@/lib/db/schema";
import { getAssetDetail, listAllTransactions, listAssetOptions, listTransactions } from "@/lib/db/transaction-queries";
import { displayGroup } from "@/lib/domain/grouping";
import { createTestDb } from "../helpers/db";

vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
const query = { filtros: {}, ordem: "data_desc" } as const;
const accountId = crypto.randomUUID();
const otherAccount = crypto.randomUUID();
const bond = crypto.randomUUID();
const otherAsset = crypto.randomUUID();
const namesakes = [crypto.randomUUID(), crypto.randomUUID()].sort();
const personal = { portfolioId: "pessoal", connectorId: "manual" };
const demo = { portfolioId: "demo", connectorId: "demo" };
const ids = Array.from({ length: 60 }, () => crypto.randomUUID());
let db: Db;

beforeAll(async () => {
  db = await createTestDb();
  await db.insert(accounts).values([
    { ...personal, id: accountId, descricao: "Principal", institutionId: "rico" },
    { ...demo, id: otherAccount, descricao: "Outra", institutionId: "rico" },
  ]);
  const asset: NewAsset = {
    ...personal, id: bond, nome: "Tesouro", classe: "tesouro", moeda: "BRL", natureza: "renda_fixa", exposicao: "nacional",
  };
  await db.insert(assets).values([
    asset, { ...asset, ...demo, id: otherAsset },
    ...namesakes.map((id) => ({ ...asset, id, nome: "Ágil" })),
  ]);
  const deposit = (id: string): NewTransaction => ({
    ...personal, id, accountId, data: "2026-01-02", tipo: "aporte", valor: "10", moeda: "BRL",
    fluxo: "externo", hash: id, sourceRef: id,
  });
  await db.insert(transactions).values([
    ...ids.map(deposit),
    { ...deposit(crypto.randomUUID()), ...demo, accountId: otherAccount },
    { ...deposit(crypto.randomUUID()), data: "2099-01-01", assetId: bond, valor: "2" },
    { ...deposit(crypto.randomUUID()), tipo: "transferencia", fluxo: "interno", quantidade: "-3",
      data: "2025-12-31", valor: null, transferRef: crypto.randomUUID() },
  ]);
}, 60000);

it("recusa as quatro consultas sem acessar o banco quando não há sessão", async () => {
  const get = vi.fn(() => { throw new Error("Acesso indevido"); });
  const blocked = new Proxy(db, { get });
  vi.mocked(requireSession).mockRejectedValue(new Error("Sem sessão"));
  try {
    await expect(listTransactions(blocked, "pessoal", query, 1, 25)).rejects.toThrow("Sem sessão");
    await expect(listAllTransactions(blocked, "pessoal", query)).rejects.toThrow("Sem sessão");
    await expect(getAssetDetail(blocked, "pessoal", "x")).rejects.toThrow("Sem sessão");
    await expect(listAssetOptions(blocked, "pessoal")).rejects.toThrow("Sem sessão");
    expect(get).not.toHaveBeenCalled();
  } finally {
    vi.mocked(requireSession).mockReset();
  }
});

it("desempata 60 linhas por ID, aplica datas inclusivas e limita as páginas", async () => {
  const q = { ...query, filtros: { de: "2026-01-02", ate: "2026-01-02" } };
  const page = (n: number) => listTransactions(db, "pessoal", q, n, 25);
  const pages = await Promise.all([page(0), page(2), page(99)]);
  expect(pages.map((p) => [p.pagina, p.total])).toEqual([[1, 60], [2, 60], [3, 60]]);
  expect(pages.flatMap((p) => p.linhas.map((t) => t.id))).toEqual([...ids].sort());
  expect(await page(-5)).toEqual(pages[0]);
});

it.each(["valor_asc", "valor_desc"] as const)("ordena numericamente com nulos por último em %s", async (ordem) => {
  const rows = await listAllTransactions(db, "pessoal", { ...query, ordem });
  expect(rows).toHaveLength(62);
  expect(rows.at(-1)?.valor).toBeNull();
  expect(rows[ordem === "valor_asc" ? 0 : 60]).toMatchObject({ data: "2099-01-01", valor: "2.0000000000" });
});

it("agrupa Tesouro da Rico separadamente do caixa, sem dados da demo", async () => {
  const group = displayGroup("tesouro", { institutionId: "rico" });
  const byGroup = (id: string) => listAllTransactions(db, "pessoal", { ...query, filtros: { agrupamento: [id] } });
  const bonds = await byGroup(group);
  expect(bonds).toHaveLength(1);
  expect(bonds[0]).toMatchObject({ agrupamento: "tesouro_direto", assetId: bond, origem: "Lançamentos manuais" });
  const cash = await byGroup("rico");
  expect(cash).toHaveLength(61);
  expect(cash.every((t) => t.assetId === null && t.conta === "Principal")).toBe(true);
  expect(await listAllTransactions(db, "pessoal", { ...query, filtros: { assetId: bond } })).toEqual(bonds);
});

it("só consulta UUID válido e lista ativos da carteira por nome pt-BR e id", async () => {
  const get = vi.fn();
  expect(await getAssetDetail(new Proxy(db, { get }), "pessoal", "inválido")).toBeNull();
  expect(get).not.toHaveBeenCalled();
  expect(await getAssetDetail(db, "pessoal", otherAsset)).toBeNull();
  expect(await getAssetDetail(db, "pessoal", bond)).toMatchObject({ nome: "Tesouro" });
  expect((await listAssetOptions(db, "pessoal")).map((a) => a.id)).toEqual([...namesakes, bond]);
});
