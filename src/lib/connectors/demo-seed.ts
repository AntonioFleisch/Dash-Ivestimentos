import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db/create";
import { accounts, assets, positionSnapshots, prices, syncRuns, transactions } from "@/lib/db/schema";
import { buildDemoDataset } from "./demo";

async function clearDemo(tx: Db) {
  const ids = tx.select({ id: assets.id }).from(assets).where(eq(assets.portfolioId, "demo"));
  await tx.delete(prices).where(inArray(prices.assetId, ids));
  await tx.delete(transactions).where(eq(transactions.portfolioId, "demo"));
  await tx.delete(positionSnapshots).where(eq(positionSnapshots.portfolioId, "demo"));
  await tx.delete(syncRuns).where(eq(syncRuns.portfolioId, "demo"));
  await tx.delete(assets).where(eq(assets.portfolioId, "demo"));
  await tx.delete(accounts).where(eq(accounts.portfolioId, "demo"));
}

export async function deleteDemoPortfolio(db: Db): Promise<void> {
  await db.transaction(clearDemo);
}

export async function replaceDemoPortfolio(db: Db, now: Date) {
  const ds = await buildDemoDataset();
  const syncRunId = randomUUID();
  await db.transaction(async (tx) => {
    await clearDemo(tx);
    await tx.insert(accounts).values(ds.accounts);
    await tx.insert(assets).values(ds.assets);
    await tx.insert(syncRuns).values({
      id: syncRunId, portfolioId: "demo", connectorId: "demo", iniciadoEm: now,
      resultado: "em_processamento",
    });
    await tx.insert(transactions).values(ds.transactions.map((t) => ({ ...t, syncRunId })));
    await tx.insert(positionSnapshots).values(ds.snapshots);
    for (let i = 0; i < ds.prices.length; i += 500) {
      await tx.insert(prices).values(ds.prices.slice(i, i + 500));
    }
    await tx.update(syncRuns).set({
      resultado: "sucesso", finalizadoEm: new Date(),
      registrosProcessados: ds.transactions.length + ds.snapshots.length + ds.prices.length,
    }).where(eq(syncRuns.id, syncRunId));
  });
  return { transacoes: ds.transactions.length, snapshots: ds.snapshots.length, precos: ds.prices.length };
}
