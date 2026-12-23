import { DrizzleQueryError } from "drizzle-orm";
import { expect, it, vi } from "vitest";
import { GENERIC_ERROR, runOperation } from "@/lib/action-result";
import { createAccount, ManualError } from "@/lib/connectors/manual";
import { createTestDb } from "../helpers/db";

it("devolve o valor da operação bem-sucedida", async () => {
  const value = { id: "registro" };
  expect(await runOperation(async () => value)).toEqual({ ok: true, valor: value });
});

it("devolve a mensagem de um erro de regra", async () => {
  const mensagem = "Registro não encontrado.";
  const result = await runOperation(async () => { throw new ManualError(mensagem); });
  expect(result).toEqual({ ok: false, mensagem });
});

it("oculta o SQL e o valor digitado na resposta e no log de uma falha do banco", async () => {
  const db = await createTestDb();
  const descricao = "CONTA_TESTE_CONFIDENCIAL";
  const failure = db.transaction(
    (tx) => createAccount(tx, { institutionId: "rico", descricao, custodiante: null }),
    { accessMode: "read only" },
  );
  await expect(failure).rejects.toBeInstanceOf(DrizzleQueryError);
  await expect(failure).rejects.toThrow(/insert into/i);
  await expect(failure).rejects.toThrow(descricao);

  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    expect(await runOperation(() => failure)).toEqual({ ok: false, mensagem: GENERIC_ERROR });
    expect(log.mock.calls).toEqual([["Falha ao executar a operação."]]);
  } finally {
    log.mockRestore();
  }
});
