import "server-only";
import { z } from "zod";
import { classe, exposicao, indexador, natureza, tipoMovimentacao } from "@/lib/db/schema";
import { validateClassification } from "@/lib/domain/classification";
import { dec } from "@/lib/domain/decimal";
import { MOVEMENT_RULES } from "@/lib/domain/movements";
import type { DecimalString } from "@/lib/domain/types";

const invalidDecimal = "Informe um número decimal com até 18 casas.";
const ambiguousDecimal = "Valor ambíguo: use vírgula para decimais (ex.: 1234,56).";

export function parseDecimalInput(s: string): DecimalString {
  const text = s.trim();
  if (/^[+-]?[1-9]\d{0,2}\.\d{3}$/.test(text)) throw new Error(ambiguousDecimal);
  const normalized = text.includes(",") ? text.replaceAll(".", "").replace(",", ".") : text;
  if (text.includes(",") && !/^-?(?:\d+|\d{1,3}(?:\.\d{3})+),\d+$/.test(text)) {
    throw new Error(invalidDecimal);
  }
  if (!/^-?\d+(?:\.\d{1,18})?$/.test(normalized)) throw new Error(invalidDecimal);
  const [whole, fraction] = normalized.replace(/^-/, "").split(".");
  const integer = whole!.replace(/^0+(?=\d)/, "");
  const digits = fraction?.replace(/0+$/, "");
  const value = digits ? integer + "." + digits : integer;
  return text.startsWith("-") && value !== "0" ? "-" + value : value;
}

function decimalField(integers: number, scale: number, signed = false) {
  return z.string({ error: invalidDecimal }).transform((s, ctx) => {
    try {
      const value = parseDecimalInput(s);
      const [whole, fraction = ""] = value.replace(/^-/, "").split(".");
      if (!signed && value.startsWith("-")) throw new Error();
      if (whole!.length > integers || fraction.length > scale) throw new Error();
      return value;
    } catch (error) {
      const message = error instanceof Error && error.message === ambiguousDecimal
        ? ambiguousDecimal
        : `Informe um número ${signed ? "" : "não negativo "}com até ${integers} dígitos inteiros e ${scale} casas decimais.`;
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    }
  });
}

function optional<T extends z.ZodType>(schema: T) {
  return z.preprocess((x) => x == null || (typeof x === "string" && !x.trim()) ? null : x, schema.nullable());
}

const money = decimalField(18, 10);
const quantity = decimalField(20, 18).refine((v) => dec(v).gt("0"), "Informe uma quantidade positiva.");
const id = z.uuid({ error: "Identificador inválido." }).transform((v) => v.toLowerCase());
const date = z.iso.date({ error: "Informe uma data válida no formato aaaa-mm-dd." });
const text = z.string({ error: "Informe o texto." }).trim().min(1, "Preencha este campo.");
const currency = text.regex(/^[A-Z]{3}$/, "Informe a moeda com três letras maiúsculas.").default("BRL");

export const accountInput = z.object({
  institutionId: z.enum(["rico", "tesouro_direto", "nubank", "mercado_bitcoin"], { error: "Escolha a instituição." }),
  descricao: text, custodiante: optional(text),
});

export const assetInput = z.object({
  nome: text, ticker: optional(text), mercado: optional(text), isin: optional(text),
  emissor: optional(text), vencimento: optional(date), moeda: currency,
  classe: z.enum(classe.enumValues, { error: "Escolha uma classe válida." }),
  natureza: z.enum(natureza.enumValues, { error: "Escolha uma natureza válida." }),
  exposicao: z.enum(exposicao.enumValues, { error: "Escolha uma exposição válida." }),
  indexador: optional(z.enum(indexador.enumValues, { error: "Escolha um indexador válido." })),
  taxaContratada: optional(decimalField(6, 6, true)), percentualIndexador: optional(decimalField(6, 6)),
  spread: optional(decimalField(6, 6, true)),
}).superRefine((a, ctx) => {
  for (const message of validateClassification(a)) ctx.addIssue({ code: "custom", message });
});

const invalidDirection = "Escolha entrada ou saída.";

export const transactionInput = z.object({
  accountId: id, assetId: optional(id), data: date, moeda: currency,
  tipo: z.enum(tipoMovimentacao.enumValues).exclude(["transferencia"], { error: "Escolha uma movimentação válida." }),
  quantidade: optional(quantity), precoUnitario: optional(money), valor: optional(money), taxas: optional(money),
  direcao: optional(z.enum(["entrada", "saida"], { error: invalidDirection })),
}).superRefine((t, ctx) => {
  const rule = MOVEMENT_RULES[t.tipo];
  if (rule.sinalQuantidade === "diferente_de_zero" && t.direcao === null) {
    ctx.addIssue({ code: "custom", path: ["direcao"], message: invalidDirection });
  }
  if (rule.ativo === "obrigatorio" && !t.assetId) {
    ctx.addIssue({ code: "custom", path: ["assetId"], message: "Informe o ativo." });
  }
  if (rule.sinalQuantidade !== "diferente_de_zero" && t.valor === null) {
    ctx.addIssue({ code: "custom", path: ["valor"], message: "Informe o valor." });
  }
  if ((rule.sinalQuantidade === "nula" && t.quantidade !== null) ||
      (rule.sinalQuantidade === "diferente_de_zero" && t.quantidade === null)) {
    ctx.addIssue({ code: "custom", path: ["quantidade"], message: "Quantidade incompatível com a movimentação." });
  }
});

export const transferInput = z.object({
  fromAccountId: id, toAccountId: id, assetId: optional(id), data: date,
  quantidade: optional(quantity), valor: optional(money),
}).superRefine((t, ctx) => {
  if (t.fromAccountId === t.toAccountId) ctx.addIssue({ code: "custom", message: "Escolha contas diferentes." });
  if (t.assetId ? !t.quantidade || t.valor !== null : t.quantidade !== null || !t.valor || !dec(t.valor).gt("0")) {
    ctx.addIssue({ code: "custom", message: "Informe quantidade positiva para ativo ou valor positivo para caixa." });
  }
});

export const balanceInput = z.object({
  accountId: id, assetId: id, data: date, saldoInformado: money,
});
