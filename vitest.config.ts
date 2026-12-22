import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    testTimeout: 20000,
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": resolve("src"),
      // Fora do bundler do Next, server-only lança erro. Nos testes usamos
      // o módulo vazio que o próprio pacote fornece para React Server Components.
      "server-only": resolve("node_modules/server-only/empty.js"),
    },
  },
});
