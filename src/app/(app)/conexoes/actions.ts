"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { GENERIC_ERROR, runOperation, type ActionResult } from "@/lib/action-result";
import { requireSession } from "@/lib/auth/session";
import { deleteDemoPortfolio } from "@/lib/connectors/demo-seed";
import { runConnector } from "@/lib/connectors/sync-runs";
import { getDb } from "@/lib/db/client";
import { getSelectedPortfolio } from "@/lib/portfolio-selection";

export async function syncConnector(formData: FormData): Promise<ActionResult> {
  await requireSession();
  const connector = z.literal("mercado_bitcoin").safeParse(formData.get("connectorId"));
  if (!connector.success) return { ok: false, mensagem: "Conector inválido." };
  const portfolioId = await getSelectedPortfolio();
  if (portfolioId === "demo") return { ok: false, mensagem: "Disponível na carteira pessoal." };

  const operation = await runOperation(() =>
    runConnector({ db: getDb(), portfolioId, now: new Date() }, connector.data, "sync"),
  );
  if (!operation.ok) return operation;

  revalidatePath("/conexoes");
  const { result } = operation.valor;
  if (result.resultado === "nao_implementado") {
    return { ok: false, mensagem: "A sincronização ainda não está implementada. Nenhuma consulta foi enviada." };
  }
  if (result.resultado === "erro") return { ok: false, mensagem: result.erros[0] ?? GENERIC_ERROR };
  return { ok: true, mensagem: "Sincronização concluída." };
}

export async function deleteDemoData(formData: FormData): Promise<ActionResult> {
  await requireSession();
  if (!z.literal("EXCLUIR").safeParse(formData.get("confirmacao")).success) {
    return { ok: false, mensagem: "Digite EXCLUIR para confirmar." };
  }
  const operation = await runOperation(() => deleteDemoPortfolio(getDb()));
  if (!operation.ok) return operation;

  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Dados demo excluídos." };
}
