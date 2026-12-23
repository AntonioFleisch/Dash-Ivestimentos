import { expect, it } from "vitest";
import { parseTransactionQuery, transactionQueryToSearchParams, type TransactionQuery } from "@/lib/domain/transaction-filters";

it("preserva filtros e ordem na ida e volta pela URL, inclusive UUID v8 da demo", () => {
  const query: TransactionQuery = {
    filtros: {
      de: "2024-02-29", ate: "2026-04-30", tipo: ["compra", "taxa"], agrupamento: ["rico", "nubank"],
      assetId: "bbddf431-8def-8910-ad82-fc16ce409afe",
    },
    ordem: "valor_asc",
  };
  const params = transactionQueryToSearchParams(query);
  expect(params.get("ativo")).toBe(query.filtros.assetId);
  expect(params.get("tipo")).toBe("compra,taxa");
  expect(parseTransactionQuery(Object.fromEntries(params))).toEqual(query);
});

it("descarta datas impossíveis, tipo, instituição, ordem e UUID inválidos", () => {
  expect(parseTransactionQuery({
    de: "2026-02-31", ate: "0000-01-01", tipo: "toString,falso", agrupamento: "b3",
    ordem: "preco", ativo: "x",
  })).toEqual({ filtros: {}, ordem: "data_desc" });
});

it("preserva opções válidas sem duplicação em parâmetros repetidos", () => {
  expect(parseTransactionQuery({ tipo: ["venda,taxa", "venda,x"], agrupamento: "x,rico" }).filtros)
    .toEqual({ tipo: ["venda", "taxa"], agrupamento: ["rico"] });
});
