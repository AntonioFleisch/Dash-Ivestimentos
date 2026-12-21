import type { Asset, Classe, Exposicao, Natureza } from "./types";

export const MARKET_CLASSES: readonly Classe[] = ["acao", "fii", "etf", "bdr", "cripto"];
export const FIXED_INCOME_CLASSES: readonly Classe[] = ["tesouro", "cdb", "rdb", "lci", "lca"];
export const CASH_CLASSIFICATION = {
  classe: "caixa", natureza: "outros", exposicao: "nacional", indexador: null,
} as const;

export function isMarketClass(c: Classe): boolean {
  return MARKET_CLASSES.includes(c);
}

export function isFixedIncomeClass(c: Classe): boolean {
  return FIXED_INCOME_CLASSES.includes(c);
}

export function suggestNatureza(classe: Classe): Natureza {
  if (isFixedIncomeClass(classe)) return "renda_fixa";
  if (classe === "cripto") return "cripto";
  if (isMarketClass(classe)) return "renda_variavel";
  return "outros";
}

export function suggestExposicao(classe: Classe): Exposicao {
  if (classe === "bdr") return "internacional";
  if (classe === "tesouro" || classe === "caixa") return "nacional";
  return "desconhecida";
}

export function validateClassification(
  input: Pick<Asset, "classe" | "natureza" | "exposicao" | "indexador">,
): string[] {
  const { classe, natureza, exposicao, indexador } = input;
  const errors: string[] = [];
  if (indexador !== null && natureza !== "renda_fixa") {
    errors.push("Só ativos de renda fixa podem ter indexador.");
  }
  if (classe !== "outros" && natureza !== suggestNatureza(classe)) {
    errors.push("A natureza não corresponde à classe do ativo.");
  }
  if (classe === "bdr" && exposicao !== "internacional") {
    errors.push("BDR exige exposição internacional.");
  }
  return errors;
}
