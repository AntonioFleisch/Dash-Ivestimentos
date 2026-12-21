import type { IsoDate, Price, PriceSource } from "./types";

export const PRICE_SOURCE_PRIORITY: readonly PriceSource[] = ["simulado"];
export const MARKET_STALE_DAYS = 7;
export const FIXED_INCOME_STALE_DAYS = 45;

export function pickPrice(prices: Price[], assetId: string, refDate: IsoDate): Price | null {
  for (const source of PRICE_SOURCE_PRIORITY) {
    let latest: Price | null = null;
    for (const price of prices) {
      if (price.assetId === assetId && price.fonte === source && price.data <= refDate &&
          (!latest || price.data > latest.data)) latest = price;
    }
    if (latest) return latest;
  }
  return null;
}
