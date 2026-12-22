import { expect, it } from "vitest";
import { assertSeedAllowed } from "../../scripts/seed-guard";

it.each([undefined, "production", ""])("recusa seed com DATABASE_ENV=%s", (DATABASE_ENV) => {
  expect(() => assertSeedAllowed({ argv: [], env: { DATABASE_ENV } })).toThrow(
    "Seed recusado: defina DATABASE_ENV=development (branch dev do Neon) ou use --allow-production.",
  );
});

it("aceita desenvolvimento ou autorização explícita", () => {
  assertSeedAllowed({ argv: [], env: { DATABASE_ENV: "development" } });
  assertSeedAllowed({ argv: ["--allow-production"], env: {} });
});
