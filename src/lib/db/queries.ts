import "server-only";
import { and, eq, exists, getTableColumns, lte, or } from "drizzle-orm";
import { requireSession } from "@/lib/auth/session";
import { getConnector } from "@/lib/connectors/registry";
import { getConnectorStatuses } from "@/lib/connectors/sync-runs";
import type { Institution, IsoDate, PortfolioDataset, PortfolioId } from "@/lib/domain/types";
import type { Db } from "./create";
import { accounts, assets, institutions, portfolios, positionSnapshots, prices, transactions } from "./schema";

export async function portfolioHasData(db: Db, portfolioId: PortfolioId): Promise<boolean> {
  await requireSession();
  const rows = await db.select({ id: portfolios.id }).from(portfolios).where(and(
    eq(portfolios.id, portfolioId),
    or(...[accounts, assets, transactions, positionSnapshots].map((table) =>
      exists(db.select().from(table).where(eq(table.portfolioId, portfolioId))),
    )),
  ));
  return rows.length > 0;
}

export async function getPortfolioDataset(
  db: Db, portfolioId: PortfolioId, refDate: IsoDate,
): Promise<PortfolioDataset> {
  await requireSession();
  const [allInstitutions, portfolioAccounts, portfolioAssets, movements, snapshots, quotes] = await Promise.all([
    db.select().from(institutions),
    db.select().from(accounts).where(eq(accounts.portfolioId, portfolioId)),
    db.select().from(assets).where(eq(assets.portfolioId, portfolioId)),
    db.select().from(transactions).where(and(
      eq(transactions.portfolioId, portfolioId), lte(transactions.data, refDate),
    )),
    db.select().from(positionSnapshots).where(and(
      eq(positionSnapshots.portfolioId, portfolioId), lte(positionSnapshots.data, refDate),
    )),
    db.select(getTableColumns(prices)).from(prices).innerJoin(assets, eq(prices.assetId, assets.id))
      .where(and(eq(assets.portfolioId, portfolioId), lte(prices.data, refDate))),
  ]);

  // As FKs de texto referenciam os IDs estáveis das tabelas de domínio.
  return {
    portfolioId, institutions: allInstitutions, accounts: portfolioAccounts, assets: portfolioAssets,
    transactions: movements, snapshots, prices: quotes,
  } as PortfolioDataset;
}

export async function listInstitutions(db: Db): Promise<Institution[]> {
  await requireSession();
  return db.select().from(institutions).orderBy(institutions.nome);
}

export async function getConnectorOverview(db: Db, portfolioId: PortfolioId) {
  await requireSession();
  const statuses = await getConnectorStatuses(db, portfolioId);
  return statuses.map((status) => {
    const { id, nome, getCapabilities } = getConnector(status.connectorId);
    return { connector: { id, nome }, capabilities: getCapabilities(process.env), status };
  });
}
