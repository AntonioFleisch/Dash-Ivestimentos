import { dec } from "@/lib/domain/decimal";
import type { DecimalString } from "@/lib/domain/types";
import type { MarketDataProvider, PriceQuote } from "./types";

interface Instrument { precoInicial: DecimalString; moeda: string; diasUteis: boolean }

// Mulberry32 com estado independente por instrumento, sem converter o sorteio em float.
function generator(seed: number, key: string) {
  let state = seed;
  for (const char of key) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return (t ^ (t >>> 14)) >>> 0;
  };
}

export function createSimulatedProvider(config: {
  seed: number; instruments: Record<string, Instrument>;
}): MarketDataProvider {
  return {
    fonte: "simulado",
    async getDailyPrices({ instrumentKey, from, to }) {
      const instrument = config.instruments[instrumentKey];
      if (!instrument) throw new Error("Instrumento simulado não encontrado.");
      const next = generator(config.seed, instrumentKey);
      const quotes: PriceQuote[] = [];
      let price = dec(instrument.precoInicial);
      const end = new Date(to);
      for (const date = new Date(from); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
        if (instrument.diasUteis && [0, 6].includes(date.getUTCDay())) continue;
        if (quotes.length) {
          const change = dec(String(next() % 301)).minus("150").div("10000");
          price = price.times(change.plus("1"));
        }
        quotes.push({
          data: date.toISOString().slice(0, 10), moeda: instrument.moeda,
          valor: price.lt("0.01") ? "0.01" : price.toFixed(2),
        });
      }
      return quotes;
    },
  };
}
