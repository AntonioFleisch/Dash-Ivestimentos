import "server-only";
import { emptyResult, type Connector } from "./base";

export const validateConfig: Connector["validateConfig"] = (env) =>
  env.MB_API_KEY?.trim() && env.MB_API_SECRET?.trim()
    ? { ok: true }
    : { ok: false, motivo: "Chave ou segredo do Mercado Bitcoin ausente." };

export const sync: NonNullable<Connector["sync"]> = async () => emptyResult();
