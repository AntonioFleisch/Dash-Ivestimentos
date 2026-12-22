import { expect, it } from "vitest";
import { axisTicks, firstDataDate, patrimonyPoint, seriesDates, variationBetween } from "@/lib/domain/series";
import { buy, dataset, day, deposit, snapshot } from "./fixtures";

it("preserva a precisão das marcas no eixo entre os extremos", () => {
  expect(axisTicks([{ patrimonio: "1.1" }, { patrimonio: "0.1" }])).toEqual(["0.1", "0.35", "0.6", "0.85", "1.1"]);
  expect(axisTicks([{ patrimonio: "0" }])).toEqual(["0"]);
});

it("1M inclui todos os dias, respeitando a primeira data e o ano bissexto", () => {
  expect(seriesDates("1M", "2024-03-02", "2024-02-28")).toEqual([
    "2024-02-28", "2024-02-29", "2024-03-01", "2024-03-02",
  ]);
  expect(seriesDates("1M", "2026-03-31", day)).toHaveLength(32);
});

it("inclui os fins de mês no intervalo e a referência uma única vez", () => {
  expect(seriesDates("6M", "2026-06-15", "2025-01-01")).toEqual([
    "2025-12-31", "2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30", "2026-05-31", "2026-06-15",
  ]);
  expect(seriesDates("12M", "2026-02-28", day)).toEqual(["2026-01-31", "2026-02-28"]);
  expect(seriesDates("TUDO", day, day)).toEqual([day]);
  expect(seriesDates("TUDO", day, null)).toEqual([]);
  expect(seriesDates("6M", day, "2026-02-01")).toEqual([]);
});

it("trata o período anterior ao primeiro saldo ou movimentação como desconhecido", () => {
  const ds = dataset([deposit], [{ ...snapshot, data: "2025-12-01" }]);
  expect(firstDataDate(ds)).toBe("2025-12-01");
  expect(firstDataDate(dataset())).toBeNull();
  expect(variationBetween(ds, "2025-11-30", day)).toMatchObject({ diferenca: null, percentual: null });
  expect(variationBetween(ds, "2025-12-01", day)).toMatchObject({ diferenca: "100", percentual: "100" });
});

it("deixa uma lacuna quando nenhuma posição tem avaliação, inclusive nas duas pontas da variação", () => {
  const purchase = { ...buy, data: "2026-01-02" };
  const ds = dataset([deposit, purchase, { ...deposit, id: "extra", data: "2026-01-03" }]);
  ds.prices = [];
  const points = [day, purchase.data, "2026-01-03"].map((date) => patrimonyPoint(ds, date));
  expect(points.map((p) => p.patrimonio)).toEqual(["100", null, "100"]);
  expect(axisTicks(points)).toEqual(["100"]);
  expect(axisTicks([points[1]!])).toEqual([]);
  expect(variationBetween(ds, day, purchase.data)).toMatchObject({
    diferenca: null, percentual: null, parcialFim: true,
  });
  expect(variationBetween(ds, purchase.data, "2026-01-03")).toMatchObject({
    diferenca: null, percentual: null, parcialInicio: true,
  });
});

it("mantém zero confirmado depois de um resgate que encerra a posição", () => {
  const end = "2026-01-02";
  const ds = dataset([deposit, { ...deposit, id: "withdraw", data: end, tipo: "resgate" }]);
  expect(patrimonyPoint(ds, end)).toEqual({ data: end, patrimonio: "0", parcial: false });
  expect(variationBetween(ds, day, end)).toMatchObject({ diferenca: "-100", percentual: "-100" });
});
