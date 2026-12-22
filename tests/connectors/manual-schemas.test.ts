import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import {
  assetInput, balanceInput, parseDecimalInput, transactionInput, transferInput,
} from "@/lib/connectors/manual-schemas";

it.each([
  ["1234,56", "1234.56"], ["1.234,56", "1234.56"], ["1234.56", "1234.56"],
  ["0,000000000000000001", "0.000000000000000001"], ["0001,200", "1.2"],
])("normaliza %s sem perda", (text, expected) => {
  expect(parseDecimalInput(text)).toBe(expected);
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
