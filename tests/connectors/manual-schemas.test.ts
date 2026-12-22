import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import {
  assetInput, balanceInput, parseDecimalInput, transactionInput, transferInput,
} from "@/lib/connectors/manual-schemas";

it.each([
  ["1234,56", "1234.56"], ["1.234,56", "1234.56"], ["1234.56", "1234.56"],
  ["0.125", "0.125"], ["1.234,000", "1234"], ["10000", "10000"],
  ["1234.567", "1234.567"], ["01.234", "1.234"],
  ["0,000000000000000001", "0.000000000000000001"], ["0001,200", "1.2"],
])("normaliza %s sem perda", (text, expected) => {
  expect(parseDecimalInput(text)).toBe(expected);
});

it.each(["1.234", "10.000", "-150.000", "+1.234"])("recusa %s e preserva a orientação nos formulários", (text) => {
  const message = "Valor ambíguo: use vírgula para decimais (ex.: 1234,56).";
  expect(() => parseDecimalInput(text)).toThrow(message);
  const ids = { accountId: randomUUID(), assetId: randomUUID(), data: "2026-01-05" };
  const results = [
    balanceInput.safeParse({ ...ids, saldoInformado: text }),
    transactionInput.safeParse({ ...ids, tipo: "compra", quantidade: text, valor: "10" }),
    transferInput.safeParse({ fromAccountId: ids.accountId, toAccountId: randomUUID(), data: ids.data, valor: text }),
    assetInput.safeParse({ nome: "RDB", classe: "rdb", natureza: "renda_fixa", exposicao: "nacional", spread: text }),
  ];
  for (const result of results) expect(result.error?.issues[0]?.message).toBe(message);
});

it.each(["", " ", "1e3", "abc", "0,0000000000000000001", "1.2,34", "1,000.25", "1..23"])(
  "rejeita decimal inválido %s", (value) => expect(() => parseDecimalInput(value)).toThrow(),
);

it("valida classe, exposição, data civil, precisão, UUIDs e sinal", () => {
  const asset = { classe: "bdr", natureza: "renda_variavel", exposicao: "nacional", nome: "Teste" };
  expect(assetInput.safeParse(asset).success).toBe(false);
  expect(assetInput.safeParse({ ...asset, classe: "caixa", natureza: "outros" }).success).toBe(false);
  const movement = {
    data: "2024-02-29", accountId: randomUUID(), assetId: randomUUID(), tipo: "compra", quantidade: "2", valor: "1",
  };
  expect(transactionInput.safeParse(movement).success).toBe(true);
  for (const patch of [
    { data: "2025-02-29" }, { accountId: "inválido" }, { quantidade: "-1" }, { quantidade: "0" },
    { valor: "0,00000000001" }, { valor: "-1" }, { tipo: "transferencia" }, { assetId: "" },
  ]) expect(transactionInput.safeParse({ ...movement, ...patch }).success).toBe(false);
  expect(balanceInput.safeParse({ ...movement, saldoInformado: "-1" }).success).toBe(false);
  const transfer = { fromAccountId: movement.accountId, toAccountId: movement.accountId, data: movement.data, valor: "1" };
  expect(transferInput.safeParse(transfer).success).toBe(false);
  expect(transferInput.safeParse({ ...transfer, toAccountId: randomUUID(), valor: "0" }).success).toBe(false);
});

const movementWithQuantity = {
  accountId: randomUUID(), assetId: randomUUID(), data: "2026-01-05", quantidade: "2",
};

it.each(["evento_corporativo", "ajuste_manual"])("exige direção explícita para %s", (tipo) => {
  const movement = { ...movementWithQuantity, tipo };
  for (const input of [movement, { ...movement, direcao: "" }]) {
    const result = transactionInput.safeParse(input);
    expect(result.error?.issues).toMatchObject([
      { path: ["direcao"], message: "Escolha entrada ou saída." },
    ]);
  }
  for (const direcao of ["entrada", "saida"]) {
    expect(transactionInput.parse({ ...movement, direcao }).direcao).toBe(direcao);
  }
});

it("aceita compra com direção ausente ou vazia sem presumir entrada", () => {
  const purchase = { ...movementWithQuantity, tipo: "compra", valor: "10" };
  expect(transactionInput.parse(purchase).direcao).toBeNull();
  expect(transactionInput.parse({ ...purchase, direcao: "" }).direcao).toBeNull();
});
