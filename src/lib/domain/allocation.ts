import { dec, toDecimalString, type Decimal } from "./decimal";
import type { DecimalString } from "./types";
import type { PortfolioValuation } from "./valuation";

export type AllocationDimension = "natureza" | "classe" | "exposicao" | "agrupamento" | "indexador";
export const ALLOCATION_TOLERANCE_PP = "0.0001";

export interface AllocationSlice {
  chave: string;
  valor: DecimalString;
  percentual: DecimalString;
}

export function allocate(v: PortfolioValuation, dim: AllocationDimension) {
  const amounts = new Map<string, Decimal>();
  let base = dec("0");
  for (const p of v.posicoes) {
    if (p.valor === null) continue;
    const key = dim === "agrupamento" ? p.agrupamento : p.classificacao[dim] ?? "nao_aplicavel";
    amounts.set(key, (amounts.get(key) ?? dec("0")).plus(p.valor));
    base = base.plus(p.valor);
  }
  const fatias: AllocationSlice[] = [];
  if (!base.isZero()) {
    for (const [chave, value] of amounts) {
      fatias.push({
        chave, valor: toDecimalString(value), percentual: toDecimalString(value.times("100").div(base)),
      });
    }
  }
  return { fatias, base: toDecimalString(base), coberturaParcial: v.parcial, vazia: base.isZero() };
}
