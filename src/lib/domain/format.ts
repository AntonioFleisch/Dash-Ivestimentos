import { dec } from "./decimal";
import type { DecimalString, IsoDate } from "./types";

export function formatDecimal(s: DecimalString, casas: number): string {
  const [whole = "", fraction] = dec(s).toDecimalPlaces(casas).toFixed(casas).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return fraction ? `${grouped},${fraction}` : grouped;
}

export function formatBRL(s: DecimalString): string {
  const amount = formatDecimal(s, 2);
  return amount.startsWith("-") ? `-R$ ${amount.slice(1)}` : `R$ ${amount}`;
}

export function formatQuantity(s: DecimalString): string {
  const quantity = dec(s).toDecimalPlaces(8);
  return formatDecimal(quantity.toFixed(), quantity.decimalPlaces());
}

export function formatPlainDecimal(s: DecimalString): string {
  return dec(s).toFixed().replace(".", ",");
}

export function formatPercent(s: DecimalString, casas = 2): string {
  return `${formatDecimal(s, casas)}%`;
}

export function formatDate(d: IsoDate): string {
  return d.split("-").reverse().join("/");
}

const localTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short",
});

export function formatDateTime(iso: string): string {
  return localTime.format(new Date(iso));
}
