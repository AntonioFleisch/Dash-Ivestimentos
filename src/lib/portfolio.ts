import { DEMO_ANCHOR_DATE } from "./connectors/demo";
import { todayInSaoPaulo } from "./domain/dates";
import type { IsoDate, PortfolioId } from "./domain/types";

export const PORTFOLIO_IDS = ["demo", "pessoal"] as const;

export function parsePortfolioId(x: unknown): PortfolioId | null {
  return PORTFOLIO_IDS.find((id) => id === x) ?? null;
}

export function defaultReferenceDate(p: PortfolioId, now: Date): IsoDate {
  return p === "demo" ? DEMO_ANCHOR_DATE : todayInSaoPaulo(now);
}
