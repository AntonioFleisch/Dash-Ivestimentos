import DecimalJS from "decimal.js";
import type { DecimalString } from "./types";

export const Decimal = DecimalJS.clone({ precision: 50, rounding: DecimalJS.ROUND_HALF_UP });
export type Decimal = DecimalJS;

export function dec(s: DecimalString): Decimal {
  return new Decimal(s);
}

export function toDecimalString(d: Decimal): DecimalString {
  return d.toFixed();
}
