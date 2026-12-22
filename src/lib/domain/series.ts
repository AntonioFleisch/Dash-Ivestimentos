import { addMonths, endOfMonth } from "./dates";
import { dec, toDecimalString } from "./decimal";
import type { IsoDate, PortfolioDataset } from "./types";
import { valuePortfolio } from "./valuation";
import { patrimonyVariation } from "./variation";

export type SeriesRange = "1M" | "6M" | "12M" | "TUDO";

// Mantém as marcas do eixo em decimal até o desenho do gráfico.
export function axisTicks(points: { patrimonio: string }[]): string[] {
  if (!points.length) return [];
  const amounts = points.map((p) => dec(p.patrimonio)).sort((a, b) => a.cmp(b));
  const min = amounts[0]!;
  const max = amounts[amounts.length - 1]!;
  if (min.eq(max)) return [toDecimalString(min)];
  const step = max.minus(min).div("4");
  return ["0", "1", "2", "3", "4"].map((i) => toDecimalString(min.plus(step.times(i))));
}

export function seriesDates(range: SeriesRange, refDate: IsoDate, firstDataDate: IsoDate | null): IsoDate[] {
  if (!firstDataDate || firstDataDate > refDate) return [];
  const start = range === "TUDO" ? firstDataDate : addMonths(refDate, { "1M": -1, "6M": -6, "12M": -12 }[range]);
  const from = start < firstDataDate ? firstDataDate : start;
  const dates: IsoDate[] = [];
  if (range === "1M") {
    for (let day = Date.parse(from); day < Date.parse(refDate); day += 86400000) {
      dates.push(new Date(day).toISOString().slice(0, 10));
    }
  } else {
    for (let date = endOfMonth(from); date < refDate; date = endOfMonth(addMonths(date, 1))) {
      dates.push(date);
    }
  }
  return [...dates, refDate];
}

export function firstDataDate(ds: PortfolioDataset): IsoDate | null {
  let first: IsoDate | null = null;
  for (const { data } of [...ds.transactions, ...ds.snapshots]) {
    if (first === null || data < first) first = data;
  }
  return first;
}

export function variationBetween(ds: PortfolioDataset, start: IsoDate, end: IsoDate) {
  const first = firstDataDate(ds);
  const endpoint = (date: IsoDate) => first && date >= first
    ? valuePortfolio(ds, date)
    : { patrimonio: null, parcial: false };
  return patrimonyVariation(endpoint(start), endpoint(end));
}
