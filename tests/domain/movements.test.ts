import { expect, it } from "vitest";
import {
  cashEffect, MOVEMENT_RULES, validateTransaction, validateTransferPair,
} from "@/lib/domain/movements";
import { averageCost, cashBalance, marketQuantity } from "@/lib/domain/positions";
import type { Asset, Transaction } from "@/lib/domain/types";
import { buy, day, deposit, incoming, outgoing, rdb, sale, stock } from "./fixtures";

const withdrawal: Transaction = { ...deposit, tipo: "resgate" };
const bonus: Transaction = { ...buy, tipo: "evento_corporativo", valor: null };
const adjustment: Transaction = { ...bonus, tipo: "ajuste_manual" };

it.each<[Transaction, Asset | null, string]>([
  [{ ...buy, taxas: "1.25" }, stock, "-101.25"],
  [{ ...sale, taxas: "0.1" }, stock, "39.9"],
  [{ ...buy, assetId: rdb.id, quantidade: null }, rdb, "-100"],
  [{ ...sale, assetId: rdb.id, quantidade: null }, rdb, "40"],
  [deposit, null, "100"], [withdrawal, null, "-100"],
  [{ ...deposit, assetId: rdb.id }, rdb, "0"], [{ ...withdrawal, assetId: rdb.id }, rdb, "0"],
  [{ ...deposit, tipo: "provento", fluxo: "nenhum" }, null, "100"],
  [{ ...deposit, tipo: "taxa", fluxo: "nenhum" }, null, "-100"],
  [{ ...incoming, assetId: null }, null, "3"], [{ ...outgoing, assetId: null }, null, "-3"],
  [incoming, stock, "0"], [outgoing, stock, "0"], [bonus, stock, "0"], [adjustment, stock, "0"],
])("valida a operação e calcula o efeito de $0.tipo no caixa (%#)", (t, asset, expected) => {
  expect(validateTransaction(t, asset)).toEqual([]);
  expect(cashEffect(t, asset?.classe ?? null)).toBe(expected);
});

it("separa fluxos externos de transferências e negociações", () => {
  expect(MOVEMENT_RULES.aporte).toMatchObject({ fluxo: "externo", fluxoExterno: "entrada" });
  expect(MOVEMENT_RULES.resgate).toMatchObject({ fluxo: "externo", fluxoExterno: "saida" });
  expect(MOVEMENT_RULES.transferencia).toMatchObject({ fluxo: "interno", fluxoExterno: null });
  expect(MOVEMENT_RULES.venda.fluxoExterno).toBeNull();
  expect(MOVEMENT_RULES.provento.fluxoExterno).toBeNull();
});

it.each<[Transaction, Asset | null]>([
  [buy, null], [deposit, stock], [buy, rdb],
])("recusa ativo divergente (%#)", (t, asset) => {
  expect(validateTransaction(t, asset)).toContain("Ativo da movimentação não confere.");
});

it.each<Transaction>([
  { ...buy, fluxo: "externo" }, { ...buy, quantidade: "-1" }, { ...sale, quantidade: "1" },
  { ...buy, quantidade: null }, { ...sale, quantidade: null }, { ...buy, assetId: null },
  { ...deposit, assetId: stock.id }, { ...withdrawal, assetId: stock.id }, { ...deposit, quantidade: "0" },
  { ...buy, valor: null }, { ...sale, taxas: "-0.01" }, { ...deposit, valor: "-1" },
  { ...buy, precoUnitario: "-1" }, { ...bonus, quantidade: "0" }, { ...adjustment, quantidade: null },
  { ...incoming, transferRef: null }, { ...sale, transferRef: "x" },
])("recusa combinação inválida em $tipo (%#)", (t) => {
  expect(validateTransaction(t, t.assetId ? stock : null)).not.toHaveLength(0);
});

it("aceita transferências pareadas de caixa ou de ativo", () => {
  expect(validateTransferPair(incoming, outgoing)).toEqual([]);
  expect(validateTransferPair({ ...incoming, assetId: null }, { ...outgoing, assetId: null })).toEqual([]);
});

it.each<Partial<Transaction>>([
  { fluxo: "externo" }, { tipo: "venda" }, { transferRef: null }, { transferRef: "outra" },
  { quantidade: "2" }, { quantidade: null }, { quantidade: "0" }, { accountId: "a" },
  { assetId: null }, { assetId: rdb.id }, { data: "2026-01-02" }, { moeda: "USD" },
])("recusa par incompatível (%o)", (change) => {
  expect(validateTransferPair(outgoing, { ...incoming, ...change })).not.toHaveLength(0);
});

it("calcula o custo ponderado com taxas e leva o custo na transferência", () => {
  const purchases = [{ ...buy, taxas: "2" }, { ...buy, id: "buy2", valor: "198" }];
  const history = [...purchases, sale, incoming, outgoing];
  expect(averageCost(purchases, "a", stock.id, day)).toBe("15");
  expect(averageCost([...purchases, sale], "a", stock.id, day)).toBe("15");
  expect(averageCost(history, "a", stock.id, day)).toBe("15");
  expect(averageCost(history, "b", stock.id, day)).toBe("15");
  expect(marketQuantity(history, "a", stock.id, day)).toBe("13");
  expect(marketQuantity(history, "b", stock.id, day)).toBe("3");
});

it("preserva o custo da origem ao combinar com uma posição existente", () => {
  const history = [buy, { ...buy, accountId: "b", quantidade: "2", valor: "70" }, outgoing, incoming];
  expect(averageCost(history, "b", stock.id, day)).toBe("20");
  expect(averageCost(history, "a", stock.id, day)).toBe("10");
});

it.each([bonus, adjustment, { ...buy, valor: null }, outgoing])(
  "não estima preço médio com histórico insuficiente (%#)", (t) => {
    expect(averageCost([buy, t], "a", stock.id, day)).toBeNull();
  },
);

it("ignora eventos futuros, outras contas e moedas no caixa", () => {
  const history = [deposit, { ...deposit, accountId: "b" }, { ...deposit, moeda: "USD" },
    { ...buy, data: "2026-01-02" }];
  expect(cashBalance(history, [stock], "a", "BRL", day)).toBe("100");
  expect(marketQuantity(history, "a", stock.id, day)).toBe("0");
});
