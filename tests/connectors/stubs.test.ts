import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { ConnectorContext, UploadedFile } from "@/lib/connectors/base";
import { B3_MAX_BYTES } from "@/lib/connectors/limits";
import { CONNECTORS, getConnector } from "@/lib/connectors/registry";
import { getConnectorStatuses, listSyncRuns, runConnector } from "@/lib/connectors/sync-runs";
import { connectors, positionSnapshots, syncRuns, transactions } from "@/lib/db/schema";
import { createTestDb } from "../helpers/db";

let ctx: ConnectorContext;
beforeAll(async () => {
  ctx = { db: await createTestDb(), portfolioId: "pessoal", now: new Date("2026-01-01") };
}, 30000);
afterEach(() => vi.restoreAllMocks());

it("mantém o registry alinhado às FKs e as capacidades independentes de credenciais", async () => {
  const ids = (await ctx.db.select().from(connectors)).map((c) => c.id).sort();
  expect(Object.keys(CONNECTORS).sort()).toEqual(ids);
  expect(CONNECTORS.demo.getCapabilities({})).toMatchObject({ capacidade: "disponivel", sincronizar: false });
  expect(CONNECTORS.manual.getCapabilities({})).toMatchObject({ capacidade: "disponivel", lancamentoManual: true });
  expect(CONNECTORS.b3_import.getCapabilities({})).toMatchObject({
    importarArquivo: true, instituicoes: ["rico", "tesouro_direto"], capacidade: "nao_implementado",
  });
  const mb = getConnector("mercado_bitcoin");
  const env = { MB_API_KEY: "teste-chave", MB_API_SECRET: "teste-segredo" };
  expect(mb.validateConfig(env)).toEqual({ ok: true });
  for (const partial of [{}, { ...env, MB_API_KEY: " " }, { ...env, MB_API_SECRET: "" }]) {
    const result = mb.validateConfig(partial);
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain("teste-");
    expect(mb.getCapabilities(partial)).toEqual(mb.getCapabilities(env));
  }
  expect(mb.getCapabilities(env)).toMatchObject({ capacidade: "nao_implementado", sincronizar: true });
});

function upload(nome: string, bytes = new Uint8Array([1, 2, 3])): UploadedFile {
  return { nome, bytes, tamanho: bytes.length };
}

it.each(["teste.xls", "teste.csv", "teste"])("recusa %s", async (nome) => {
  const { result } = await runConnector(ctx, "b3_import", { file: upload(nome) });
  expect(result).toMatchObject({ resultado: "erro", erros: ["Envie um arquivo .xlsx."] });
});

it("valida os bytes reais mesmo com tamanho declarado incorreto", async () => {
  const file = { ...upload("teste.xlsx", new Uint8Array(B3_MAX_BYTES + 1)), tamanho: 1 };
  const { result } = await runConnector(ctx, "b3_import", { file });
  expect(result).toMatchObject({ resultado: "erro", erros: ["O arquivo excede o limite de 4 MB."] });
});

it("registra somente metadados de um arquivo no limite e não escreve no disco", async () => {
  const spies = [
    vi.spyOn(fs, "writeFile"), vi.spyOn(fs, "writeFileSync"), vi.spyOn(fs.promises, "writeFile"),
    vi.spyOn(fs, "createWriteStream"),
  ];
  const file = upload("../" + "a".repeat(260) + ".XLSX", new Uint8Array(B3_MAX_BYTES));
  const arquivoHash = createHash("sha256").update(file.bytes).digest("hex");
  const arquivoNome = file.nome.slice(0, 255);
  const { result, syncRunId } = await runConnector({ ...ctx, now: new Date("2026-01-02") }, "b3_import", { file });
  for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  expect(result.metadados).toEqual({ arquivoHash, arquivoNome, arquivoTamanho: String(B3_MAX_BYTES) });
  expect((await listSyncRuns(ctx.db, "pessoal", 1))[0]).toMatchObject({
    id: syncRunId, resultado: "nao_implementado", arquivoHash, arquivoNome, arquivoTamanho: B3_MAX_BYTES,
    registrosProcessados: 0, finalizadoEm: expect.any(Date),
  });
  expect(await ctx.db.select().from(transactions)).toHaveLength(0);
  expect(await ctx.db.select().from(positionSnapshots)).toHaveLength(0);
});

it("não consulta o Mercado Bitcoin, nem conta stubs ou falhas como sucesso", async () => {
  const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Sem rede"));
  const { result } = await runConnector(ctx, "mercado_bitcoin", "sync");
  expect(fetch).not.toHaveBeenCalled();
  expect(result.resultado).toBe("nao_implementado");
  const status = async () => (await getConnectorStatuses(ctx.db, "pessoal"))
    .find((s) => s.connectorId === "mercado_bitcoin")!;
  expect((await status()).ultimaTentativa?.resultado).toBe("nao_implementado");
  vi.spyOn(CONNECTORS.mercado_bitcoin, "sync").mockRejectedValueOnce(new Error("detalhe privado"));
  const failure = await runConnector({ ...ctx, now: new Date("2026-01-03") }, "mercado_bitcoin", "sync");
  expect(failure.result.resultado).toBe("erro");
  expect(JSON.stringify(failure)).not.toContain("privado");
  expect((await status()).erroRecente).toBeTruthy();
  expect(JSON.stringify(await status())).not.toContain("privado");
  expect((await getConnectorStatuses(ctx.db, "pessoal")).every((s) => !s.ultimoSucesso)).toBe(true);
  const id = randomUUID();
  await ctx.db.insert(syncRuns).values([
    { id, portfolioId: "pessoal", connectorId: "mercado_bitcoin", iniciadoEm: new Date("2025-12-01"), resultado: "sucesso" },
    { id: randomUUID(), portfolioId: "demo", connectorId: "mercado_bitcoin", iniciadoEm: new Date("2026-01-04"), resultado: "sucesso" },
  ]);
  expect((await status()).ultimoSucesso?.id).toBe(id);
  expect((await status()).ultimaTentativa?.id).toBe(failure.syncRunId);
});
