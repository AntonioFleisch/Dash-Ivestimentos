import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db/create";
import { syncRuns, type SyncRunRow } from "@/lib/db/schema";
import type { ConnectorId, PortfolioId } from "@/lib/domain/types";
import { emptyResult, type ConnectorContext, type ConnectorResult, type UploadedFile } from "./base";
import { CONNECTORS, getConnector } from "./registry";

export interface ConnectorStatus {
  connectorId: ConnectorId;
  ultimaTentativa: SyncRunRow | null;
  ultimoSucesso: SyncRunRow | null;
  erroRecente: string | null;
  registrosProcessados: number | null;
}

const failure = "Não foi possível executar o conector.";

export async function runConnector(
  ctx: ConnectorContext, connectorId: ConnectorId, action: "sync" | { file: UploadedFile },
): Promise<{ syncRunId: string; result: ConnectorResult }> {
  const syncRunId = randomUUID();
  await ctx.db.insert(syncRuns).values({
    id: syncRunId, connectorId, portfolioId: ctx.portfolioId,
    iniciadoEm: ctx.now, resultado: "em_processamento",
  });

  let result: ConnectorResult;
  try {
    const connector = getConnector(connectorId);
    const run = action === "sync" ? connector.sync?.(ctx) : connector.importFile?.(ctx, action.file);
    result = run ? await run : emptyResult("Ação indisponível para este conector.");
  } catch {
    result = emptyResult(failure);
  }
  const { arquivoHash, arquivoNome } = result.metadados;
  await ctx.db.update(syncRuns).set({
    resultado: result.resultado, finalizadoEm: new Date(),
    registrosProcessados: result.transacoes.length + result.posicoes.length,
    erro: result.resultado === "erro" ? failure : null,
    arquivoHash, arquivoNome,
    arquivoTamanho: arquivoHash && action !== "sync" ? action.file.bytes.length : null,
  }).where(eq(syncRuns.id, syncRunId));
  return { syncRunId, result };
}

const latestFirst = [desc(syncRuns.iniciadoEm), desc(syncRuns.id)];

export async function listSyncRuns(db: Db, portfolioId: PortfolioId, limit: number): Promise<SyncRunRow[]> {
  return db.select().from(syncRuns).where(eq(syncRuns.portfolioId, portfolioId))
    .orderBy(...latestFirst).limit(limit);
}

export async function getConnectorStatuses(db: Db, portfolioId: PortfolioId): Promise<ConnectorStatus[]> {
  const latest = (successOnly: boolean) => db.selectDistinctOn([syncRuns.connectorId]).from(syncRuns)
    .where(and(eq(syncRuns.portfolioId, portfolioId), successOnly ? eq(syncRuns.resultado, "sucesso") : undefined))
    .orderBy(syncRuns.connectorId, ...latestFirst);
  const [attempts, successes] = await Promise.all([latest(false), latest(true)]);
  return Object.values(CONNECTORS).map(({ id }) => {
    const ultimaTentativa = attempts.find((run) => run.connectorId === id) ?? null;
    return {
      connectorId: id, ultimaTentativa,
      ultimoSucesso: successes.find((run) => run.connectorId === id) ?? null,
      erroRecente: ultimaTentativa?.erro ?? null,
      registrosProcessados: ultimaTentativa?.registrosProcessados ?? null,
    };
  });
}
