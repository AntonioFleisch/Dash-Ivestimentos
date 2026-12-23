"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runOperation, type ActionResult } from "@/lib/action-result";
import { requireSession } from "@/lib/auth/session";
import * as manual from "@/lib/connectors/manual";
import {
  accountInput, assetInput, balanceInput, transactionInput, transferInput,
} from "@/lib/connectors/manual-schemas";
import { getDb, type Db } from "@/lib/db/client";
import { getSelectedPortfolio } from "@/lib/portfolio-selection";
import { CASH, fieldLabels, personalOnly, valueLabel } from "./fields";

const failure = (mensagem: string): ActionResult => ({ ok: false, mensagem });

async function execute(data: FormData, needsId: boolean, operation: (id: string) => Promise<ActionResult>) {
  await requireSession();
  // Sem cookie, a seleção pode consultar o banco. Rejeite antes um id inválido.
  const id = needsId ? z.uuid().safeParse(data.get("id")).data : "";
  if (id === undefined) return failure("Registro não encontrado.");
  if (await getSelectedPortfolio() !== "pessoal") return failure(personalOnly);
  const result = await operation(id);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

async function persist(operation: (db: Db) => Promise<unknown>, mensagem: string): Promise<ActionResult> {
  const db = getDb();
  const result = await runOperation(() => operation(db));
  return result.ok ? { ok: true, mensagem } : result;
}

function validateChoice(schema: z.ZodType, fields: Record<string, FormDataEntryValue>) {
  const movement = schema === transactionInput;
  const optionalAsset = schema === transferInput ||
    (movement && ["aporte", "resgate", "provento", "taxa"].includes(String(fields.tipo)));
  if (optionalAsset && !String(fields.assetId ?? "").trim()) {
    return "Aplicação: Escolha a aplicação ou Saldo em conta.";
  }
  if (movement && fields.moeda === undefined) return "Moeda: Informe a moeda.";
}

function save<T>(data: FormData, schema: z.ZodType<T>, create: (db: Db, input: T) => Promise<unknown>,
  update?: (db: Db, id: string, input: T) => Promise<unknown>) {
  return execute(data, !!update, async (id) => {
    const fields = Object.fromEntries(data);
    const error = validateChoice(schema, fields);
    if (error) return failure(error);
    if (fields.assetId === CASH) fields.assetId = "";
    const parsed = schema.safeParse(fields);
    if (!parsed.success) {
      return failure(parsed.error.issues.map(({ path, message }) => {
        const key = String(path[0]);
        const label = key === "valor" ? valueLabel(String(fields.tipo)) : fieldLabels[key];
        return label ? label + ": " + message : message;
      }).join("\n"));
    }
    return persist((db) => update ? update(db, id, parsed.data) : create(db, parsed.data), "Registro salvo.");
  });
}

function remove(data: FormData, operation: (db: Db, id: string) => Promise<void>) {
  return execute(data, true, (id) => persist((db) => operation(db, id), "Registro excluído."));
}

export async function createAccount(data: FormData): Promise<ActionResult> {
  return save(data, accountInput, manual.createAccount);
}

export async function updateAccount(data: FormData): Promise<ActionResult> {
  return save(data, accountInput, manual.createAccount, manual.updateAccount);
}

export async function deleteAccount(data: FormData): Promise<ActionResult> {
  return remove(data, manual.deleteAccount);
}

export async function createAsset(data: FormData): Promise<ActionResult> {
  return save(data, assetInput, manual.createAsset);
}

export async function updateAsset(data: FormData): Promise<ActionResult> {
  return save(data, assetInput, manual.createAsset, manual.updateAsset);
}

export async function deleteAsset(data: FormData): Promise<ActionResult> {
  return remove(data, manual.deleteAsset);
}

export async function createTransaction(data: FormData): Promise<ActionResult> {
  return save(data, transactionInput, manual.createTransaction);
}

export async function updateTransaction(data: FormData): Promise<ActionResult> {
  return save(data, transactionInput, manual.createTransaction, manual.updateTransaction);
}

export async function deleteTransaction(data: FormData): Promise<ActionResult> {
  return remove(data, manual.deleteTransaction);
}

export async function createTransfer(data: FormData): Promise<ActionResult> {
  return save(data, transferInput, manual.createTransfer);
}

export async function updateTransfer(data: FormData): Promise<ActionResult> {
  return save(data, transferInput, manual.createTransfer, manual.updateTransfer);
}

export async function deleteTransfer(data: FormData): Promise<ActionResult> {
  return remove(data, manual.deleteTransfer);
}

export async function createBalanceSnapshot(data: FormData): Promise<ActionResult> {
  return save(data, balanceInput, manual.createBalanceSnapshot);
}

export async function updateBalanceSnapshot(data: FormData): Promise<ActionResult> {
  return save(data, balanceInput, manual.createBalanceSnapshot, manual.updateBalanceSnapshot);
}

export async function deleteBalanceSnapshot(data: FormData): Promise<ActionResult> {
  return remove(data, manual.deleteBalanceSnapshot);
}
