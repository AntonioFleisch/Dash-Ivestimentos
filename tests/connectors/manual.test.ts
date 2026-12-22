import { randomUUID } from "node:crypto";
import { DrizzleQueryError, eq } from "drizzle-orm";
import { beforeAll, expect, it } from "vitest";
import * as manual from "@/lib/connectors/manual";
import {
  accountInput, assetInput, balanceInput, transactionInput, transferInput,
} from "@/lib/connectors/manual-schemas";
import type { Db } from "@/lib/db/create";
import { accounts, assets, positionSnapshots, prices, transactions } from "@/lib/db/schema";
import { dec } from "@/lib/domain/decimal";
import { transactionHash } from "@/lib/domain/identity";
import { validateTransferPair } from "@/lib/domain/movements";
import { createTestDb } from "../helpers/db";

let db: Db;
beforeAll(async () => { db = await createTestDb(); }, 30000);
const account = accountInput.parse({ institutionId: "nubank", descricao: "Conta" });
const rdb = assetInput.parse({ nome: "RDB", classe: "rdb", natureza: "renda_fixa", exposicao: "nacional", indexador: "cdi" });
const stock = assetInput.parse({ nome: "Teste", classe: "acao", natureza: "renda_variavel", exposicao: "nacional" });
const data = "2026-01-05";
const sourceError = "Este registro veio de outra fonte e não pode ser alterado aqui.";
const missing = "Registro não encontrado.";
const linked = "Exclua antes os lançamentos desta conta/aplicação.";
const cannotChange = "Exclua antes os lançamentos desta aplicação para mudar a classe.";
const balances = (id: string) => db.select().from(positionSnapshots).where(eq(positionSnapshots.assetId, id));
const history = (id: string) => db.select().from(transactions).where(eq(transactions.accountId, id));
const readAsset = (id: string) => db.select().from(assets).where(eq(assets.id, id));

async function createPair() {
  const a = await manual.createAccount(db, account);
  const b = await manual.createAsset(db, rdb);
  return { accountId: a.id, assetId: b.id };
}

it("distingue erros de regra das falhas do banco", async () => {
  await expect(manual.deleteAccount(db, randomUUID())).rejects.toBeInstanceOf(manual.ManualError);

  const failure = db.transaction((tx) => manual.createAccount(tx, account), { accessMode: "read only" });
  await expect(failure).rejects.toBeInstanceOf(DrizzleQueryError);
  await expect(failure).rejects.not.toBeInstanceOf(manual.ManualError);
});

it("protege a classe com aporte, mantém nome editável e só exclui depois de remover os lançamentos", async () => {
  const a = await manual.createAccount(db, account);
  const b = await manual.createAsset(db, rdb);
  for (const row of [a, b]) expect(row).toMatchObject({ portfolioId: "pessoal", connectorId: "manual" });
  const input = transactionInput.parse({ data, accountId: a.id, assetId: b.id, tipo: "aporte", valor: "50" });
  const first = await manual.createTransaction(db, input);
  const second = await manual.createTransaction(db, input);
  expect(await history(a.id)).toHaveLength(2);
  expect(first.hash).not.toBe(second.hash);
  expect(first.hash).toBe(transactionHash(first));
  expect(first.syncRunId).toBeNull();
  const edited = await manual.updateTransaction(db, first.id, { ...input, valor: "99" });
  expect(edited).toMatchObject({ hash: first.hash, sourceRef: first.sourceRef });
  expect((await history(a.id)).find((t) => t.id === first.id)).toMatchObject({ hash: first.hash, sourceRef: first.sourceRef });
  await expect(manual.deleteAccount(db, a.id)).rejects.toThrow(linked);
  await expect(manual.deleteAsset(db, b.id)).rejects.toThrow(linked);
  await expect(manual.updateAsset(db, b.id, stock)).rejects.toThrow(cannotChange);
  expect(await readAsset(b.id)).toEqual([b]);
  expect(await manual.updateAsset(db, b.id, { ...rdb, nome: "Outro" })).toMatchObject({ nome: "Outro" });
  await manual.deleteTransaction(db, first.id);
  await manual.deleteTransaction(db, second.id);
  expect(await manual.updateAsset(db, b.id, stock)).toMatchObject({ classe: "acao" });
  await expect(manual.createTransaction(db, input)).rejects.toThrow("Aporte e resgate com ativo exigem renda fixa.");
  await manual.deleteAsset(db, b.id);
  await manual.deleteAccount(db, a.id);
  await expect(manual.deleteAccount(db, a.id)).rejects.toThrow(missing);
});

it("mantém histórico de saldo sem movimentar caixa, inclusive nas correções e exclusões", async () => {
  const ids = await createPair();
  const input = balanceInput.parse({ ...ids, data, saldoInformado: "100,19" });
  const first = await manual.createBalanceSnapshot(db, input);
  expect(first).toMatchObject({ quantidade: null, connectorId: "manual" });
  expect(dec(first.saldoInformado!).eq("100.19")).toBe(true);
  const duplicate = "Já existe saldo nesta data; edite o existente.";
  await expect(manual.createBalanceSnapshot(db, input)).rejects.toThrow(duplicate);
  const second = await manual.createBalanceSnapshot(db, { ...input, data: "2026-02-01" });
  expect(await balances(ids.assetId)).toHaveLength(2);
  await expect(manual.updateBalanceSnapshot(db, second.id, input)).rejects.toThrow(duplicate);
  const before = await readAsset(ids.assetId);
  await expect(manual.updateAsset(db, ids.assetId, stock)).rejects.toThrow(cannotChange);
  expect(await readAsset(ids.assetId)).toEqual(before);
  await expect(manual.deleteAsset(db, ids.assetId)).rejects.toThrow(linked);
  await expect(manual.deleteAccount(db, ids.accountId)).rejects.toThrow(linked);
  const changed = await manual.updateBalanceSnapshot(db, first.id, { ...input, saldoInformado: "0" });
  expect(dec(changed.saldoInformado!).isZero()).toBe(true);
  await manual.deleteBalanceSnapshot(db, first.id);
  expect(await balances(ids.assetId)).toEqual([second]);
  expect(await history(ids.accountId)).toEqual([]);
});

it("protege a classe e a exclusão mesmo quando só há preço", async () => {
  const a = await manual.createAsset(db, stock);
  await db.insert(prices).values({ assetId: a.id, data, valor: "1", moeda: "BRL", fonte: "teste" });
  await expect(manual.updateAsset(db, a.id, rdb)).rejects.toThrow(cannotChange);
  await expect(manual.deleteAsset(db, a.id)).rejects.toThrow(linked);
});

it("aplica sinal, carrega o ativo da carteira e rejeita saldo de ação", async () => {
  const { accountId } = await createPair();
  const assetId = (await manual.createAsset(db, stock)).id;
  const fields = { data, accountId, assetId, valor: "30" };
  const sale = await manual.createTransaction(db, transactionInput.parse({ ...fields, tipo: "venda", quantidade: "2" }));
  expect(sale.quantidade).toBe("-2");
  await expect(manual.updateTransaction(db, sale.id, transactionInput.parse({ ...fields, tipo: "compra" })))
    .rejects.toThrow("Quantidade incompatível");
  expect(dec((await history(accountId))[0]!.quantidade!).eq("-2")).toBe(true);
  await expect(manual.createBalanceSnapshot(db, balanceInput.parse({ ...fields, saldoInformado: "1" })))
    .rejects.toThrow("renda fixa");
});

it("edita e remove as duas pernas a partir de qualquer uma delas", async () => {
  const fromAccountId = (await manual.createAccount(db, account)).id;
  const toAccountId = (await manual.createAccount(db, account)).id;
  const input = transferInput.parse({ data, fromAccountId, toAccountId, valor: "12,5" });
  const [out, incoming] = await manual.createTransfer(db, input);
  expect(validateTransferPair(out, incoming)).toEqual([]);
  expect(out).toMatchObject({ assetId: null, quantidade: "-12.5", moeda: "BRL", valor: null });
  expect(incoming).toMatchObject({ assetId: null, quantidade: "12.5" });
  await expect(manual.updateTransfer(db, out.id, { ...input, toAccountId: randomUUID() })).rejects.toThrow(missing);
  expect((await history(fromAccountId))[0]?.transferRef).toBe(out.transferRef);
  const assetId = (await manual.createAsset(db, stock)).id;
  const pair = await manual.updateTransfer(db, incoming.id, transferInput.parse({
    data, fromAccountId, toAccountId, assetId, quantidade: "0,000000000000000001",
  }));
  expect(validateTransferPair(...pair)).toEqual([]);
  expect(pair[0].hash).toBe(out.hash);
  expect(pair[0].transferRef).not.toBe(out.transferRef);
  expect((await history(fromAccountId))[0]?.quantidade).toBe("-0.000000000000000001");
  expect((await history(toAccountId))[0]?.transferRef).toBe(pair[0].transferRef);
  await manual.deleteTransaction(db, incoming.id);
  expect(await history(fromAccountId)).toHaveLength(0);
  expect(await history(toAccountId)).toHaveLength(0);
});

it.each(["demo", "b3_import"])("permite usar conta e ativo de %s sem alterar registros dessa fonte", async (connectorId) => {
  const origin = { portfolioId: "pessoal", connectorId };
  const accountId = randomUUID();
  const assetId = randomUUID();
  await db.insert(accounts).values({ ...origin, ...account, id: accountId });
  await db.insert(assets).values({ ...origin, ...rdb, id: assetId });
  await expect(manual.updateAccount(db, accountId, account)).rejects.toThrow(sourceError);
  await expect(manual.deleteAccount(db, accountId)).rejects.toThrow(sourceError);
  await expect(manual.updateAsset(db, assetId, stock)).rejects.toThrow(sourceError);
  await expect(manual.deleteAsset(db, assetId)).rejects.toThrow(sourceError);
  const input = transactionInput.parse({ accountId, assetId, data, tipo: "aporte", valor: "10" });
  const t = await manual.createTransaction(db, input);
  const id = randomUUID();
  await db.insert(transactions).values({ ...t, ...origin, id, sourceRef: id, hash: id });
  await expect(manual.updateTransaction(db, id, input)).rejects.toThrow(sourceError);
  await expect(manual.deleteTransaction(db, id)).rejects.toThrow(sourceError);
  const balance = balanceInput.parse({ accountId, assetId, data, saldoInformado: "10" });
  await db.insert(positionSnapshots).values({ ...origin, ...balance, id });
  await expect(manual.updateBalanceSnapshot(db, id, balance)).rejects.toThrow(sourceError);
  await expect(manual.deleteBalanceSnapshot(db, id)).rejects.toThrow(sourceError);
});

it("bloqueia mudança de classe quando só há movimentação de outra fonte", async () => {
  const { accountId, assetId } = await createPair();
  const sourceRef = randomUUID();
  const source = { accountId, connectorId: "b3_import", sourceRef } as const;
  await db.insert(transactions).values({
    ...source, id: randomUUID(), portfolioId: "pessoal", assetId, data, tipo: "aporte",
    fluxo: "externo", valor: "1", moeda: "BRL", hash: transactionHash(source),
  });
  await expect(manual.updateAsset(db, assetId, stock)).rejects.toThrow(cannotChange);
});

it("não distingue IDs inexistentes dos pertencentes à demo", async () => {
  const ids = await createPair();
  const origin = { portfolioId: "demo", connectorId: "demo" };
  const accountId = randomUUID();
  const assetId = randomUUID();
  await db.insert(accounts).values({ ...origin, ...account, id: accountId });
  await db.insert(assets).values({ ...origin, ...rdb, id: assetId });
  for (const patch of [{ accountId }, { assetId }, { assetId: randomUUID() }]) {
    const input = transactionInput.parse({ ...ids, ...patch, data, tipo: "aporte", valor: "5" });
    await expect(manual.createTransaction(db, input)).rejects.toThrow(missing);
  }
  await expect(manual.deleteAccount(db, accountId)).rejects.toThrow(missing);
  await expect(manual.updateAsset(db, assetId, rdb)).rejects.toThrow(missing);
});
