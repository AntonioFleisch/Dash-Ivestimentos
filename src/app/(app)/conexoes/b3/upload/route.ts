import { GENERIC_ERROR, runOperation } from "@/lib/action-result";
import { requireSession } from "@/lib/auth/session";
import { B3_MAX_BYTES } from "@/lib/connectors/limits";
import { runConnector } from "@/lib/connectors/sync-runs";
import { getDb } from "@/lib/db/client";
import { getSelectedPortfolio } from "@/lib/portfolio-selection";

function reply(status: number, mensagem: string, resultado = "erro") {
  return Response.json({ resultado, mensagem }, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: Request) {
  await requireSession();
  const portfolioId = await getSelectedPortfolio();
  if (portfolioId === "demo") return reply(400, "Disponível na carteira pessoal.");

  const operation = await runOperation(async () => {
    const file = (await request.formData()).get("arquivo");
    if (!(file instanceof File) || !file.size) return reply(400, "Escolha um arquivo .xlsx.");
    if (file.size > B3_MAX_BYTES) return reply(413, "O arquivo excede o limite de 4 MB.");

    const bytes = new Uint8Array(await file.arrayBuffer());
    const { result } = await runConnector({ db: getDb(), portfolioId, now: new Date() }, "b3_import", {
      file: { nome: file.name, tamanho: file.size, bytes },
    });
    if (result.resultado === "erro") return reply(400, result.erros[0] ?? GENERIC_ERROR);
    return reply(200, "Recebido, mas a importação ainda não está implementada. Nenhum dado foi gravado.", result.resultado);
  });
  return operation.ok ? operation.valor : reply(500, GENERIC_ERROR);
}
