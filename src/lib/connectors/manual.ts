import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, inArray, ne } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "@/lib/db/create";
import {
  accounts, assets, positionSnapshots, prices, transactions, type AssetRow, type TransactionRow,
} from "@/lib/db/schema";
import { isFixedIncomeClass } from "@/lib/domain/classification";
import { dec } from "@/lib/domain/decimal";
import { transactionHash } from "@/lib/domain/identity";
import { MOVEMENT_RULES, validateTransaction, validateTransferPair } from "@/lib/domain/movements";
import type { Transaction } from "@/lib/domain/types";
import type { accountInput, assetInput, balanceInput, transactionInput, transferInput } from "./manual-schemas";

type AccountInput = z.output<typeof accountInput>;
type AssetInput = z.output<typeof assetInput>;
type BalanceInput = z.output<typeof balanceInput>;
type TransactionInput = z.output<typeof transactionInput>;
type TransferInput = z.output<typeof transferInput>;

export class ManualError extends Error {
  override name = "ManualError";
}

const origin = { portfolioId: "pessoal", connectorId: "manual" } as const;
const notFound = "Registro não encontrado.";
const linked = "Exclua antes os lançamentos desta conta/aplicação.";
const duplicateBalance = "Já existe saldo nesta data; edite o existente.";

function requireRow<T extends { connectorId: string }>(row: T | undefined, edit = false): T {
  if (!row) throw new ManualError(notFound);
  if (edit && row.connectorId !== "manual") {
    throw new ManualError("Este registro veio de outra fonte e não pode ser alterado aqui.");
  }
  return row;
}

type PersonalTable = typeof accounts | typeof assets | typeof transactions | typeof positionSnapshots;

function personal(table: PersonalTable, id: string) {
  return and(eq(table.portfolioId, "pessoal"), eq(table.id, id));
}

async function loadAccount(db: Db, id: string, edit = false) {
  const query = db.select().from(accounts).where(personal(accounts, id));
  return requireRow((await query.for(edit ? "update" : "share"))[0], edit);
}

async function loadAsset(db: Db, id: string, edit = false) {
  const query = db.select().from(assets).where(personal(assets, id));
  return requireRow((await query.for(edit ? "update" : "share"))[0], edit);
}

async function hasEntries(db: Db, field: "accountId" | "assetId", id: string) {
  const [movement] = await db.select({ id: transactions.id }).from(transactions)
    .where(eq(transactions[field], id)).limit(1);
  if (movement) return true;
  const [snapshot] = await db.select({ id: positionSnapshots.id }).from(positionSnapshots)
    .where(eq(positionSnapshots[field], id)).limit(1);
  if (snapshot || field === "accountId") return !!snapshot;
  const [price] = await db.select({ id: prices.assetId }).from(prices).where(eq(prices.assetId, id)).limit(1);
  return !!price;
}

export async function createAccount(db: Db, input: AccountInput) {
  const [row] = await db.insert(accounts).values({ ...input, ...origin }).returning();
  return row!;
}

export async function updateAccount(db: Db, id: string, input: AccountInput) {
  return db.transaction(async (tx) => {
    await loadAccount(tx, id, true);
    const [row] = await tx.update(accounts).set(input).where(personal(accounts, id)).returning();
    return row!;
  });
}

export async function deleteAccount(db: Db, id: string) {
  await db.transaction(async (tx) => {
    await loadAccount(tx, id, true);
    if (await hasEntries(tx, "accountId", id)) throw new ManualError(linked);
    await tx.delete(accounts).where(personal(accounts, id));
  });
}

export async function createAsset(db: Db, input: AssetInput) {
  const [row] = await db.insert(assets).values({ ...input, ...origin, id: randomUUID() }).returning();
  return row!;
}

export async function updateAsset(db: Db, id: string, input: AssetInput) {
  return db.transaction(async (tx) => {
    const current = await loadAsset(tx, id, true);
    if (current.classe !== input.classe && await hasEntries(tx, "assetId", id)) {
      throw new ManualError("Exclua antes os lançamentos desta aplicação para mudar a classe.");
    }
    const [row] = await tx.update(assets).set(input).where(personal(assets, id)).returning();
    return row!;
  });
}

export async function deleteAsset(db: Db, id: string) {
  await db.transaction(async (tx) => {
    await loadAsset(tx, id, true);
    if (await hasEntries(tx, "assetId", id)) throw new ManualError(linked);
    await tx.delete(assets).where(personal(assets, id));
  });
}

function movement(
  fields: Omit<Transaction, "id" | "connectorId" | "fluxo">,
  asset: AssetRow | null, previous?: TransactionRow,
) {
  const sourceRef = previous?.sourceRef ?? randomUUID();
  const hash = previous?.hash ?? transactionHash({ connectorId: "manual", accountId: fields.accountId, sourceRef });
  const row = {
    ...fields, ...origin, id: previous?.id ?? randomUUID(), fluxo: MOVEMENT_RULES[fields.tipo].fluxo,
    sourceRef, hash, syncRunId: null,
  };
  const errors = validateTransaction(row, asset);
  if (errors.length) throw new ManualError(errors.join(" "));
  return row;
}

async function loadMovement(db: Db, id: string) {
  const [row] = await db.select().from(transactions).where(personal(transactions, id)).for("update");
  return requireRow(row, true);
}

async function saveMovement(db: Db, input: TransactionInput, previous?: TransactionRow) {
  if (previous?.transferRef) throw new ManualError("Edite a transferência pelo par.");
  const { direcao, quantidade, ...fields } = input;
  await loadAccount(db, input.accountId);
  const asset = input.assetId ? await loadAsset(db, input.assetId) : null;
  const sign = MOVEMENT_RULES[input.tipo].sinalQuantidade;
  const negative = sign === "negativo" || (sign === "diferente_de_zero" && direcao === "saida");
  const row = movement({
    ...fields, quantidade: negative && quantidade ? "-" + quantidade : quantidade, transferRef: null,
  }, asset, previous);
  if (previous) await db.update(transactions).set(row).where(personal(transactions, previous.id));
  else await db.insert(transactions).values(row);
  return row;
}

export async function createTransaction(db: Db, input: TransactionInput) {
  return db.transaction((tx) => saveMovement(tx, input));
}

export async function updateTransaction(db: Db, id: string, input: TransactionInput | TransferInput) {
  if ("fromAccountId" in input) return updateTransfer(db, id, input);
  return db.transaction(async (tx) => saveMovement(tx, input, await loadMovement(tx, id)));
}

async function loadPair(db: Db, leg: TransactionRow) {
  if (!leg.transferRef) throw new ManualError(notFound);
  const [other, extra] = await db.select().from(transactions).where(and(
    eq(transactions.portfolioId, "pessoal"), eq(transactions.transferRef, leg.transferRef), ne(transactions.id, leg.id),
  )).for("update");
  const peer = requireRow(other, true);
  if (extra) throw new ManualError("Par de transferência inválido.");
  return dec(leg.quantidade!).isNegative() ? [leg, peer] as const : [peer, leg] as const;
}

async function savePair(db: Db, input: TransferInput, previous?: readonly [TransactionRow, TransactionRow]) {
  await loadAccount(db, input.fromAccountId);
  await loadAccount(db, input.toAccountId);
  const asset = input.assetId ? await loadAsset(db, input.assetId) : null;
  const amount = asset ? input.quantidade! : input.valor!;
  const fields = {
    tipo: "transferencia", data: input.data, assetId: input.assetId, moeda: asset?.moeda ?? "BRL",
    precoUnitario: null, valor: null, taxas: null, transferRef: randomUUID(),
  } as const;
  const out = movement({ ...fields, accountId: input.fromAccountId, quantidade: "-" + amount }, asset, previous?.[0]);
  const incoming = movement({ ...fields, accountId: input.toAccountId, quantidade: amount }, asset, previous?.[1]);
  const errors = validateTransferPair(out, incoming);
  if (errors.length) throw new ManualError(errors.join(" "));
  const pair = [out, incoming] as const;
  if (previous) {
    for (const row of pair) await db.update(transactions).set(row).where(personal(transactions, row.id));
  } else {
    await db.insert(transactions).values([...pair]);
  }
  return pair;
}

export async function createTransfer(db: Db, input: TransferInput) {
  return db.transaction((tx) => savePair(tx, input));
}

export async function updateTransfer(db: Db, id: string, input: TransferInput) {
  return db.transaction(async (tx) => savePair(tx, input, await loadPair(tx, await loadMovement(tx, id))));
}

async function removeMovement(db: Db, id: string, pairOnly: boolean) {
  await db.transaction(async (tx) => {
    const row = await loadMovement(tx, id);
    const rows = pairOnly || row.transferRef ? await loadPair(tx, row) : [row];
    await tx.delete(transactions).where(and(
      eq(transactions.portfolioId, "pessoal"), inArray(transactions.id, rows.map((t) => t.id)),
    ));
  });
}

export async function deleteTransaction(db: Db, id: string) {
  await removeMovement(db, id, false);
}

export async function deleteTransfer(db: Db, id: string) {
  await removeMovement(db, id, true);
}

async function loadSnapshot(db: Db, id: string) {
  const [row] = await db.select().from(positionSnapshots).where(personal(positionSnapshots, id)).for("update");
  return requireRow(row, true);
}

async function saveBalance(db: Db, input: BalanceInput, id?: string) {
  return db.transaction(async (tx) => {
    if (id !== undefined) await loadSnapshot(tx, id);
    await loadAccount(tx, input.accountId);
    const asset = await loadAsset(tx, input.assetId);
    if (!isFixedIncomeClass(asset.classe)) throw new ManualError("Informe uma aplicação de renda fixa.");
    const [duplicate] = await tx.select({ id: positionSnapshots.id }).from(positionSnapshots).where(and(
      eq(positionSnapshots.accountId, input.accountId), eq(positionSnapshots.assetId, input.assetId),
      eq(positionSnapshots.data, input.data), id === undefined ? undefined : ne(positionSnapshots.id, id),
    )).limit(1);
    if (duplicate) throw new ManualError(duplicateBalance);
    const values = { ...input, ...origin, quantidade: null };
    const [row] = id === undefined
      ? await tx.insert(positionSnapshots).values({ ...values, id: randomUUID() }).onConflictDoNothing().returning()
      : await tx.update(positionSnapshots).set(values).where(personal(positionSnapshots, id)).returning();
    if (!row) throw new ManualError(duplicateBalance);
    return row;
  });
}

export async function createBalanceSnapshot(db: Db, input: BalanceInput) {
  return saveBalance(db, input);
}

export async function updateBalanceSnapshot(db: Db, id: string, input: BalanceInput) {
  return saveBalance(db, input, id);
}

export async function deleteBalanceSnapshot(db: Db, id: string) {
  await db.transaction(async (tx) => {
    await loadSnapshot(tx, id);
    await tx.delete(positionSnapshots).where(personal(positionSnapshots, id));
  });
}
