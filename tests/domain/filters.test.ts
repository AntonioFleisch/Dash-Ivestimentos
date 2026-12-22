import { expect, it } from "vitest";
import { applyFilters, filtersToSearchParams, groupPositions, largestPositions, parseFilters, portfolioShare, sortedAllocation } from "@/lib/domain/filters";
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

it("ordena linhas, grupos, maiores posições e fatias independentemente da ordem de consulta", () => {
  const stock = portfolio.posicoes.find((p) => p.classificacao.classe === "acao")!;
  const treasury = portfolio.posicoes.find((p) => p.classificacao.classe === "tesouro")!;
  const cash = portfolio.posicoes.find((p) => p.tipo === "caixa")!;
  const rows = [
    { ...stock, nome: "Zeta", valor: "40" },
    { ...stock, nome: "Ágata", accountId: "b", valor: "40" },
    { ...stock, nome: "Ágata", accountId: "a", valor: "40" },
    { ...stock, nome: "Delta", valor: null },
    { ...stock, nome: "Beta", valor: "80" },
    { ...treasury, valor: "200" },
    { ...cash, valor: "9" },
    { ...stock, classificacao: { ...stock.classificacao, classe: "fii" as const }, valor: null },
  ];
  const original = { ...portfolio, posicoes: rows };
  const reversed = { ...portfolio, posicoes: [...rows].reverse() };
  const groups = groupPositions(original, "classe");
  expect(groupPositions(reversed, "classe")).toEqual(groups);
  expect(applyFilters(reversed, {})).toEqual(applyFilters(original, {}));
  expect(largestPositions(reversed)).toEqual(largestPositions(original));
  expect(groups.map((g) => g.key)).toEqual(["acao", "tesouro", "caixa", "fii"]);
  expect(groups[0]!.rows.map((p) => [p.nome, p.accountId])).toEqual([
    ["Beta", "a"], ["Ágata", "a"], ["Ágata", "b"], ["Zeta", "a"], ["Delta", "a"],
  ]);
  const allocation = sortedAllocation(original, "classe");
  expect(sortedAllocation(reversed, "classe")).toEqual(allocation);
  expect(allocation.fatias.map((s) => s.chave)).toEqual(["acao", "tesouro", "caixa"]);
  expect(original.posicoes[0]!.nome).toBe("Zeta");
});
