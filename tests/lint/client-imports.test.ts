import { readFileSync, readdirSync } from "node:fs";
import { join, posix } from "node:path";
import { ESLint } from "eslint";
import ts from "typescript";
import { expect, it } from "vitest";

const eslint = new ESLint();
const filePath = "src/components/x.tsx";

it.each([
  "@/lib/db/create",
  "@/lib/connectors/demo",
  "@/lib/connectors/limits/private",
  "@/lib/auth/session",
  "@/lib/auth/env",
  "@/lib/market/prices",
  "node:fs",
])("bloqueia a importação de %s em componentes", async (source) => {
  const [result] = await eslint.lintText(`import { createDb } from '${source}'`, { filePath });
  expect(result?.messages).toContainEqual(
    expect.objectContaining({ ruleId: "no-restricted-imports", severity: 2 }),
  );
});

it("permite os limites de upload em componentes", async () => {
  const [result] = await eslint.lintText("import '@/lib/connectors/limits'", { filePath });
  expect(result?.errorCount).toBe(0);
});

function forbiddenImports(file: string, code: string) {
  const tree = ts.createSourceFile(file, code, ts.ScriptTarget.Latest);
  const first = tree.statements[0];
  if (
    !first ||
    !ts.isExpressionStatement(first) ||
    !ts.isStringLiteral(first.expression) ||
    first.expression.text !== "use client"
  ) {
    return [];
  }

  const violations: string[] = [];
  function visit(node: ts.Node) {
    let source: ts.Expression | undefined;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      source = node.moduleSpecifier;
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      source = node.arguments[0];
    }

    if (source && ts.isStringLiteralLike(source)) {
      const name = source.text.startsWith(".")
        ? posix.join("@", posix.dirname(file), source.text)
        : source.text;
      if (
        name.startsWith("node:") ||
        name.startsWith("@/lib/db/") ||
        name.startsWith("@/lib/market/") ||
        name === "@/lib/auth/env" ||
        name === "@/lib/auth/session" ||
        (name.startsWith("@/lib/connectors/") && name !== "@/lib/connectors/limits")
      ) {
        violations.push(`src/${file} → ${source.text}`);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return violations;
}

it("verifica arquivos de cliente mesmo fora de components", () => {
  const code = `// Comentário antes da diretiva
    "use client";
    import "@/lib/connectors/limits";
    import "../lib/auth/env";
    import("@/lib/db/create");
  `;
  expect(forbiddenImports("app/page.tsx", code)).toEqual([
    "src/app/page.tsx → ../lib/auth/env",
    "src/app/page.tsx → @/lib/db/create",
  ]);
});

it("mantém módulos do servidor fora dos arquivos 'use client' de src", () => {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" });
  const violations = files.filter((file) => /\.tsx?$/.test(file)).flatMap((file) => {
    const code = readFileSync(join("src", file), "utf8");
    return forbiddenImports(file.replaceAll("\\", "/"), code);
  });
  expect(violations).toEqual([]);
});
