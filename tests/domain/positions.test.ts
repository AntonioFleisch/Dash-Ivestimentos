import { expect, it } from "vitest";
import { averageCost, latestSnapshot } from "@/lib/domain/positions";
import type { Transaction } from "@/lib/domain/types";
import { buy, incoming, outgoing, sale, snapshot, stock } from "./fixtures";

const nextDay = "2026-01-02";

function permutations(rows: Transaction[]): Transaction[][] {
  if (rows.length <= 1) return [rows];
  return rows.flatMap((row, index) =>
    permutations(rows.filter((_, i) => i !== index)).map((rest) => [row, ...rest]),
  );
}

it.each([
  {
    scenario: "compra antes da venda no mesmo dia",
    history: [buy, { ...sale, id: "01", quantidade: "-5", valor: "50" }],
    accountId: "a", expected: "10",
  },
  {
    scenario: "recompra antes da venda do saldo anterior",
    history: [
      buy,
      { ...sale, id: "01", data: nextDay, quantidade: "-10", valor: "100" },
      { ...buy, id: "02", data: nextDay, valor: "200", precoUnitario: "20" },
    ],
    accountId: "a", expected: "15",
  },
  {
    scenario: "transferência antes da venda no destino",
    history: [
      buy, { ...outgoing, data: nextDay }, { ...incoming, data: nextDay },
      { ...sale, id: "01", accountId: "b", data: nextDay, quantidade: "-1", valor: "10" },
    ],
    accountId: "b", expected: "10",
  },
  {
    scenario: "pares de transferência pelo menor id de cada par",
    history: [
      buy, { ...outgoing, id: "04" }, { ...incoming, id: "01" },
      { ...outgoing, id: "02", accountId: "b", transferRef: "next" },
      { ...incoming, id: "03", accountId: "c", transferRef: "next" },
    ],
    accountId: "c", expected: "10",
  },
])("calcula o custo médio em qualquer ordem de entrada com $scenario", ({ history, accountId, expected }) => {
  for (const rows of permutations(history)) {
    expect(averageCost(rows, accountId, stock.id, nextDay)).toBe(expected);
  }
});

it("desempata snapshots da mesma data por conector e depois por id", () => {
  const manual = { ...snapshot, id: "01", connectorId: "manual" as const };
  const first = { ...snapshot, id: "02" };
  const last = { ...snapshot, id: "03" };
  for (const other of [manual, last]) {
    for (const rows of [[first, other], [other, first]]) {
      expect(latestSnapshot(rows, first.accountId, first.assetId, nextDay)).toBe(first);
    }
  }
});
