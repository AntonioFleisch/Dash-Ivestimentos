import { expect, it } from "vitest";
import {
  isMarketClass, isFixedIncomeClass, suggestExposicao, suggestNatureza, validateClassification,
} from "@/lib/domain/classification";
import { addMonths, daysBetween, endOfMonth, todayInSaoPaulo } from "@/lib/domain/dates";
import { Decimal, dec, toDecimalString } from "@/lib/domain/decimal";
import {
  formatBRL, formatDate, formatDateTime, formatDecimal, formatPercent, formatQuantity,
} from "@/lib/domain/format";
import { transactionHash } from "@/lib/domain/identity";
import { bond, rdb, stock } from "./fixtures";

it("valida as dimensões sem completar informações ausentes", () => {
  expect(validateClassification(stock)).toEqual([]);
  expect(validateClassification(rdb)).toEqual([]);
  expect(validateClassification({ ...stock, classe: "bdr", exposicao: "internacional" })).toEqual([]);
  expect(validateClassification({ ...stock, classe: "bdr" })).toHaveLength(1);
  expect(validateClassification({ ...stock, classe: "cripto", natureza: "cripto" })).toEqual([]);
  expect(validateClassification({ ...stock, classe: "cripto" })).toHaveLength(1);
  expect(validateClassification({ ...stock, indexador: "selic" })).toHaveLength(1);
  expect(validateClassification({ ...bond, natureza: "outros", indexador: null })).toHaveLength(1);
  for (const classe of ["acao", "fii", "etf", "bdr"] as const) {
    expect(validateClassification({ ...stock, classe, exposicao: "internacional", natureza: "outros" })).toHaveLength(1);
    expect(suggestNatureza(classe)).toBe("renda_variavel");
  }
  expect(isMarketClass("outros")).toBe(false);
  expect(isFixedIncomeClass("outros")).toBe(false);
  expect(suggestNatureza("cripto")).toBe("cripto");
  expect(suggestNatureza("lca")).toBe("renda_fixa");
  expect(suggestExposicao("bdr")).toBe("internacional");
  expect(suggestExposicao("tesouro")).toBe("nacional");
  expect(suggestExposicao("acao")).toBe("desconhecida");
});

it("mantém precisão de origem e serializa decimais sem expoente", () => {
  expect(Decimal.precision).toBe(50);
  expect(Decimal.rounding).toBe(Decimal.ROUND_HALF_UP);
  expect(toDecimalString(dec("12345678901234567890.123456789012345678").minus("12345678901234567890.123456789012345677")))
    .toBe("0.000000000000000001");
  expect(toDecimalString(dec("1000000000000000000000"))).toBe("1000000000000000000000");
});

it("formata em pt-BR e arredonda somente na exibição", () => {
  expect(formatBRL("1234.5")).toBe("R$ 1.234,50");
  expect(formatBRL("-1234.5")).toBe("-R$ 1.234,50");
  expect(formatBRL("123456789012.345")).toBe("R$ 123.456.789.012,35");
  expect(formatBRL("-9007199254740993.005")).toBe("-R$ 9.007.199.254.740.993,01");
  expect(formatDecimal("-1.25", 1)).toBe("-1,3");
  expect(formatPercent("12.34")).toBe("12,34%");
  expect(formatPercent("-1.005")).toBe("-1,01%");
  expect(formatPercent("123456789012.345", 1)).toBe("123.456.789.012,3%");
  expect(formatQuantity("-0.123456785")).toBe("-0,12345679");
  expect(formatQuantity("123456789012.345000000")).toBe("123.456.789.012,345");
  expect(formatQuantity("999.999999999")).toBe("1.000");
  expect(formatQuantity("0.000000000000000001")).toBe("0");
});

it("preserva a data civil e exibe timestamps em São Paulo", () => {
  const iso = "2026-02-01T02:59:00Z";
  expect(todayInSaoPaulo(new Date(iso))).toBe("2026-01-31");
  expect(todayInSaoPaulo(new Date("2026-02-01T03:00:00Z"))).toBe("2026-02-01");
  expect(formatDate("2026-01-31")).toBe("31/01/2026");
  expect(formatDateTime(iso)).toMatch(/31\/01\/2026.*23:59/);
  expect(daysBetween("2024-02-28", "2024-03-01")).toBe(2);
  expect(endOfMonth("2024-02-04")).toBe("2024-02-29");
  expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
  expect(addMonths("2026-03-31", -1)).toBe("2026-02-28");
  expect(addMonths("2026-12-12", 2)).toBe("2027-02-12");
});

it("usa a identidade de origem, mesmo quando os dados econômicos coincidem", () => {
  const input = { connectorId: "demo", accountId: "a", sourceRef: "1", valor: "100" } as const;
  const hash = transactionHash(input);
  expect(hash).toBe("950c9381fdd1b069774c9abab64f64d359ee15d10448902ebcd92d0e8f09e68a");
  expect(transactionHash(input)).toBe(hash);
  expect(transactionHash({ ...input, sourceRef: "2" })).not.toBe(hash);
  expect(transactionHash({ ...input, accountId: "b" })).not.toBe(hash);
  expect(transactionHash({ ...input, connectorId: "manual" })).not.toBe(hash);
});
