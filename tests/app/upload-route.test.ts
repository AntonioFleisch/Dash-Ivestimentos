import { createHash } from "node:crypto";
import fs from "node:fs";
import { redirect } from "next/navigation";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/(app)/conexoes/b3/upload/route";
import { GENERIC_ERROR } from "@/lib/action-result";
import { requireSession } from "@/lib/auth/session";
import { B3_MAX_BYTES } from "@/lib/connectors/limits";
import { getConnector } from "@/lib/connectors/registry";
import { listSyncRuns } from "@/lib/connectors/sync-runs";
import { getDb, type Db } from "@/lib/db/client";
import { positionSnapshots, transactions } from "@/lib/db/schema";
import { createTestDb } from "../helpers/db";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get }) }));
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

function request(file?: File) {
  const body = new FormData();
  if (file) body.set("arquivo", file);
  return new Request("http://localhost/conexoes/b3/upload", { method: "POST", body });
}

async function check(response: Response, status: number, mensagem: string, resultado = "erro") {
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual({ resultado, mensagem });
}

it("propaga o redirect antes de consultar a carteira ou ler o corpo", async () => {
  vi.mocked(requireSession).mockImplementationOnce(async () => redirect("/login"));
  const req = request();
  await expect(POST(req)).rejects.toThrow("NEXT_REDIRECT");
  expect(req.bodyUsed).toBe(false);
  expect(get).not.toHaveBeenCalled();
  expect(getDb).not.toHaveBeenCalled();
});

it("recusa a demo antes de ler o arquivo ou criar execução", async () => {
  get.mockReturnValueOnce({ value: "demo" });
  const req = request(new File(["teste"], "teste.xlsx"));
  await check(await POST(req), 400, "Disponível na carteira pessoal.");
  expect(req.bodyUsed).toBe(false);
  expect(getDb).not.toHaveBeenCalled();
});

it("rejeita arquivos ausentes ou vazios", async () => {
  for (const file of [undefined, new File([], "vazio.xlsx")]) {
    await check(await POST(request(file)), 400, "Escolha um arquivo .xlsx.");
  }
  expect(getDb).not.toHaveBeenCalled();
});

it("recusa acima de 4 MB antes de arrayBuffer", async () => {
  const file = new File([new Uint8Array(B3_MAX_BYTES + 1)], "grande.xlsx");
  const form = new FormData();
  form.set("arquivo", file);
  const req = request();
  vi.spyOn(req, "formData").mockResolvedValue(form);
  const read = vi.spyOn(file, "arrayBuffer");
  await check(await POST(req), 413, "O arquivo excede o limite de 4 MB.");
  expect(read).not.toHaveBeenCalled();
  expect(getDb).not.toHaveBeenCalled();
});

it("devolve a recusa do conector para outra extensão", async () => {
  await check(await POST(request(new File(["teste"], "teste.csv"))), 400, "Envie um arquivo .xlsx.");
});

it("distingue a falha interna de importFile de uma falha no banco", async () => {
  vi.spyOn(getConnector("b3_import"), "importFile").mockRejectedValueOnce(new Error("detalhe privado"));
  await check(await POST(request(new File(["teste"], "teste.xlsx"))), 400, "Não foi possível executar o conector.");
});

it("aceita 4 MB, guarda apenas metadados e não grava em disco nem cria posições ou movimentações", async () => {
  const bytes = new Uint8Array(B3_MAX_BYTES);
  const req = request(new File([bytes], "limite.xlsx"));
  const writes = [
    vi.spyOn(fs, "writeFile"), vi.spyOn(fs, "writeFileSync"),
    vi.spyOn(fs.promises, "writeFile"), vi.spyOn(fs, "createWriteStream"),
  ];
  await check(await POST(req), 200,
    "Recebido, mas a importação ainda não está implementada. Nenhum dado foi gravado.", "nao_implementado");
  for (const write of writes) expect(write).not.toHaveBeenCalled();
  expect((await listSyncRuns(db, "pessoal", 1))[0]).toMatchObject({
    connectorId: "b3_import", resultado: "nao_implementado", registrosProcessados: 0,
    arquivoNome: "limite.xlsx", arquivoTamanho: B3_MAX_BYTES, arquivoHash: createHash("sha256").update(bytes).digest("hex"),
  });
  expect(await db.select().from(transactions)).toEqual([]);
  expect(await db.select().from(positionSnapshots)).toEqual([]);
});

it("com cookie, protege SQL, valores e nome do arquivo na resposta e nos logs", async () => {
  const logs = (["error", "warn", "log"] as const).map((key) => vi.spyOn(console, key).mockImplementation(() => {}));
  vi.spyOn(db, "update").mockImplementationOnce(() => { throw new Error("UPDATE sync_runs SET arquivo_nome = 'sigilo-9123.xlsx'"); });
  await check(await POST(request(new File(["valor-7812"], "sigilo-9123.xlsx"))), 500, GENERIC_ERROR);
  expect(get).toHaveBeenCalledWith("carteira");
  for (const log of logs) {
    for (const args of log.mock.calls) expect(args).toEqual(["Falha ao executar a operação."]);
  }
});
