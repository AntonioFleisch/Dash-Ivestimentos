import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, expect, it, vi } from "vitest";
import { requireSession } from "@/lib/auth/session";
import type { Db } from "@/lib/db/create";
import { listManualEntries } from "@/lib/db/entry-queries";
import { accounts, assets, positionSnapshots, transactions } from "@/lib/db/schema";
import { createTestDb } from "../helpers/db";

vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));

let db: Db;
beforeAll(async () => { db = await createTestDb(); }, 30000);

it("exige sessão antes de ler o banco", async () => {
  const get = vi.fn(() => { throw new Error("Acesso indevido"); });
  vi.mocked(requireSession).mockRejectedValueOnce(new Error("Sem sessão"));
  await expect(listManualEntries(new Proxy(db, { get }))).rejects.toThrow("Sem sessão");
  expect(get).not.toHaveBeenCalled();
});

it("isola a pessoal, inclui cadastros importados e ordena lançamentos manuais inclusive futuros", async () => {
  const rows = [];
  for (const [nome, portfolioId, connectorId, data] of [
    ["Zeta", "pessoal", "manual", "2025-01-01"],
    ["Água", "pessoal", "manual", "2099-01-01"],
    ["Água", "pessoal", "manual", "2099-01-01"],
    ["Beta", "pessoal", "b3_import", "2099-01-02"],
    ["Demo", "demo", "manual", "2099-01-03"],
  ] as const) {
    const origin = { portfolioId, connectorId };
    const accountId = randomUUID(), assetId = randomUUID();
    await db.insert(accounts).values({ ...origin, id: accountId, descricao: nome, institutionId: "rico" });
    await db.insert(assets).values({
      ...origin, id: assetId, nome, classe: "rdb", natureza: "renda_fixa", exposicao: "nacional", moeda: "BRL",
    });
    const entry = { ...origin, accountId, assetId, data };
    const transactionId = randomUUID(), snapshotId = randomUUID();
    await db.insert(transactions).values({
      ...entry, id: transactionId, tipo: "aporte", fluxo: "externo", sourceRef: randomUUID(),
      hash: randomUUID(), valor: "10", moeda: "BRL",
    });
    await db.insert(positionSnapshots).values({ ...entry, id: snapshotId, saldoInformado: "10" });
    rows.push({ accountId, assetId, transactionId, snapshotId });
  }
  const result = await listManualEntries(db);
  const [old, a, b, imported] = rows;
  expect(result.contas.map((r) => r.id)).toEqual([
    ...[a!.accountId, b!.accountId].sort(), imported!.accountId, old!.accountId,
  ]);
  expect(result.aplicacoes.map((r) => r.id)).toEqual([
    ...[a!.assetId, b!.assetId].sort(), imported!.assetId, old!.assetId,
  ]);
  expect(result.movimentacoes.map((r) => r.id)).toEqual([
    ...[a!.transactionId, b!.transactionId].sort(), old!.transactionId,
  ]);
  expect(result.saldos.map((r) => r.id)).toEqual([
    ...[a!.snapshotId, b!.snapshotId].sort(), old!.snapshotId,
  ]);

  await db.update(accounts).set({ descricao: "Água" }).where(eq(accounts.id, result.contas[0]!.id));
  await db.update(assets).set({ nome: "Água" }).where(eq(assets.id, result.aplicacoes[0]!.id));
  await db.update(transactions).set({ valor: "10" }).where(eq(transactions.id, result.movimentacoes[0]!.id));
  await db.update(positionSnapshots).set({ saldoInformado: "10" }).where(eq(positionSnapshots.id, result.saldos[0]!.id));
  expect(await listManualEntries(db)).toEqual(result);
});
