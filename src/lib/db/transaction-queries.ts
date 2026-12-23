import "server-only";
import { and, asc, count, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { requireSession } from "@/lib/auth/session";
import { getConnector } from "@/lib/connectors/registry";
import { assetUuid, type TransactionFilters, type TransactionQuery, type TransactionSort } from "@/lib/domain/transaction-filters";
import type {
  ConnectorId, DecimalString, Fluxo, InstitutionId, IsoDate, PortfolioId, TipoMovimentacao,
} from "@/lib/domain/types";
import type { Db } from "./create";
import { accounts, assets, transactions as t, type AssetRow } from "./schema";

export interface TransactionListItem {
  id: string;
  data: IsoDate;
  tipo: TipoMovimentacao;
  ativo: string | null;
  assetId: string | null;
  conta: string;
  agrupamento: InstitutionId;
  quantidade: DecimalString | null;
  precoUnitario: DecimalString | null;
  valor: DecimalString | null;
  taxas: DecimalString | null;
  moeda: string;
  fluxo: Fluxo;
  origem: string;
  connectorId: ConnectorId;
}

function filteredTransactions(db: Db, portfolio: PortfolioId, f: TransactionFilters) {
  // Mesma regra de displayGroup, aplicada antes de contar e paginar no banco.
  const group = sql<string>`case when ${assets.classe} = 'tesouro' then 'tesouro_direto' else ${accounts.institutionId} end`;
  return db.select({
    id: t.id, data: t.data, tipo: t.tipo, ativo: assets.nome, assetId: t.assetId,
    conta: accounts.descricao, agrupamento: group.as("agrupamento"),
    quantidade: t.quantidade, precoUnitario: t.precoUnitario, valor: t.valor, taxas: t.taxas,
    moeda: t.moeda, fluxo: t.fluxo, connectorId: t.connectorId,
  }).from(t)
    .innerJoin(accounts, eq(accounts.id, t.accountId))
    .leftJoin(assets, eq(assets.id, t.assetId))
    .where(and(
      eq(t.portfolioId, portfolio),
      f.de ? gte(t.data, f.de) : undefined,
      f.ate ? lte(t.data, f.ate) : undefined,
      f.assetId ? eq(t.assetId, f.assetId) : undefined,
      f.tipo?.length ? inArray(t.tipo, f.tipo) : undefined,
      f.agrupamento?.length ? inArray(group, f.agrupamento) : undefined,
    )).as("filtered");
}

type Filtered = ReturnType<typeof filteredTransactions>;

function orderedTransactions(db: Db, rows: Filtered, sort: TransactionSort) {
  const order = {
    data_desc: desc(rows.data), data_asc: asc(rows.data),
    valor_desc: sql`${desc(rows.valor)} nulls last`, valor_asc: sql`${asc(rows.valor)} nulls last`,
  };
  return db.select().from(rows).orderBy(order[sort], asc(rows.id));
}

function withOrigin(row: Omit<TransactionListItem, "origem" | "connectorId"> & { connectorId: string }): TransactionListItem {
  const connector = getConnector(row.connectorId as ConnectorId);
  return { ...row, connectorId: connector.id, origem: connector.nome };
}

export async function listTransactions(
  db: Db, p: PortfolioId, q: TransactionQuery, page: number, pageSize: number,
): Promise<{ linhas: TransactionListItem[]; total: number; pagina: number }> {
  await requireSession();
  const rows = filteredTransactions(db, p, q.filtros);
  const [result] = await db.select({ total: count() }).from(rows);
  const total = result!.total;
  const pagina = Math.max(1, Math.min(page, Math.ceil(total / pageSize)));
  const items = await orderedTransactions(db, rows, q.ordem).limit(pageSize).offset((pagina - 1) * pageSize);
  return { linhas: items.map(withOrigin), total, pagina };
}

export async function listAllTransactions(db: Db, p: PortfolioId, q: TransactionQuery): Promise<TransactionListItem[]> {
  await requireSession();
  const rows = filteredTransactions(db, p, q.filtros);
  return (await orderedTransactions(db, rows, q.ordem)).map(withOrigin);
}

export async function getAssetDetail(db: Db, p: PortfolioId, assetId: string): Promise<AssetRow | null> {
  await requireSession();
  const id = assetUuid.safeParse(assetId).data;
  if (!id) return null;
  const [asset] = await db.select().from(assets).where(and(eq(assets.portfolioId, p), eq(assets.id, id)));
  return asset ?? null;
}

export async function listAssetOptions(db: Db, p: PortfolioId): Promise<{ id: string; nome: string }[]> {
  await requireSession();
  const options = await db.select({ id: assets.id, nome: assets.nome }).from(assets).where(eq(assets.portfolioId, p));
  return options.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR") || a.id.localeCompare(b.id));
}
