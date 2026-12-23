import { expect, it } from "vitest";
import { parseDecimalInput } from "@/lib/connectors/manual-schemas";
import { dec } from "@/lib/domain/decimal";
import { formatPlainDecimal } from "@/lib/domain/format";

it.each([
  ["1.234", "1,234"],
  ["1234", "1234"],
  ["1234.500", "1234,5"],
  ["-12.500", "-12,5"],
  ["0.000000000000000001", "0,000000000000000001"],
  ["12345678901234567890.123456789012345678", "12345678901234567890,123456789012345678"],
])("formata %s sem milhar e preserva o valor na leitura", (input, expected) => {
  const formatted = formatPlainDecimal(input);
  expect(formatted).toBe(expected);
  expect(parseDecimalInput(formatted)).toBe(dec(input).toFixed());
});
