import type { DecimalString, IsoDate } from "@/lib/domain/types";

export interface PriceQuote { data: IsoDate; valor: DecimalString; moeda: string }
export interface MarketDataProvider {
  readonly fonte: string;
  getDailyPrices(req: { instrumentKey: string; from: IsoDate; to: IsoDate }): Promise<PriceQuote[]>;
}
