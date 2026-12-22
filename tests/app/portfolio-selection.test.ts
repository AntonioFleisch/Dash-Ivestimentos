import { beforeAll, expect, it, vi } from "vitest";
import { createAccount } from "@/lib/connectors/manual";
import { accountInput } from "@/lib/connectors/manual-schemas";
import type { Db } from "@/lib/db/create";
import { getSelectedPortfolio } from "@/lib/portfolio-selection";
import { createTestDb } from "../helpers/db";

let db: Db;
const get = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ get }) }));
vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));

beforeAll(async () => { db = await createTestDb(); }, 30000);

it("prioriza cookie válido e escolhe pelo conteúdo da pessoal se ausente ou inválido", async () => {
  get.mockReturnValue({ value: "pessoal" });
  expect(await getSelectedPortfolio()).toBe("pessoal");
  expect(get).toHaveBeenCalledWith("carteira");
  for (const cookie of [undefined, { value: "invalida" }]) {
    get.mockReturnValue(cookie);
    expect(await getSelectedPortfolio()).toBe("demo");
  }
  await createAccount(db, accountInput.parse({ institutionId: "rico", descricao: "Teste" }));
  for (const cookie of [undefined, { value: "invalida" }]) {
    get.mockReturnValue(cookie);
    expect(await getSelectedPortfolio()).toBe("pessoal");
  }
  get.mockReturnValue({ value: "demo" });
  expect(await getSelectedPortfolio()).toBe("demo");
});
