import "server-only";
import { cookies } from "next/headers";
import { getDb } from "./db/client";
import { portfolioHasData } from "./db/queries";
import type { PortfolioId } from "./domain/types";
import { parsePortfolioId } from "./portfolio";

export const PORTFOLIO_COOKIE = "carteira";

export async function getSelectedPortfolio(): Promise<PortfolioId> {
  const selected = parsePortfolioId((await cookies()).get(PORTFOLIO_COOKIE)?.value);
  if (selected) return selected;
  return await portfolioHasData(getDb(), "pessoal") ? "pessoal" : "demo";
}
