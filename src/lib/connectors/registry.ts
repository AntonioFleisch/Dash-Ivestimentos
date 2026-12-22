import "server-only";
import type { ConnectorId } from "@/lib/domain/types";
import type { Connector } from "./base";
import { importFile } from "./b3-import";
import { sync, validateConfig } from "./mercado-bitcoin";

const institutions = ["rico", "tesouro_direto", "nubank", "mercado_bitcoin"];

export const CONNECTORS: Readonly<Record<ConnectorId, Connector>> = {
  demo: {
    id: "demo", nome: "Dados de demonstração",
    validateConfig: () => ({ ok: true }),
    getCapabilities: () => ({
      capacidade: "disponivel", sincronizar: false, importarArquivo: false, lancamentoManual: false,
      instituicoes: [...institutions], descricao: "Dados fictícios recriados pelo comando pnpm db:seed.",
    }),
  },
  manual: {
    id: "manual", nome: "Lançamentos manuais",
    validateConfig: () => ({ ok: true }),
    getCapabilities: () => ({
      capacidade: "disponivel", sincronizar: false, importarArquivo: false, lancamentoManual: true,
      instituicoes: [...institutions], descricao: "Cadastre contas, aplicações, movimentações e saldos na carteira pessoal.",
    }),
  },
  b3_import: {
    id: "b3_import", nome: "Importação de arquivos B3",
    validateConfig: () => ({ ok: true }),
    getCapabilities: () => ({
      capacidade: "nao_implementado", sincronizar: false, importarArquivo: true, lancamentoManual: false,
      instituicoes: ["rico", "tesouro_direto"], descricao: "O arquivo é validado, mas a importação ainda não está implementada.",
    }),
    importFile,
  },
  mercado_bitcoin: {
    id: "mercado_bitcoin", nome: "Mercado Bitcoin",
    validateConfig,
    getCapabilities: () => ({
      capacidade: "nao_implementado", sincronizar: true, importarArquivo: false, lancamentoManual: false,
      instituicoes: ["mercado_bitcoin"], descricao: "A sincronização ainda não está implementada. Nenhuma consulta será enviada.",
    }),
    sync,
  },
};

export function getConnector(id: ConnectorId): Connector {
  return CONNECTORS[id];
}
