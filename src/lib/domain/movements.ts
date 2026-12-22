/**
 * Quantidade positiva entra na posição e negativa sai. Compra e venda trocam
 * caixa por ativos ou vice-versa. Eventos e ajustes afetam só a quantidade.
 * Proventos e taxas afetam só o caixa. Apenas aportes e resgates são fluxos
 * externos e, quando ligados à renda fixa, passam direto pela aplicação.
 * Transferências movem caixa ou ativos entre contas, em duas pernas internas.
 * O saldo de renda fixa vem sempre do snapshot, independentemente dos fluxos.
 */
import { isFixedIncomeClass } from "./classification";
import { dec, toDecimalString } from "./decimal";
import type { Asset, AssetClasse, DecimalString, Fluxo, TipoMovimentacao, Transaction } from "./types";

interface MovementRule {
  fluxo: Fluxo;
  sinalQuantidade: "positivo" | "negativo" | "diferente_de_zero" | "nula";
  quantidadeOpcionalEmRendaFixa: boolean;
  ativo: "obrigatorio" | "proibido" | "opcional" | "so_renda_fixa";
  efeitoCaixa: string;
  fluxoExterno: "entrada" | "saida" | null;
}

export const MOVEMENT_RULES: Record<TipoMovimentacao, MovementRule> = {
  compra: {
    fluxo: "nenhum", sinalQuantidade: "positivo", quantidadeOpcionalEmRendaFixa: true,
    ativo: "obrigatorio", efeitoCaixa: "− (valor + taxas)", fluxoExterno: null,
  },
  venda: {
    fluxo: "nenhum", sinalQuantidade: "negativo", quantidadeOpcionalEmRendaFixa: true,
    ativo: "obrigatorio", efeitoCaixa: "+ (valor − taxas)", fluxoExterno: null,
  },
  aporte: {
    fluxo: "externo", sinalQuantidade: "nula", quantidadeOpcionalEmRendaFixa: false,
    ativo: "so_renda_fixa", efeitoCaixa: "Sem ativo, + valor. Com ativo, zero.", fluxoExterno: "entrada",
  },
  resgate: {
    fluxo: "externo", sinalQuantidade: "nula", quantidadeOpcionalEmRendaFixa: false,
    ativo: "so_renda_fixa", efeitoCaixa: "Sem ativo, − valor. Com ativo, zero.", fluxoExterno: "saida",
  },
  provento: {
    fluxo: "nenhum", sinalQuantidade: "nula", quantidadeOpcionalEmRendaFixa: false,
    ativo: "opcional", efeitoCaixa: "+ valor", fluxoExterno: null,
  },
  taxa: {
    fluxo: "nenhum", sinalQuantidade: "nula", quantidadeOpcionalEmRendaFixa: false,
    ativo: "opcional", efeitoCaixa: "− valor", fluxoExterno: null,
  },
  transferencia: {
    fluxo: "interno", sinalQuantidade: "diferente_de_zero", quantidadeOpcionalEmRendaFixa: false,
    ativo: "opcional", efeitoCaixa: "Sem ativo, + quantidade. Com ativo, zero.", fluxoExterno: null,
  },
  evento_corporativo: {
    fluxo: "nenhum", sinalQuantidade: "diferente_de_zero", quantidadeOpcionalEmRendaFixa: false,
    ativo: "obrigatorio", efeitoCaixa: "Zero", fluxoExterno: null,
  },
  ajuste_manual: {
    fluxo: "nenhum", sinalQuantidade: "diferente_de_zero", quantidadeOpcionalEmRendaFixa: false,
    ativo: "obrigatorio", efeitoCaixa: "Zero", fluxoExterno: null,
  },
};

function validQuantity(t: Transaction, rule: MovementRule, fixed: boolean): boolean {
  if (t.quantidade === null) {
    return rule.sinalQuantidade === "nula" || (fixed && rule.quantidadeOpcionalEmRendaFixa);
  }
  const q = dec(t.quantidade);
  switch (rule.sinalQuantidade) {
    case "positivo": return q.gt("0");
    case "negativo": return q.lt("0");
    case "diferente_de_zero": return !q.isZero();
    case "nula": return false;
  }
}

export function validateTransaction(t: Transaction, asset: Pick<Asset, "id" | "classe"> | null): string[] {
  const errors: string[] = [];
  const rule = MOVEMENT_RULES[t.tipo];
  const fixed = asset !== null && isFixedIncomeClass(asset.classe);
  if (t.assetId !== (asset?.id ?? null)) errors.push("Ativo da movimentação não confere.");
  if (rule.ativo === "obrigatorio" && !t.assetId) errors.push("Informe o ativo.");
  if (rule.ativo === "so_renda_fixa" && t.assetId !== null && !fixed) {
    errors.push("Aporte e resgate com ativo exigem renda fixa.");
  }
  if (rule.fluxo !== t.fluxo) errors.push("Fluxo incompatível com a movimentação.");
  if (!validQuantity(t, rule, fixed)) errors.push("Quantidade incompatível com a movimentação.");
  if ((t.tipo === "transferencia") !== (t.transferRef !== null)) {
    errors.push("Referência de transferência incompatível com a movimentação.");
  }
  if (rule.sinalQuantidade !== "diferente_de_zero" && t.valor === null) {
    errors.push("Informe o valor.");
  }
  if ([t.valor, t.taxas, t.precoUnitario].some((s) => s !== null && dec(s).lt("0"))) {
    errors.push("Valor, taxas e preço unitário não podem ser negativos.");
  }
  return errors;
}

export function validateTransferPair(a: Transaction, b: Transaction): string[] {
  const errors: string[] = [];
  if (a.tipo !== "transferencia" || b.tipo !== "transferencia" ||
      a.fluxo !== "interno" || b.fluxo !== "interno") {
    errors.push("O par exige duas transferências internas.");
  }
  if (!a.transferRef || a.transferRef !== b.transferRef) errors.push("Referências incompatíveis.");
  if (a.assetId !== b.assetId) errors.push("Os ativos não conferem.");
  if (a.accountId === b.accountId) errors.push("Escolha contas diferentes.");
  if (a.data !== b.data || a.moeda !== b.moeda) errors.push("Data e moeda devem coincidir.");
  if (a.quantidade === null || b.quantidade === null || dec(a.quantidade).isZero() ||
      !dec(a.quantidade).eq(dec(b.quantidade).negated())) {
    errors.push("As quantidades devem ser opostas e diferentes de zero.");
  }
  return errors;
}

export function cashEffect(t: Transaction, assetClasse: AssetClasse | null): DecimalString {
  if (t.tipo === "evento_corporativo" || t.tipo === "ajuste_manual") return "0";
  if (t.tipo === "transferencia") {
    if (t.assetId !== null) return "0";
    if (t.quantidade === null) throw new Error("Transferência de caixa sem quantidade.");
    return toDecimalString(dec(t.quantidade));
  }
  if ((t.tipo === "aporte" || t.tipo === "resgate") && t.assetId !== null) {
    if (assetClasse === null || !isFixedIncomeClass(assetClasse)) {
      throw new Error("Aporte e resgate com ativo exigem renda fixa.");
    }
    return "0";
  }
  if (t.valor === null) throw new Error("Movimentação sem valor obrigatório.");
  const value = dec(t.valor);
  switch (t.tipo) {
    case "compra": return toDecimalString(value.plus(t.taxas ?? "0").negated());
    case "venda": return toDecimalString(value.minus(t.taxas ?? "0"));
    case "resgate":
    case "taxa": return toDecimalString(value.negated());
    case "aporte":
    case "provento": return toDecimalString(value);
  }
}
