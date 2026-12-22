import { dec, toDecimalString } from "./decimal";
import type { DecimalString } from "./types";

interface Endpoint {
  patrimonio: DecimalString | null;
  parcial: boolean;
}

// A variação patrimonial inclui aportes e resgates. Não mede rentabilidade.
export function patrimonyVariation(inicio: Endpoint, fim: Endpoint) {
  const flags = { parcialInicio: inicio.parcial, parcialFim: fim.parcial };
  if (inicio.patrimonio === null || fim.patrimonio === null) {
    return { ...flags, diferenca: null, percentual: null };
  }
  const initial = dec(inicio.patrimonio);
  const change = dec(fim.patrimonio).minus(initial);
  return {
    ...flags, diferenca: toDecimalString(change),
    percentual: initial.gt("0") ? toDecimalString(change.times("100").div(initial)) : null,
  };
}
