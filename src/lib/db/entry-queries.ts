import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { requireSession } from "@/lib/auth/session";
import type { Db } from "./create";
import {
  accounts, assets, positionSnapshots, transactions,
  type AccountRow, type AssetRow, type PositionSnapshotRow, type TransactionRow,
} from "./schema";

export interface ManualEntries {
  contas: AccountRow[];
  aplicacoes: AssetRow[];
  movimentacoes: TransactionRow[];
  saldos: PositionSnapshotRow[];
}

export async function listManualEntries(db: Db): Promise<ManualEntries> {
  await requireSession();
  const [contas, aplicacoes, movimentacoes, saldos] = await Promise.all([
    db.select().from(accounts).where(eq(accounts.portfolioId, "pessoal")),
    db.select().from(assets).where(eq(assets.portfolioId, "pessoal")),
    db.select().from(transactions).where(and(
      eq(transactions.portfolioId, "pessoal"), eq(transactions.connectorId, "manual"),
    )).orderBy(desc(transactions.data), asc(transactions.id)),
    db.select().from(positionSnapshots).where(and(
      eq(positionSnapshots.portfolioId, "pessoal"), eq(positionSnapshots.connectorId, "manual"),
    )).orderBy(desc(positionSnapshots.data), asc(positionSnapshots.id)),
  ]);
  contas.sort((a, b) => a.descricao.localeCompare(b.descricao, "pt-BR") || a.id.localeCompare(b.id));
  aplicacoes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR") || a.id.localeCompare(b.id));
  return { contas, aplicacoes, movimentacoes, saldos };
}
