import { afterEach, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";

afterEach(() => vi.unstubAllEnvs());

it("lê a URL sob demanda e reutiliza o cliente sem abrir uma conexão", () => {
  vi.stubEnv("DATABASE_URL", undefined);
  expect(getDb).toThrow("DATABASE_URL não configurada");
  vi.stubEnv("DATABASE_URL", "postgresql://localhost/test");
  const db = getDb();
  expect(getDb()).toBe(db);
  expect(db.transaction).toBeTypeOf("function");
});
