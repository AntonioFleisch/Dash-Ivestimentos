import { expect, it } from "vitest";
import { applyFilters, filtersToSearchParams, groupPositions, largestPositions, parseFilters, portfolioShare } from "@/lib/domain/filters";
import { valuePortfolio } from "@/lib/domain/valuation";
import { dec } from "@/lib/domain/decimal";
import { bond, buy, dataset, day, deposit, snapshot } from "./fixtures";

it("aceita parâmetros repetidos e listas, ignora desconhecidos e preserva a seleção na URL", () => {
  const filters = parseFilters({
    natureza: "renda_fixa,inválida", classe: ["tesouro,rdb", "caixa,rdb"],
    agrupamento: "rico,tesouro_direto,x", exposicao: "nacional", indexador: "nao_aplicavel,cdi",
  });
  expect(filters).toEqual({
    natureza: ["renda_fixa"], classe: ["tesouro", "rdb", "caixa"], agrupamento: ["rico", "tesouro_direto"],
    exposicao: ["nacional"], indexador: ["nao_aplicavel", "cdi"],
  });
  const params = filtersToSearchParams(filters);
  expect(params.get("classe")).toBe("tesouro,rdb,caixa");
  expect(parseFilters(Object.fromEntries(params))).toEqual(filters);
  expect(parseFilters({ classe: "constructor", agrupamento: "outro", foo: "acao" })).toEqual({});
});

const ds = dataset([{ ...deposit, valor: "120" }, buy], [{ ...snapshot, assetId: bond.id }]);
const portfolio = valuePortfolio(ds, day);

it("filtra Tesouro pelo agrupamento, preservando o custodiante, e identifica apenas o caixa", () => {
  const treasury = applyFilters(portfolio, { agrupamento: ["tesouro_direto"] });
  expect(treasury.posicoes).toMatchObject([{ assetId: bond.id, institutionId: "rico" }]);
  expect(applyFilters(portfolio, { classe: ["caixa"] }).posicoes).toMatchObject([{ tipo: "caixa", valor: "20" }]);
});

it("combina dimensões e recompõe totais, parciais e subtotais sem avaliar o desconhecido", () => {
  const partial = valuePortfolio({ ...ds, prices: [] }, day);
  const filtered = applyFilters(partial, { classe: ["caixa", "tesouro"], exposicao: ["nacional"] });
  expect(filtered.parcial).toBe(false);
  expect(filtered.patrimonio).toBe("120");
  expect(filtered.porAgrupamento.reduce((sum, g) => sum.plus(g.valor), dec("0")).toFixed()).toBe(filtered.patrimonio);
  expect(applyFilters(partial, { indexador: ["nao_aplicavel"] })).toMatchObject({
    patrimonio: "20", parcial: true, porAgrupamento: [{ numPosicoes: 2, parcial: true }],
  });
  expect(groupPositions(partial, "classe").find((g) => g.key === "acao")).toMatchObject({ subtotal: null, partial: true });
  expect(groupPositions(partial, "agrupamento").find((g) => g.key === "rico")).toMatchObject({ subtotal: "20", partial: true });
  expect(largestPositions(partial).map((p) => p.valor)).toEqual(["100", "20"]);
  expect(portfolioShare("20", "80")).toBe("25");
  expect(portfolioShare("0", "80")).toBe("0");
  expect(portfolioShare(null, "80")).toBeNull();
  expect(portfolioShare("0", "0")).toBeNull();
});
