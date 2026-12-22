import type { Account, Classe, InstitutionId } from "./types";

export function displayGroup(classe: Classe, account: Pick<Account, "institutionId">): InstitutionId {
  return classe === "tesouro" ? "tesouro_direto" : account.institutionId;
}
