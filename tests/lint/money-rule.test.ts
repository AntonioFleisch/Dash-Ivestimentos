import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const eslint = new ESLint();
const cases = [
  ["parseFloat(s)", "no-restricted-globals"],
  ["parseInt(s)", "no-restricted-globals"],
  ["Number(s)", "no-restricted-syntax"],
  ["new Number(s)", "no-restricted-syntax"],
  ["Number.parseFloat(s)", "no-restricted-syntax"],
  ["Number.parseInt(s)", "no-restricted-syntax"],
  ["+s", "no-restricted-syntax"],
] as const;

async function lint(expression: string, filePath: string) {
  const [result] = await eslint.lintText(`const v = ${expression};`, { filePath });
  if (!result) throw new Error(`ESLint não analisou ${filePath}`);
  expect(result.fatalErrorCount).toBe(0);
  return result.messages.filter((message) => message.severity === 2);
}

describe.each(["domain", "db", "connectors", "market"])("src/lib/%s", (directory) => {
  const filePath = `src/lib/${directory}/x.ts`;

  it.each(cases)("bloqueia %s", async (expression, ruleId) => {
    expect(await lint(expression, filePath)).toMatchObject([
      { ruleId, message: expect.stringContaining("docs/agents/dominio.md") },
    ]);
  });

  it.each(["Number.isInteger(n)", "Number.MAX_SAFE_INTEGER"])("permite %s", async (expression) => {
    expect(await lint(expression, filePath)).toEqual([]);
  });
});

it.each(cases)("permite %s em componentes", async (expression) => {
  expect(await lint(expression, "src/components/x.tsx")).toEqual([]);
});
