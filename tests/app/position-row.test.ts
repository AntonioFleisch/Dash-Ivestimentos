import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { PositionRow } from "@/components/position-row";
import { accountDescriptions } from "@/components/portfolio";
import { applyFilters } from "@/lib/domain/filters";
import { valuePortfolio, type PositionValuation } from "@/lib/domain/valuation";
import { buy, dataset, day, deposit, incoming, outgoing, snapshot } from "../domain/fixtures";

function render(p: PositionValuation) {
  return renderToStaticMarkup(createElement(PositionRow, { p, custodian: "Rico", total: "0" }));
}

it("distingue zero confirmado, saldo desatualizado e campos não aplicáveis", () => {
  const [fixed] = valuePortfolio(dataset([], [{ ...snapshot, saldoInformado: "0" }]), "2026-03-15").posicoes;
  const html = render(fixed!);
  expect(html).toContain("R$ 0,00");
  expect(html).toContain("Desatualizado · 01/01/2026");
  expect(html).toContain("Não aplicável");
  expect(html).not.toContain("Sem avaliação");
});

it("sinaliza caixa negativo sem link, sem exibir um zero fictício", () => {
  const cash = valuePortfolio(dataset([buy]), day).posicoes.find((p) => p.tipo === "caixa");
  const html = render(cash!);
  expect(html).toContain("Saldo em conta — Principal");
  expect(html).toContain("Saldo calculado negativo — faltam movimentações de depósito");
  expect(html).toContain("Sem avaliação");
  expect(html).not.toContain("R$ 0,00");
  expect(html).not.toContain("href=");
});

it("identifica o preço médio não calculável de uma ação", () => {
  const ds = dataset([{ ...buy, tipo: "ajuste_manual", valor: null, precoUnitario: null }]);
  const [stock] = valuePortfolio(ds, day).posicoes;
  const html = render(stock!);
  expect(html).toContain('title="Não calculável"');
  expect(html).not.toContain("Não aplicável");
});

it("identifica a conta do ativo mesmo quando o filtro deixa apenas uma das contas", () => {
  const ds = dataset([deposit, buy, outgoing, incoming]);
  const all = valuePortfolio(ds, day);
  const description = accountDescriptions(all, ds.accounts);
  const filtered = applyFilters(all, { agrupamento: ["nubank"] });
  expect(filtered.posicoes).toHaveLength(1);
  const p = filtered.posicoes[0]!;
  const html = renderToStaticMarkup(createElement(PositionRow, {
    p, account: description(p), custodian: "Nubank", total: all.patrimonio,
  }));
  expect(html).toContain("Reserva");
  expect(html).not.toContain("Principal");
  expect(accountDescriptions(filtered, ds.accounts)(p)).toBeUndefined();
});
