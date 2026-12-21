export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getAuthEnv } = await import("@/lib/auth/env");
    try {
      getAuthEnv();
    } catch (error) {
      // O Next 16.5 captura falhas de register() e mantém a porta aberta.
      console.error(error instanceof Error ? error.message : "Configuração de autenticação inválida.");
      process.exit(1);
    }
  }
}
