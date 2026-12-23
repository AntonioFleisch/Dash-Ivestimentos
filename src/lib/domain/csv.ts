import { formatDate, formatPlainDecimal } from "./format";
import type { DecimalString, IsoDate } from "./types";

export type CsvCell =
  | { tipo: "texto"; valor: string | null }
  | { tipo: "numero"; valor: DecimalString | null }
  | { tipo: "data"; valor: IsoDate | null };

function escapeText(text: string) {
  const safe = /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
  return /[;"\r\n]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe;
}

function formatCell(cell: CsvCell) {
  if (cell.valor === null) return "";
  switch (cell.tipo) {
    case "texto": return escapeText(cell.valor);
    case "numero": return formatPlainDecimal(cell.valor);
    case "data": return formatDate(cell.valor);
  }
}

export function toCsv(header: string[], rows: CsvCell[][]): string {
  const lines = [header.map(escapeText).join(";"), ...rows.map((row) => row.map(formatCell).join(";"))];
  return "\uFEFF" + lines.join("\r\n");
}
