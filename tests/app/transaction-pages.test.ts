import { createElement, type ReactElement } from "react";
import { prerender } from "react-dom/static";
import { beforeAll, expect, it, vi } from "vitest";
import AssetPage from "@/app/(app)/ativos/[id]/page";
import TransactionsPage from "@/app/(app)/movimentacoes/page";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { accounts, assets, positionSnapshots, transactions, type NewAsset, type NewTransaction } from "@/lib/db/schema";
import { createTestDb } from "../helpers/db";

vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ getDb: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "pessoal" }) }) }));

const missing = crypto.randomUUID();
const shared = crypto.randomUUID();
const foreign = crypto.randomUUID();
const other = crypto.randomUUID();
const empty = crypto.randomUUID();

beforeAll(async () => {
  const db = await createTestDb();
  vi.mocked(getDb).mockReturnValue(db);
  vi.mocked(requireSession).mockResolvedValue({ expiresAt: new Date() });
  const origin = { portfolioId: "pessoal", connectorId: "manual" };
  const accountId = crypto.randomUUID();
  const second = crypto.randomUUID();
  await db.insert(accounts).values([
    { ...origin, id: accountId, descricao: "Principal", institutionId: "rico" },
    { ...origin, id: second, descricao: "Reserva", institutionId: "nubank" },
  ]);
  const asset: NewAsset = {
    ...origin, id: missing, nome: "Aplicação", classe: "rdb", natureza: "renda_fixa", exposicao: "nacional", moeda: "BRL",
  };
  await db.insert(assets).values([
    asset, { ...asset, id: shared, nome: "Duas contas" }, { ...asset, id: foreign, nome: "Exterior", moeda: "USD" },
    { ...asset, id: other, nome: "Outra carteira", portfolioId: "demo", connectorId: "demo" },
    { ...asset, id: empty, nome: "Ação", classe: "acao", natureza: "renda_variavel" },
  ]);
  const snapshot = { ...origin, data: "2025-01-02", accountId, assetId: shared };
  await db.insert(positionSnapshots).values([
    { ...snapshot, id: crypto.randomUUID(), saldoInformado: "120.01" },
    { ...snapshot, id: crypto.randomUUID(), accountId: second, saldoInformado: "30.02" },
    { ...snapshot, id: crypto.randomUUID(), assetId: foreign, saldoInformado: "1234.56" },
  ]);
  const movement = (): NewTransaction => ({
    ...origin, id: crypto.randomUUID(), accountId, tipo: "aporte", data: "2025-01-01", moeda: "BRL",
    valor: "100", fluxo: "externo", hash: crypto.randomUUID(), sourceRef: crypto.randomUUID(),
  });
  const transfer = {
    ...movement(), tipo: "transferencia", fluxo: "interno", transferRef: crypto.randomUUID(), valor: null,
  } as const;
  await db.insert(transactions).values([
    { ...movement(), assetId: missing },
    { ...transfer, quantidade: "-500" },
    { ...transfer, id: crypto.randomUUID(), hash: crypto.randomUUID(), accountId: second, quantidade: "500" },
    { ...movement(), tipo: "provento", fluxo: "nenhum", moeda: "USD", valor: "1234.56", assetId: foreign },
  ]);
}, 60000);

async function html(element: ReactElement) {
  const { prelude } = await prerender(element);
  return (await new Response(prelude).text()).replaceAll("<!-- -->", "");
}

function assetPage(id: string) {
  return html(createElement(AssetPage, { params: Promise.resolve({ id }) }));
}

it("protege ambas as páginas antes de obter o banco", async () => {
  vi.mocked(getDb).mockClear();
  vi.mocked(requireSession).mockRejectedValueOnce(new Error("login")).mockRejectedValueOnce(new Error("login"));
  await expect(AssetPage({ params: Promise.resolve({ id: "x" }) })).rejects.toThrow("login");
  await expect(TransactionsPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("login");
  expect(getDb).not.toHaveBeenCalled();
});

it("não inventa um saldo para aplicação sem avaliação", async () => {
  const page = await assetPage(missing);
  expect(page).toContain("Sem avaliação");
  expect(page).toContain("Nenhum saldo informado.");
  expect(page).not.toContain("R$ 0,00");
});

it("soma duas instituições em um único total", async () => {
  const page = await assetPage(shared);
  expect(page.match(/Valor total/g)).toHaveLength(1);
  expect(page).toContain("R$ 150,03");
  expect(page).toContain("Principal (BRL)");
  expect(page).toContain("Reserva (BRL)");
});

it("renderiza a mensagem na carteira errada e volta a mostrar o ativo sem lançar notFound", async () => {
  for (const id of [other, "x", crypto.randomUUID()]) {
    const page = await assetPage(id);
    expect(page).toContain("Página não encontrada nesta carteira.");
    expect(page).toContain('href="/carteira"');
    expect(page).not.toContain("Outra carteira");
  }
  expect(await assetPage(shared)).toContain("Duas contas");
});

it("indica quando não há posição nem histórico de mercado", async () => {
  const page = await assetPage(empty);
  expect(page).toContain("Sem posição em");
  expect(page).toContain("Sem histórico de preços.");
});

it("identifica a moeda da renda fixa no gráfico e não atribui reais à posição em USD", async () => {
  const page = await assetPage(foreign);
  expect(page).toContain("Sem conversão para BRL");
  expect(page).toContain("Principal (USD)");
  expect(page).not.toContain("R$");
});

it("mostra a transferência com sinal, o provento em USD e o link comum do CSV", async () => {
  const searchParams = Promise.resolve({ pagina: "1.5", de: "0000-01-01", ate: "2026-02-31", ativo: "x", ordem: "valor_desc" });
  const page = await html(createElement(TransactionsPage, { searchParams }));
  expect(page).toContain("-R$ 500,00");
  expect(page).toContain("USD 1.234,56");
  expect(page).toContain('href="/movimentacoes/exportar?ordem=valor_desc"');
  expect(page).not.toMatch(/<a [^>]*\bdownload[ =>]/);
});

it("oferece limpar os filtros quando não há correspondências", async () => {
  const page = await html(createElement(TransactionsPage, { searchParams: Promise.resolve({ tipo: "venda" }) }));
  expect(page).toContain("Nenhuma movimentação corresponde aos filtros.");
  expect(page).toContain("Limpar filtros");
});
