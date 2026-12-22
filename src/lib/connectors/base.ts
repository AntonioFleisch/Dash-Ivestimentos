import type { Db } from "@/lib/db/create";
import type {
  ConnectorId, InstitutionId, PortfolioId, Snapshot, Transaction,
} from "@/lib/domain/types";

export type Capacidade = "nao_implementado" | "nao_configurado" | "disponivel";
export type SyncResultado = "em_processamento" | "sucesso" | "erro" | "nao_implementado";
export interface ConnectorCapabilities {
  capacidade: Capacidade;
  sincronizar: boolean;
  importarArquivo: boolean;
  lancamentoManual: boolean;
  instituicoes: InstitutionId[];
  descricao: string;
}

export interface NormalizedTransaction extends Omit<Transaction, "id" | "connectorId"> {
  sourceRef: string;
}
export type ObservedPosition = Omit<Snapshot, "id" | "connectorId">;
export interface ConnectorResult {
  resultado: Exclude<SyncResultado, "em_processamento">;
  transacoes: NormalizedTransaction[];
  posicoes: ObservedPosition[];
  referenciasOrigem: string[];
  avisos: string[];
  erros: string[];
  metadados: Record<string, string>;
}

export interface ConnectorContext { db: Db; portfolioId: PortfolioId; now: Date }
export interface UploadedFile { nome: string; tamanho: number; bytes: Uint8Array }
export interface Connector {
  id: ConnectorId;
  nome: string;
  validateConfig(env: Record<string, string | undefined>): { ok: true } | { ok: false; motivo: string };
  getCapabilities(env: Record<string, string | undefined>): ConnectorCapabilities;
  sync?(ctx: ConnectorContext): Promise<ConnectorResult>;
  importFile?(ctx: ConnectorContext, file: UploadedFile): Promise<ConnectorResult>;
}

export function emptyResult(error?: string): ConnectorResult {
  return {
    resultado: error ? "erro" : "nao_implementado",
    transacoes: [], posicoes: [], referenciasOrigem: [], avisos: [],
    erros: error ? [error] : [], metadados: {},
  };
}
