import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { PositionRow } from "@/components/position-row";
import { valuePortfolio, type PositionValuation } from "@/lib/domain/valuation";
import { buy, dataset, day, snapshot } from "../domain/fixtures";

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
