import { afterEach, expect, it, vi } from "vitest";
import { attachDatabasePool } from "@vercel/functions";
import type { Pool } from "@neondatabase/serverless";
import { createDb, type Db } from "@/lib/db/create";
import { getDb } from "@/lib/db/client";

vi.mock("@vercel/functions", () => ({ attachDatabasePool: vi.fn() }));

it("registra o pool do cliente na Vercel uma única vez", async () => {
  vi.mocked(attachDatabasePool).mockClear();
  const db = createDb("postgresql://localhost/test") as Db & { $client: Pool };
  expect(attachDatabasePool).toHaveBeenCalledExactlyOnceWith(db.$client);
  await db.$client.end();
});

afterEach(() => vi.unstubAllEnvs());

it("lê a URL sob demanda e reutiliza o cliente sem abrir uma conexão", () => {
  vi.stubEnv("DATABASE_URL", undefined);
  expect(getDb).toThrow("DATABASE_URL não configurada");
  vi.stubEnv("DATABASE_URL", "postgresql://localhost/test");
  const db = getDb();
  expect(getDb()).toBe(db);
  expect(db.transaction).toBeTypeOf("function");
});

it("trata erros do pool sem registrar detalhes da conexão", async () => {
  const db = createDb("postgresql://localhost/test") as Db & { $client: Pool };
  const pool = db.$client;
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    expect(pool.listenerCount("error")).toBeGreaterThan(0);
    pool.emit("error", new Error("Falha em postgresql://localhost/test"));
    expect(log.mock.calls).toEqual([["Erro em conexão ociosa do banco."]]);
  } finally {
    log.mockRestore();
    await pool.end();
  }
});
