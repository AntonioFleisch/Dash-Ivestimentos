import type { AllocationDimension } from "./allocation";
import { dec, toDecimalString } from "./decimal";
import type { Classe, Exposicao, Indexador, InstitutionId, Natureza } from "./types";
import type { PortfolioValuation, PositionValuation } from "./valuation";

export interface PositionFilters {
  natureza?: Natureza[];
  classe?: Classe[];
  exposicao?: Exposicao[];
  agrupamento?: InstitutionId[];
  indexador?: (Indexador | "nao_aplicavel")[];
}

export const dimensions = ["natureza", "classe", "exposicao", "agrupamento", "indexador"] as const;
export const filterValues = {
  natureza: ["renda_fixa", "renda_variavel", "cripto", "outros", "nao_classificado"],
  classe: ["acao", "fii", "etf", "bdr", "tesouro", "cdb", "rdb", "lci", "lca", "cripto", "outros", "caixa"],
  exposicao: ["nacional", "internacional", "desconhecida"],
  agrupamento: ["rico", "tesouro_direto", "nubank", "mercado_bitcoin"],
  indexador: ["cdi", "ipca", "selic", "prefixado", "outros", "desconhecido", "nao_aplicavel"],
} satisfies Required<PositionFilters>;

export type SearchParams = Record<string, string | string[] | undefined>;

export function parseFilters(searchParams: SearchParams): PositionFilters {
  const filters: PositionFilters = {};
  for (const key of dimensions) {
    const allowed: readonly string[] = filterValues[key];
    const raw = searchParams[key] ?? [];
    const values = (typeof raw === "string" ? [raw] : raw)
      .flatMap((s) => s.split(",")).filter((s) => allowed.includes(s));
    if (values.length) Object.assign(filters, { [key]: [...new Set(values)] });
  }
  return filters;
}

export function filtersToSearchParams(f: PositionFilters): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of dimensions) {
    if (f[key]?.length) params.set(key, f[key].join(","));
  }
  return params;
}

export function positionKey(p: PositionValuation, dim: AllocationDimension) {
  return dim === "agrupamento" ? p.agrupamento : p.classificacao[dim] ?? "nao_aplicavel";
}

export function applyFilters(v: PortfolioValuation, f: PositionFilters): PortfolioValuation {
  const posicoes = v.posicoes.filter((p) => dimensions.every((key) => {
    const selected: string[] | undefined = f[key];
    return !selected?.length || selected.includes(positionKey(p, key));
  }));

  const porAgrupamento = groupPositions({ posicoes }, "agrupamento").map(({ key, rows, subtotal, partial }) => ({
    agrupamento: key, valor: subtotal ?? "0", numPosicoes: rows.length, parcial: partial,
  }));
  const total = porAgrupamento.reduce((sum, g) => sum.plus(g.valor), dec("0"));
  return {
    dataReferencia: v.dataReferencia, patrimonio: toDecimalString(total),
    parcial: porAgrupamento.some((g) => g.parcial), posicoes, porAgrupamento,
  };
}

export function portfolioShare(value: string | null, total: string) {
  return value === null || dec(total).isZero() ? null : toDecimalString(dec(value).times("100").div(total));
}

export function largestPositions(v: PortfolioValuation) {
  return v.posicoes.filter((p): p is PositionValuation & { valor: string } => p.valor !== null)
    .sort((a, b) => dec(b.valor).cmp(a.valor) || a.nome.localeCompare(b.nome, "pt-BR")).slice(0, 5);
}

export function groupPositions(v: Pick<PortfolioValuation, "posicoes">, dim: AllocationDimension) {
  const groups = new Map<string, PositionValuation[]>();
  for (const position of v.posicoes) {
    const key = positionKey(position, dim);
    const rows = groups.get(key) ?? [];
    rows.push(position);
    groups.set(key, rows);
  }
  return [...groups].map(([key, rows]) => {
    const values = rows.flatMap((p) => p.valor === null ? [] : [p.valor]);
    const subtotal = values.length ? toDecimalString(values.reduce((sum, s) => sum.plus(s), dec("0"))) : null;
    return { key, rows, subtotal, partial: values.length < rows.length };
  });
}
