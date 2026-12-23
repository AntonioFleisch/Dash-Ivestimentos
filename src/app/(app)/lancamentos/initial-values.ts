import type { AccountRow, AssetRow, PositionSnapshotRow, TransactionRow } from "@/lib/db/schema";
import { formatPlainDecimal } from "@/lib/domain/format";
import { MOVEMENT_RULES } from "@/lib/domain/movements";
import { CASH } from "./fields";

export type AccountOption = Pick<AccountRow, "id" | "descricao" | "institutionId">;
export type AssetOption = Pick<AssetRow, "id" | "nome" | "classe" | "moeda">;
export interface Options {
  accounts: AccountOption[];
  assets: AssetOption[];
}

function decimal(value: string | null) {
  return value === null ? "" : formatPlainDecimal(value);
}

export function accountValues(row: AccountRow) {
  const { id, institutionId, descricao, custodiante } = row;
  return { id, institutionId, descricao, custodiante: custodiante ?? "" };
}

export function assetValues(row: AssetRow) {
  const { id, nome, classe, natureza, exposicao, moeda } = row;
  return {
    id, nome, classe, natureza, exposicao, moeda, ticker: row.ticker ?? "",
    mercado: row.mercado ?? "", isin: row.isin ?? "", emissor: row.emissor ?? "",
    vencimento: row.vencimento ?? "", indexador: row.indexador ?? "",
    taxaContratada: decimal(row.taxaContratada), percentualIndexador: decimal(row.percentualIndexador),
    spread: decimal(row.spread),
  };
}

export function transactionValues(row: TransactionRow) {
  const { id, accountId, data, tipo, moeda } = row;
  const directed = MOVEMENT_RULES[tipo].sinalQuantidade === "diferente_de_zero";
  return {
    id, accountId, data, tipo, moeda, assetId: row.assetId ?? CASH,
    quantidade: decimal(row.quantidade).replace(/^-/, ""),
    direcao: directed ? (row.quantidade?.startsWith("-") ? "saida" : "entrada") : "",
    valor: decimal(row.valor), precoUnitario: decimal(row.precoUnitario), taxas: decimal(row.taxas),
  };
}

export function transferValues(out: TransactionRow, incoming: TransactionRow) {
  const amount = decimal(out.quantidade).replace(/^-/, "");
  return {
    id: out.id, fromAccountId: out.accountId, toAccountId: incoming.accountId, data: out.data,
    assetId: out.assetId ?? CASH, quantidade: out.assetId ? amount : "", valor: out.assetId ? "" : amount,
  };
}

export function balanceValues(row: PositionSnapshotRow) {
  const { id, accountId, assetId, data } = row;
  return { id, accountId, assetId, data, saldoInformado: decimal(row.saldoInformado) };
}

export type AccountValues = ReturnType<typeof accountValues>;
export type AssetValues = ReturnType<typeof assetValues>;
export type TransactionValues = ReturnType<typeof transactionValues>;
export type TransferValues = ReturnType<typeof transferValues>;
export type BalanceValues = ReturnType<typeof balanceValues>;
