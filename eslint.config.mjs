import { defineConfig } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const moneyMessage =
  "Use decimal.js para dinheiro e quantidades. Consulte docs/agents/dominio.md.";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    files: ["src/lib/{domain,db,connectors,market}/**/*.{js,jsx,ts,tsx,mjs,mts,cjs,cts}"],
    rules: {
      "no-restricted-globals": [
        "error",
        { name: "parseFloat", message: moneyMessage },
        { name: "parseInt", message: moneyMessage },
      ],
      "no-restricted-syntax": [
        "error",
        { selector: "CallExpression[callee.name='Number']", message: moneyMessage },
        { selector: "NewExpression[callee.name='Number']", message: moneyMessage },
        {
          selector: "MemberExpression[object.name='Number'][property.name=/^(parseFloat|parseInt)$/]",
          message: moneyMessage,
        },
        { selector: "UnaryExpression[operator='+']", message: moneyMessage },
      ],
    },
  },
  {
    files: ["src/components/**/*.{js,jsx,ts,tsx,mjs,mts,cjs,cts}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(@/lib/(db/|market/|connectors/(?!limits$)|auth/(session|env)$)|node:)",
              message: "Módulos do servidor não podem ser importados em componentes.",
            },
          ],
        },
      ],
    },
  },
]);
