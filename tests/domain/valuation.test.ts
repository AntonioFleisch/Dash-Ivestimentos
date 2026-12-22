import { expect, it } from "vitest";
import { allocate, ALLOCATION_TOLERANCE_PP } from "@/lib/domain/allocation";
import { dec } from "@/lib/domain/decimal";
import { pickPrice } from "@/lib/domain/prices";
import { patrimonySeries, valuePortfolio } from "@/lib/domain/valuation";
import { patrimonyVariation } from "@/lib/domain/variation";
import type { Transaction } from "@/lib/domain/types";
import {
  bond, buy, dataset, day, deposit, incoming, outgoing, price, rdb, sale, snapshot, stock,
} from "./fixtures";

const tomorrow = "2026-01-02";
const value = (...transactions: Transaction[]) => valuePortfolio(dataset(transactions), day);

it("preserva o patrimônio em compras e vendas ao preço do dia e desconta a taxa exata", () => {
  expect(value().patrimonio).toBe("0");
  expect(value(deposit).patrimonio).toBe("100");
  const afterBuy = value(deposit, buy);
  expect(afterBuy.patrimonio).toBe("100");
  expect(afterBuy.posicoes.map((p) => p.tipo)).toEqual(["ativo"]);
  expect(value(deposit, buy, sale).patrimonio).toBe("100");
  expect(value(deposit, buy, { ...sale, taxas: "0.013" }).patrimonio).toBe("99.987");
  const sold = value(deposit, buy, { ...sale, quantidade: "-10", valor: "100" });
  expect(sold.posicoes.map((p) => p.tipo)).toEqual(["caixa"]);
  expect(sold.patrimonio).toBe("100");
});

it("reflete aportes, resgates e proventos e separa os aportes diretos em RF", () => {
  expect(value(deposit, { ...deposit, tipo: "resgate", valor: "20" }).patrimonio).toBe("80");
  expect(value(deposit, { ...deposit, tipo: "provento", fluxo: "nenhum", valor: "4" }).patrimonio).toBe("104");
  const v = value(deposit, { ...deposit, assetId: rdb.id });
  expect(v.posicoes.find((p) => p.tipo === "caixa")).toMatchObject({
    nome: "Saldo em conta — Principal", valor: "100", fonte: "movimentações", dataValor: day,
    precoMedio: null, desatualizada: false, agrupamento: "rico", classificacao: { classe: "caixa" },
  });
});

it("sinaliza caixa negativo sem deduzi-lo do consolidado", () => {
  const v = value(buy);
  expect(v).toMatchObject({ parcial: true, patrimonio: "100" });
  expect(v.posicoes.find((p) => p.tipo === "caixa")).toMatchObject({
    status: "sem_avaliacao", valor: null, alertas: [{ tipo: "caixa_negativo", saldoCalculado: "-100" }],
  });
});

it("sinaliza venda acima da posição", () => {
  const v = value(deposit, buy, { ...sale, quantidade: "-11", valor: "110" });
  expect(v.posicoes.find((p) => p.tipo === "ativo")).toMatchObject({
    quantidade: "-1", valor: null, status: "sem_avaliacao", alertas: [{ tipo: "quantidade_negativa" }],
  });
  expect(v.parcial).toBe(true);
});

it("mantém patrimônio e custo ao transferir ativo entre contas", () => {
  const v = value(deposit, buy, outgoing, incoming);
  expect(v.patrimonio).toBe(value(deposit, buy).patrimonio);
  expect(v.posicoes).toMatchObject([
    { accountId: "a", quantidade: "7", valor: "70", precoMedio: "10" },
    { accountId: "b", quantidade: "3", valor: "30", precoMedio: "10" },
  ]);
  expect(v.parcial).toBe(false);
});

it("mantém patrimônio ao transferir caixa entre contas", () => {
  const v = value(deposit, { ...outgoing, assetId: null }, { ...incoming, assetId: null });
  expect(v.patrimonio).toBe(value(deposit).patrimonio);
  expect(v.posicoes).toMatchObject([
    { accountId: "a", tipo: "caixa", valor: "97" }, { accountId: "b", tipo: "caixa", valor: "3" },
  ]);
});

it("agrupa Tesouro uma única vez, preserva a custódia e fecha a soma parcial", () => {
  const ds = dataset([deposit, { ...deposit, assetId: rdb.id }], [{ ...snapshot, assetId: bond.id }]);
  const v = valuePortfolio(ds, day);
  expect(v.posicoes.filter((p) => p.assetId === bond.id)).toMatchObject([
    { institutionId: "rico", agrupamento: "tesouro_direto", valor: "100" },
  ]);
  expect(ds.accounts[0]?.custodiante).toBe("Rico");
  expect(v.patrimonio).toBe("200");
  expect(v.porAgrupamento).toEqual(expect.arrayContaining([
    { agrupamento: "rico", parcial: true, valor: "100", numPosicoes: 2 },
    { agrupamento: "tesouro_direto", parcial: false, valor: "100", numPosicoes: 1 },
  ]));
  expect(v.porAgrupamento.reduce((sum, g) => sum.plus(g.valor), dec("0")).eq(v.patrimonio)).toBe(true);
});

it("não antecipa preço, movimentação ou saldo na série histórica", () => {
  const ds = dataset([deposit, buy, { ...sale, data: tomorrow }, { ...deposit, assetId: rdb.id }],
    [{ ...snapshot, data: tomorrow }]);
  ds.prices = [{ ...price, data: tomorrow, valor: "20" }];
  const v = valuePortfolio(ds, day);
  expect(v.posicoes).toMatchObject([
    { quantidade: "10", status: "sem_avaliacao", valor: null, alertas: [{ tipo: "sem_preco" }] },
    { quantidade: null, status: "sem_avaliacao", valor: null, alertas: [{ tipo: "sem_saldo" }] },
  ]);
  expect(patrimonySeries(ds, [day, tomorrow])).toEqual([
    { data: day, patrimonio: "0", parcial: true },
    { data: tomorrow, patrimonio: "260", parcial: false },
  ]);
});

it("usa apenas o snapshot mais recente do RDB sem criar movimentações", () => {
  const ds = dataset([], [{ ...snapshot, data: tomorrow, saldoInformado: "124.5" }, snapshot]);
  expect(valuePortfolio(ds, day).patrimonio).toBe("100");
  expect(valuePortfolio(ds, tomorrow).posicoes).toMatchObject([
    { valor: "124.5", quantidade: null, fonte: "demo", dataValor: tomorrow },
  ]);
  expect(ds.transactions).toEqual([]);
  ds.snapshots.push({ ...snapshot, data: "2026-01-03", quantidade: "4", saldoInformado: null });
  expect(valuePortfolio(ds, "2026-01-03").posicoes[0]).toMatchObject({
    valor: null, quantidade: "4", alertas: [{ tipo: "sem_saldo" }],
  });
});

it("só usa o snapshot de mercado para divergência na própria data", () => {
  const observed = { ...snapshot, assetId: stock.id, quantidade: "11", saldoInformado: "300" };
  const ds = dataset([deposit, buy, { ...sale, data: tomorrow }], [observed]);
  expect(valuePortfolio(ds, tomorrow).posicoes[0]).toMatchObject({
    valor: "60", quantidade: "6",
    alertas: [{ tipo: "divergencia_snapshot", data: day, quantidadeCalculada: "10", quantidadeInformada: "11" }],
  });
  expect(valuePortfolio(dataset([], [observed]), day).posicoes[0]).toMatchObject({
    valor: null, quantidade: null, status: "sem_avaliacao",
  });
});

it.each([
  ["2026-01-08", false, false], ["2026-01-09", true, false],
  ["2026-02-15", true, false], ["2026-02-16", true, true],
] as const)("avalia sem descartar dados antigos em %s", (ref, marketStale, fixedStale) => {
  const v = valuePortfolio(dataset([deposit, buy], [snapshot]), ref);
  expect(v).toMatchObject({ patrimonio: "200", parcial: false });
  expect(v.posicoes.map((p) => p.desatualizada)).toEqual([marketStale, fixedStale]);
  for (const p of v.posicoes) {
    expect(p.alertas).toEqual(p.desatualizada ? [{ tipo: "desatualizado", desde: day }] : []);
  }
});

it("seleciona apenas a fonte permitida até a referência", () => {
  const other = { ...price, fonte: "desconhecida", data: tomorrow, valor: "99" };
  expect(pickPrice([other], stock.id, tomorrow)).toBeNull();
  expect(pickPrice([other, price, { ...price, data: "2025-12-31" }, { ...price, assetId: "x" }],
    stock.id, tomorrow)).toEqual(price);
});

it("não soma moeda estrangeira do ativo, do preço ou do caixa", () => {
  const ds = dataset([deposit, buy, { ...deposit, moeda: "USD" }], [snapshot]);
  ds.assets = [stock, { ...rdb, moeda: "USD" }];
  ds.prices = [{ ...price, moeda: "USD" }];
  const v = valuePortfolio(ds, day);
  expect(v.posicoes).toHaveLength(3);
  for (const p of v.posicoes) expect(p).toMatchObject({ status: "nao_avaliada_brl", valor: null });
  expect(v).toMatchObject({ parcial: true, patrimonio: "0" });
});

it("isola carteiras e mantém outros sem avaliação", () => {
  const ds = dataset([deposit, buy], [snapshot]);
  ds.assets = [{ ...stock, portfolioId: "pessoal" }, { ...rdb, classe: "outros" }];
  const v = valuePortfolio(ds, day);
  expect(v.posicoes).toMatchObject([{ assetId: rdb.id, status: "sem_avaliacao" }, { tipo: "caixa", valor: "100" }]);
  expect(v.parcial).toBe(true);
});

it("aloca terços sem ajustar resíduos e considera caixa sem indexador", () => {
  const v = valuePortfolio(dataset([deposit], [snapshot, { ...snapshot, assetId: bond.id }]), day);
  const result = allocate(v, "classe");
  expect(result).toMatchObject({ base: "300", coberturaParcial: false, vazia: false });
  expect(result.fatias.map((s) => s.chave)).toEqual(["rdb", "tesouro", "caixa"]);
  const sum = result.fatias.reduce((total, s) => total.plus(s.percentual), dec("0"));
  expect(sum.minus("100").abs().lte(ALLOCATION_TOLERANCE_PP)).toBe(true);
  expect(new Set(result.fatias.map((s) => s.percentual)).size).toBe(1);
  expect(allocate(v, "indexador").fatias.map((s) => s.chave)).toContain("nao_aplicavel");
});

it("exclui posições sem avaliação da base e trata carteira vazia", () => {
  expect(allocate(value(), "classe")).toEqual({ base: "0", vazia: true, fatias: [], coberturaParcial: false });
  expect(allocate(value(deposit, { ...deposit, assetId: rdb.id }), "agrupamento")).toEqual({
    base: "100", coberturaParcial: true, vazia: false,
    fatias: [{ chave: "rico", valor: "100", percentual: "100" }],
  });
});

it("calcula a variação patrimonial só com pontas conhecidas e percentual com início positivo", () => {
  const end = { patrimonio: "90", parcial: true };
  const start = { patrimonio: "100", parcial: false };
  expect(patrimonyVariation(start, end)).toEqual({
    diferenca: "-10", percentual: "-10", parcialInicio: false, parcialFim: true,
  });
  expect(patrimonyVariation({ ...start, patrimonio: "0" }, end)).toMatchObject({ diferenca: "90", percentual: null });
  const unknown = { patrimonio: null, parcial: true };
  for (const v of [patrimonyVariation(unknown, end), patrimonyVariation(start, unknown)]) {
    expect(v).toMatchObject({ diferenca: null, percentual: null });
  }
});
