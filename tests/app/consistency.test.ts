import { expect, it, vi } from "vitest";
import { DEMO_ANCHOR_DATE } from "@/lib/connectors/demo";
import { replaceDemoPortfolio } from "@/lib/connectors/demo-seed";
import { getPortfolioDataset } from "@/lib/db/queries";
import { dec } from "@/lib/domain/decimal";
import { applyFilters, groupPositions } from "@/lib/domain/filters";
import { valuePortfolio } from "@/lib/domain/valuation";
import { createTestDb } from "../helpers/db";

vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));

it("o patrimônio do demo confere com as quatro instituições e as linhas da carteira", async () => {
  const db = await createTestDb();
  await replaceDemoPortfolio(db, new Date());
  const ds = await getPortfolioDataset(db, "demo", DEMO_ANCHOR_DATE);
  const overview = valuePortfolio(ds, DEMO_ANCHOR_DATE);
  const portfolio = applyFilters(overview, {});
  const rows = groupPositions(portfolio, "classe").flatMap((g) => g.rows);
  expect(overview.porAgrupamento).toHaveLength(4);
  expect(overview.parcial).toBe(false);
  expect(overview.porAgrupamento.reduce((sum, g) => sum.plus(g.valor), dec("0")).toFixed()).toBe(overview.patrimonio);
  expect(rows.reduce((sum, p) => sum.plus(p.valor!), dec("0")).toFixed()).toBe(overview.patrimonio);
  expect(portfolio.patrimonio).toBe(overview.patrimonio);
}, 30000);
