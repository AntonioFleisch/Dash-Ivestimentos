import type { IsoDate } from "./types";

const saoPaulo = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
});

export function todayInSaoPaulo(now: Date): IsoDate {
  return saoPaulo.format(now);
}

export function daysBetween(a: IsoDate, b: IsoDate): number {
  return (Date.parse(b) - Date.parse(a)) / 86400000;
}

export function endOfMonth(d: IsoDate): IsoDate {
  const date = new Date(d);
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  return date.toISOString().slice(0, 10);
}

export function addMonths(d: IsoDate, n: number): IsoDate {
  const date = new Date(d);
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + n, 1);
  const last = endOfMonth(date.toISOString().slice(0, 10));
  date.setUTCDate(Math.min(day, new Date(last).getUTCDate()));
  return date.toISOString().slice(0, 10);
}
