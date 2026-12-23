import { z } from "zod";
import { parseFilters, type SearchParams } from "./filters";
import { MOVEMENT_RULES } from "./movements";
import type { InstitutionId, IsoDate, TipoMovimentacao } from "./types";

export interface TransactionFilters {
  de?: IsoDate;
  ate?: IsoDate;
  tipo?: TipoMovimentacao[];
  agrupamento?: InstitutionId[];
  assetId?: string;
}

const sorts = ["data_desc", "data_asc", "valor_desc", "valor_asc"] as const;
export type TransactionSort = typeof sorts[number];
export interface TransactionQuery { filtros: TransactionFilters; ordem: TransactionSort }

const date = z.iso.date().refine((value) => !value.startsWith("0000"));
export const assetUuid = z.uuid().toLowerCase();

export function parseTransactionQuery(params: SearchParams): TransactionQuery {
  const filtros: TransactionFilters = {};
  const de = date.safeParse(params.de).data;
  const ate = date.safeParse(params.ate).data;
  const assetId = assetUuid.safeParse(params.ativo).data;
  const { agrupamento } = parseFilters({ agrupamento: params.agrupamento });
  const types = [params.tipo ?? []].flat().flatMap((s) => s.split(","))
    .filter((s): s is TipoMovimentacao => Object.hasOwn(MOVEMENT_RULES, s));
  if (de) filtros.de = de;
  if (ate) filtros.ate = ate;
  if (types.length) filtros.tipo = [...new Set(types)];
  if (agrupamento) filtros.agrupamento = agrupamento;
  if (assetId) filtros.assetId = assetId;
  return { filtros, ordem: sorts.find((s) => s === params.ordem) ?? "data_desc" };
}

export function transactionQueryToSearchParams({ filtros, ordem }: TransactionQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (filtros.de) params.set("de", filtros.de);
  if (filtros.ate) params.set("ate", filtros.ate);
  if (filtros.tipo?.length) params.set("tipo", filtros.tipo.join(","));
  if (filtros.agrupamento?.length) params.set("agrupamento", filtros.agrupamento.join(","));
  if (filtros.assetId) params.set("ativo", filtros.assetId);
  if (ordem !== "data_desc") params.set("ordem", ordem);
  return params;
}
