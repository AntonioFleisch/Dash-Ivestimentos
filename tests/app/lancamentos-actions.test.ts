import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import * as actions from "@/app/(app)/lancamentos/actions";
import {
  accountValues, assetValues, balanceValues, transactionValues, transferValues,
} from "@/app/(app)/lancamentos/initial-values";
import { GENERIC_ERROR, type ActionResult } from "@/lib/action-result";
import { requireSession } from "@/lib/auth/session";
import { getDb, type Db } from "@/lib/db/client";
import { listManualEntries } from "@/lib/db/entry-queries";
import { getPortfolioDataset } from "@/lib/db/queries";
import { accounts, assets, positionSnapshots, transactions } from "@/lib/db/schema";
import { dec } from "@/lib/domain/decimal";
import { valuePortfolio } from "@/lib/domain/valuation";
import { createTestDb } from "../helpers/db";

const get = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ get }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ getDb: vi.fn() }));

let db: Db;
beforeAll(async () => { db = await createTestDb(); }, 30000);
beforeEach(async () => {
  vi.clearAllMocks();
  vi.mocked(getDb).mockReturnValue(db);
  get.mockReturnValue({ value: "pessoal" });
  await db.delete(positionSnapshots);
  await db.delete(transactions);
  await db.delete(assets);
  await db.delete(accounts);
});

type Values = Record<string, string>;
function form(values: Values) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

async function save(action: (data: FormData) => Promise<ActionResult>, values: Values) {
  vi.mocked(revalidatePath).mockClear();
  expect(await action(form(values))).toMatchObject({ ok: true });
  expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
}

const data = "2026-01-01";
const cash = "saldo_em_conta";
const account = { institutionId: "nubank", descricao: "Conta A", custodiante: "Teste" };
const rdb = {
  nome: "Reserva", classe: "rdb", natureza: "renda_fixa", exposicao: "nacional", indexador: "cdi",
  moeda: "BRL", percentualIndexador: "100", taxaContratada: "1,234", spread: "-0,123456",
  mercado: "Teste", ticker: "TEST", isin: "Fictício", emissor: "Emissor", vencimento: "2030-12-01",
};
const entries = () => listManualEntries(db);

async function setup() {
  await save(actions.createAccount, account);
  await save(actions.createAccount, { ...account, descricao: "Conta B" });
  await save(actions.createAsset, rdb);
  const { contas, aplicacoes } = await entries();
  return { accountId: contas[0]!.id, other: contas[1]!.id, assetId: aplicacoes[0]!.id };
}

it.each(Object.entries(actions))("%s preserva o redirect, bloqueia demo e valida id antes do banco", async (name, action) => {
  const redirect = new Error("NEXT_REDIRECT");
  vi.mocked(requireSession).mockRejectedValueOnce(redirect);
  await expect(action(new FormData())).rejects.toBe(redirect);
  expect(get).not.toHaveBeenCalled();
  get.mockReturnValue({ value: "demo" });
  expect(await action(form({ id: randomUUID() }))).toEqual({
    ok: false, mensagem: "Lançamentos manuais só na carteira pessoal.",
  });
  if (!name.startsWith("create")) {
    get.mockReturnValue(undefined);
    expect(await action(form({ id: "inválido" }))).toEqual({ ok: false, mensagem: "Registro não encontrado." });
  }
  expect(getDb).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});

it("identifica campos com a mesma mensagem e exige direção para evento e ajuste", async () => {
  const result = await actions.createAsset(form({ ...rdb, taxaContratada: "1.234", spread: "1.234" }));
  expect(result.mensagem).toMatch(/^Taxa contratada: Valor ambíguo.*\nSpread: Valor ambíguo/);
  for (const tipo of ["evento_corporativo", "ajuste_manual"]) {
    const fields = { tipo, data, accountId: randomUUID(), assetId: randomUUID(), moeda: "BRL", quantidade: "1" };
    expect(await actions.createTransaction(form(fields))).toEqual({
      ok: false, mensagem: "Entrada ou saída: Escolha entrada ou saída.",
    });
  }
  expect(getDb).not.toHaveBeenCalled();
});

it("recusa aplicação em branco e moeda ausente antes de gravar", async () => {
  const { accountId, other } = await setup();
  const base = { data, valor: "15", assetId: "" };
  const error = { ok: false, mensagem: "Aplicação: Escolha a aplicação ou Saldo em conta." };
  for (const tipo of ["aporte", "resgate", "provento", "taxa"]) {
    expect(await actions.createTransaction(form({ ...base, accountId, tipo, moeda: "BRL" }))).toEqual(error);
  }
  expect(await actions.createTransfer(form({ ...base, fromAccountId: accountId, toAccountId: other }))).toEqual(error);
  expect(await actions.createTransaction(form({ ...base, accountId, tipo: "aporte", assetId: cash })))
    .toEqual({ ok: false, mensagem: "Moeda: Informe a moeda." });
  expect((await entries()).movimentacoes).toHaveLength(0);
});

it("RDB mantém histórico sem movimentos extras, permite correção e protege vínculos", async () => {
  const { accountId, assetId } = await setup();
  const base = { accountId, assetId, data };
  await save(actions.createTransaction, { ...base, tipo: "aporte", valor: "1000", moeda: "BRL" });
  await save(actions.createBalanceSnapshot, { ...base, saldoInformado: "1000" });
  await save(actions.createBalanceSnapshot, { ...base, data: "2099-02-01", saldoInformado: "1001,234" });
  const before = await entries();
  expect(before.movimentacoes).toHaveLength(1);
  expect(before.saldos).toHaveLength(2);
  expect(before.saldos[0]!.data).toBe("2099-02-01");
  await save(actions.updateAccount, accountValues(before.contas[0]!));
  await save(actions.updateAsset, assetValues(before.aplicacoes[0]!));
  const snapshot = balanceValues(before.saldos[0]!);
  await save(actions.updateBalanceSnapshot, snapshot);
  expect(await entries()).toEqual(before);
  await save(actions.updateBalanceSnapshot, { ...snapshot, data: "2026-02-01", saldoInformado: "1002,34" });
  const corrected = await entries();
  expect(corrected.saldos[0]!.data).toBe("2026-02-01");
  expect(dec(corrected.saldos[0]!.saldoInformado!).eq("1002.34")).toBe(true);
  expect(corrected.movimentacoes).toEqual(before.movimentacoes);
  expect(await actions.deleteAccount(form({ id: accountId }))).toEqual({
    ok: false, mensagem: "Exclua antes os lançamentos desta conta/aplicação.",
  });
  for (const { id } of before.saldos) await save(actions.deleteBalanceSnapshot, { id });
  expect(await entries()).toMatchObject({ saldos: [], movimentacoes: before.movimentacoes });
  await save(actions.deleteTransaction, { id: before.movimentacoes[0]!.id });
  await save(actions.deleteAsset, { id: assetId });
  await save(actions.deleteAccount, { id: accountId });
  expect((await entries()).contas).toHaveLength(1);
  expect(await entries()).toMatchObject({ aplicacoes: [], saldos: [], movimentacoes: [] });
});

it("preserva USD, mil unidades, casas decimais e sinal da saída ao editar", async () => {
  const { accountId } = await setup();
  await save(actions.createAsset, {
    nome: "Ação", classe: "acao", natureza: "renda_variavel", exposicao: "internacional", moeda: "USD",
  });
  const assetId = (await entries()).aplicacoes.find((a) => a.moeda === "USD")!.id;
  const base = { accountId, assetId, data, moeda: "USD" };
  await save(actions.createTransaction, {
    ...base, tipo: "compra", quantidade: "1000", valor: "1234", precoUnitario: "1,234", taxas: "0",
  });
  await save(actions.createTransaction, { ...base, tipo: "ajuste_manual", quantidade: "1,234", direcao: "saida" });
  const before = await entries();
  expect(before.movimentacoes).toHaveLength(2);
  for (const row of before.movimentacoes) {
    expect(row.moeda).toBe("USD");
    const input = transactionValues(row);
    if (row.tipo === "compra") expect(input.quantidade).toBe("1000");
    else expect(input).toMatchObject({ direcao: "saida", quantidade: "1,234" });
    await save(actions.updateTransaction, input);
  }
  expect(await entries()).toEqual(before);
});

it("transferência de caixa preserva patrimônio e regrava o par mudando só a referência", async () => {
  const { accountId, other } = await setup();
  const total = async () => valuePortfolio(await getPortfolioDataset(db, "pessoal", data), data).patrimonio;
  await save(actions.createTransaction, { data, accountId, tipo: "aporte", moeda: "BRL", valor: "150", assetId: cash });
  const deposit = (await entries()).movimentacoes[0]!;
  expect(deposit.assetId).toBeNull();
  await save(actions.updateTransaction, transactionValues(deposit));
  expect((await entries()).movimentacoes).toEqual([deposit]);
  expect(await total()).toBe("150");
  await save(actions.createTransfer, { data, fromAccountId: accountId, toAccountId: other, assetId: cash, valor: "50" });
  const pair = async () => (await entries()).movimentacoes.filter((t) => t.tipo === "transferencia");
  const before = await pair();
  expect(before).toHaveLength(2);
  expect(before.every((t) => t.assetId === null && t.transferRef === before[0]!.transferRef)).toBe(true);
  const out = before.find((t) => t.accountId === accountId)!;
  const incoming = before.find((t) => t.accountId === other)!;
  expect(dec(out.quantidade!).eq("-50")).toBe(true);
  expect(dec(incoming.quantidade!).eq("50")).toBe(true);
  expect(await total()).toBe("150");
  await save(actions.updateTransfer, transferValues(out, incoming));
  const after = await pair();
  expect(after[0]!.transferRef).not.toBe(out.transferRef);
  expect(after).toEqual(before.map((row) => ({ ...row, transferRef: after[0]!.transferRef })));
  await save(actions.deleteTransfer, { id: incoming.id });
  expect(await entries()).toMatchObject({ movimentacoes: [deposit] });
});

it("recusa editar ou excluir cadastros de outro conector", async () => {
  const { accountId, assetId } = await setup();
  await db.update(accounts).set({ connectorId: "b3_import" }).where(eq(accounts.id, accountId));
  await db.update(assets).set({ connectorId: "b3_import" }).where(eq(assets.id, assetId));
  const before = await entries();
  for (const action of [actions.updateAccount, actions.deleteAccount, actions.updateAsset, actions.deleteAsset]) {
    const isAccount = action === actions.updateAccount || action === actions.deleteAccount;
    const result = await action(form(isAccount ? { ...account, id: accountId } : { ...rdb, id: assetId }));
    expect(result).toEqual({ ok: false, mensagem: "Este registro veio de outra fonte e não pode ser alterado aqui." });
  }
  expect(await entries()).toEqual(before);
});

it("não revela SQL nem entrada na resposta ou logs quando a escrita ou exclusão falha", async () => {
  const marker = "FicticioXYZ";
  const spies = (["error", "warn", "log"] as const).map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
  try {
    vi.mocked(getDb).mockReturnValue(new Proxy(db, {
      get() { throw new Error("SELECT * FROM accounts WHERE descricao = " + marker); },
    }));
    const expected = { ok: false, mensagem: GENERIC_ERROR };
    expect(await actions.createAccount(form({ ...account, descricao: marker }))).toEqual(expected);
    expect(await actions.deleteAccount(form({ id: randomUUID() }))).toEqual(expected);
    expect(get).toHaveBeenCalledWith("carteira");
    for (const spy of spies) {
      for (const args of spy.mock.calls) expect(args).toEqual(["Falha ao executar a operação."]);
    }
    expect(revalidatePath).not.toHaveBeenCalled();
  } finally {
    for (const spy of spies) spy.mockRestore();
  }
});
