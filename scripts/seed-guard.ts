export function assertSeedAllowed({ argv, env }: {
  argv: string[]; env: Record<string, string | undefined>;
}): void {
  if (env.DATABASE_ENV !== "development" && !argv.includes("--allow-production")) {
    throw new Error("Seed recusado: defina DATABASE_ENV=development (branch dev do Neon) ou use --allow-production.");
  }
}
