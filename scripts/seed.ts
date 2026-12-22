import { existsSync } from "node:fs";
import { replaceDemoPortfolio } from "../src/lib/connectors/demo-seed";
import { createDb } from "../src/lib/db/create";
import { assertSeedAllowed } from "./seed-guard";

async function seed() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  try {
    assertSeedAllowed({ argv: process.argv, env: process.env });
  } catch (error) {
    if (error instanceof Error) console.error(error.message);
    process.exitCode = 1;
    return;
  }
  if (!process.env.DATABASE_URL) throw new Error();
  const db = createDb(process.env.DATABASE_URL);
  console.log(await replaceDemoPortfolio(db, new Date()));
}

seed().catch(() => {
  console.error("Erro ao recriar a carteira de demonstração.");
  process.exitCode = 1;
});
