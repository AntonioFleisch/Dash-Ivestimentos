import "server-only";
import { ManualError } from "@/lib/connectors/manual";

export interface ActionResult {
  ok: boolean;
  mensagem: string;
}

export const GENERIC_ERROR = "Não foi possível concluir a operação. Tente novamente.";

// Passe apenas a escrita ou o conector. Chame requireSession() e funções que a usam
// antes de runOperation para que o catch não capture o redirecionamento do Next.
export async function runOperation<T>(
  operation: () => Promise<T>,
): Promise<{ ok: true; valor: T } | { ok: false; mensagem: string }> {
  try {
    return { ok: true, valor: await operation() };
  } catch (error) {
    if (error instanceof ManualError) return { ok: false, mensagem: error.message };
    console.error("Falha ao executar a operação.");
    return { ok: false, mensagem: GENERIC_ERROR };
  }
}
