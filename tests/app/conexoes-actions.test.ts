import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { deleteDemoData, syncConnector } from "@/app/(app)/conexoes/actions";
import Connections from "@/app/(app)/conexoes/page";
import { GENERIC_ERROR } from "@/lib/action-result";
import { requireSession } from "@/lib/auth/session";
import { getConnector } from "@/lib/connectors/registry";
import { listSyncRuns } from "@/lib/connectors/sync-runs";
import { getDb, type Db } from "@/lib/db/client";
import { portfolioHasData } from "@/lib/db/queries";
import { accounts, syncRuns } from "@/lib/db/schema";
import { createTestDb } from "../helpers/db";

const { get, revalidatePath } = vi.hoisted(() => ({ get: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get }) }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ getDb: vi.fn() }));

let db: Db;
beforeAll(async () => { db = await createTestDb(); }, 30000);
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getDb).mockReturnValue(db);
  get.mockImplementation((key: string) => key === "carteira" ? { value: "pessoal" } : undefined);
});
afterEach(() => vi.restoreAllMocks());

function sync(id = "mercado_bitcoin") {
  const data = new FormData();
  data.set("connectorId", id);
  return syncConnector(data);
}

function remove(confirmation: string) {
  const data = new FormData();
  data.set("confirmacao", confirmation);
  return deleteDemoData(data);
}

it("sem sessão, página e actions propagam o redirect sem acessar a carteira ou o banco", async () => {
  for (const call of [Connections, () => sync(), () => remove("EXCLUIR")]) {
    vi.mocked(requireSession).mockImplementationOnce(async () => redirect("/login"));
    await expect(call()).rejects.toThrow("NEXT_REDIRECT");
  }
  expect(get).not.toHaveBeenCalled();
  expect(getDb).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});

it("recusa outro conector e a carteira demo sem registrar execução", async () => {
  expect(await sync("b3_import")).toMatchObject({ ok: false });
  get.mockReturnValueOnce({ value: "demo" });
  expect(await sync()).toEqual({ ok: false, mensagem: "Disponível na carteira pessoal." });
  expect(getDb).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});

it("registra a tentativa de sincronização e revalida sem anunciar sucesso", async () => {
  expect(await sync()).toEqual({
    ok: false, mensagem: "A sincronização ainda não está implementada. Nenhuma consulta foi enviada.",
  });
  expect((await listSyncRuns(db, "pessoal", 1))[0]).toMatchObject({
    connectorId: "mercado_bitcoin", resultado: "nao_implementado", registrosProcessados: 0,
  });
  expect(revalidatePath).toHaveBeenCalledWith("/conexoes");
});

it("revalida e exibe a mensagem segura quando o conector falha", async () => {
  vi.spyOn(getConnector("mercado_bitcoin"), "sync").mockRejectedValueOnce(new Error("detalhe privado"));
  expect(await sync()).toEqual({ ok: false, mensagem: "Não foi possível executar o conector." });
  expect(revalidatePath).toHaveBeenCalledWith("/conexoes");
});

it("somente EXCLUIR apaga os dados e o histórico demo, preservando a pessoal", async () => {
  const personal = { portfolioId: "pessoal", connectorId: "manual", institutionId: "rico", descricao: "Teste" };
  await db.insert(accounts).values([personal, { ...personal, portfolioId: "demo", connectorId: "demo" }]);
  await db.insert(syncRuns).values({
    id: randomUUID(), portfolioId: "demo", connectorId: "demo", iniciadoEm: new Date(), resultado: "sucesso",
  });
  const history = await listSyncRuns(db, "pessoal", 10);
  for (const confirmation of ["", "excluir", "EXCLUIR "]) {
    expect(await remove(confirmation)).toEqual({ ok: false, mensagem: "Digite EXCLUIR para confirmar." });
  }
  expect(revalidatePath).not.toHaveBeenCalled();
  expect(await portfolioHasData(db, "demo")).toBe(true);
  expect(await listSyncRuns(db, "demo", 10)).toHaveLength(1);

  expect(await remove("EXCLUIR")).toEqual({ ok: true, mensagem: "Dados demo excluídos." });
  expect(await portfolioHasData(db, "demo")).toBe(false);
  expect(await listSyncRuns(db, "demo", 10)).toEqual([]);
  expect(await db.select().from(accounts)).toMatchObject([personal]);
  expect(await listSyncRuns(db, "pessoal", 10)).toEqual(history);
  expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
});

it.each(["sync", "delete"])("com cookie, protege SQL e valores na falha de %s", async (operation) => {
  const logs = (["error", "warn", "log"] as const).map((key) => vi.spyOn(console, key).mockImplementation(() => {}));
  const fail = () => { throw new Error("SELECT * FROM accounts WHERE descricao = 'privado-9123'"); };
  vi.spyOn(db, "insert").mockImplementationOnce(fail);
  vi.spyOn(db, "transaction").mockImplementationOnce(fail);
  const response = operation === "sync" ? await sync() : await remove("EXCLUIR");
  expect(response).toEqual({ ok: false, mensagem: GENERIC_ERROR });
  expect(revalidatePath).not.toHaveBeenCalled();
  for (const log of logs) {
    for (const args of log.mock.calls) expect(args).toEqual(["Falha ao executar a operação."]);
  }
});
