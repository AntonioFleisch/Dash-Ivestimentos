import "server-only";
import { createHash } from "node:crypto";
import { emptyResult, type Connector } from "./base";
import { B3_ACCEPTED_EXTENSION, B3_MAX_BYTES } from "./limits";

export const importFile: NonNullable<Connector["importFile"]> = async (_, { nome, bytes }) => {
  if (!nome.toLowerCase().endsWith(B3_ACCEPTED_EXTENSION)) {
    return emptyResult("Envie um arquivo .xlsx.");
  }
  if (bytes.length > B3_MAX_BYTES) return emptyResult("O arquivo excede o limite de 4 MB.");
  return {
    ...emptyResult(),
    metadados: {
      arquivoHash: createHash("sha256").update(bytes).digest("hex"),
      arquivoNome: Array.from(nome.replaceAll("\0", "")).slice(0, 255).join(""),
      arquivoTamanho: String(bytes.length),
    },
  };
};
