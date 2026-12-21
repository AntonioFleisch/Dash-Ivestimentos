# 001a — Scaffold do projeto

## Objetivo
Criar o projeto Next.js vazio, com todas as dependências da task 001, lint com a regra "sem number em dinheiro", scripts pnpm, .env.example e README passo a passo. CI verde sem banco nem segredos.

## Contexto e decisões relevantes
- Spec-mãe: docs/tasks/001-esqueleto-dashboard.md (seções 2, 11 e 14). Esta é a primeira subtarefa; as demais dependem dela.
- docs/decisions.md: estrutura mínima (Next.js na Vercel + Postgres gerenciado, sem Docker nem backend separado); Neon main = produção, dev = local/previews; migrations e seed sempre manuais; regra "sem number em dinheiro" garantida por lint.
- O CI já existe em .github/workflows/ci.yml e roda `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test` com Node 22. `pnpm/action-setup` lê a versão do pnpm do campo `packageManager`.
- Ambiente local do usuário: Windows + PowerShell. Scripts do package.json precisam ser multiplataforma (sem `&&`, `rm -rf`, `export VAR=`).
- Todas as dependências da task 001 entram aqui, para que 001b e 001c (paralelas) não alterem package.json.

## Guias a ler antes de começar
- docs/agents/convencoes.md
- docs/agents/dominio.md (seção "Dinheiro e quantidades", que a regra de lint garante)
- docs/agents/seguranca.md (segredos e .env.example)
- docs/agents/banco.md (scripts de migration e seed)

## Arquivos permitidos
- package.json, pnpm-lock.yaml (criar)
- tsconfig.json, next.config.ts, postcss.config.mjs, components.json (criar)
- eslint.config.mjs (criar)
- vitest.config.ts (criar)
- drizzle.config.ts (criar)
- next-env.d.ts (criar, se gerado pelo Next)
- .env.example (criar)
- README.md (criar)
- src/app/layout.tsx, src/app/page.tsx, src/app/globals.css (criar — página placeholder mínima, sem dados)
- src/lib/utils.ts (criar — o `cn()` gerado pelo shadcn init)
- tests/lint/money-rule.test.ts (criar)
- tests/lint/client-imports.test.ts (criar)
- tests/smoke.test.ts (criar, opcional, se precisar de um teste para o Vitest não falhar por ausência de testes)
- .gitignore (alterar só se o Next exigir entradas novas; não remover nada)

## Contrato
### Versões e dependências
Use as versões estáveis mais recentes no momento da implementação e registre-as no PR. Next.js ≥ 16 (a convenção de proteção de rotas é `proxy.ts`).
- Runtime: next, react, react-dom, drizzle-orm, @neondatabase/serverless, decimal.js, zod, recharts, next-themes, server-only, mais as dependências que o `shadcn init` exigir (ex.: class-variance-authority, clsx, tailwind-merge, lucide-react).
- Dev: typescript, @types/node, @types/react, @types/react-dom, tailwindcss e plugin PostCSS, eslint, eslint-config-next, drizzle-kit, vitest, @electric-sql/pglite, tsx (para rodar scripts TypeScript).
- Se o driver do Neon com Pool exigir o pacote `ws` no Node 22 segundo a documentação oficial, inclua-o; se não exigir, não inclua.
- Nenhuma outra dependência. Justifique cada uma no PR (convencoes.md).

### package.json
- `"packageManager": "pnpm@<versão exata>"`, `"engines": { "node": "22.x" }` — a Vercel escolhe a versão do Node pelo campo `engines`; com `>=22` ela usaria a mais nova, diferente do CI (corrigido no PR #2).
- Scripts (multiplataforma):
  - `dev` → `next dev`
  - `build` → `next build`
  - `start` → `next start`
  - `lint` → ESLint no projeto inteiro (sem `next lint`, que não existe no Next 16)
  - `typecheck` → `tsc --noEmit`
  - `test` → `vitest run`
  - `db:generate` → `drizzle-kit generate`
  - `db:migrate` → `drizzle-kit migrate`
  - `db:seed` → `tsx scripts/seed.ts` (o arquivo é criado na 001d; até lá o script falha com "arquivo não encontrado", o que é aceitável)
- Nenhum script roda migration ou seed em `build`, `postinstall` ou `start`.

### TypeScript
- `strict: true`, `noUncheckedIndexedAccess: true`, alias `@/*` → `src/*`.

### ESLint (eslint.config.mjs, flat config)
- Base: configuração do Next (core-web-vitals + typescript).
- Regra de dinheiro, aplicada SOMENTE a `src/lib/domain/**`, `src/lib/db/**`, `src/lib/connectors/**`, `src/lib/market/**`:
  - `no-restricted-globals`: `parseFloat`, `parseInt`.
  - `no-restricted-syntax`:
    - `CallExpression[callee.name='Number']` — proíbe `Number(x)`;
    - `NewExpression[callee.name='Number']`;
    - `MemberExpression[object.name='Number'][property.name=/^(parseFloat|parseInt)$/]`;
    - `UnaryExpression[operator='+']` — proíbe `+x`.
  - Cada entrada com mensagem em pt-BR apontando para docs/agents/dominio.md.
  - `Number.isInteger`, `Number.MAX_SAFE_INTEGER` e similares continuam permitidos (não converter valores).
- src/components/** e src/app/** ficam fora da regra.
- Isolamento de código de cliente (docs/decisions.md: create.ts nunca importado por código de cliente):
  - `no-restricted-imports` em `src/components/**` proibindo `@/lib/db/*`, `@/lib/connectors/*` (exceto `@/lib/connectors/limits`), `@/lib/auth/session`, `@/lib/auth/env`, `@/lib/market/*` e `node:*`.
  - Teste `tests/lint/client-imports.test.ts` (abaixo) cobre os arquivos `'use client'` fora de src/components.

### Vitest (vitest.config.ts)
- `environment: 'node'`, `include: ['tests/**/*.test.ts']`, alias `@` → `src`.
- Alias para `server-only` apontando para um módulo vazio nos testes (o pacote lança erro fora do bundler do Next). Documente no próprio config.

### drizzle.config.ts
- `schema: './src/lib/db/schema.ts'`, `out: './drizzle'`, `dialect: 'postgresql'`, `dbCredentials.url` lido de `process.env.DATABASE_URL`.
- Carregar `.env.local` sem dependência nova (ex.: `process.loadEnvFile` do Node 22, apenas se o arquivo existir).

### .env.example (só nomes, valores vazios, cada um com comentário de uma linha)
```
DATABASE_URL=
APP_PASSWORD=
SESSION_SECRET=
MB_API_KEY=
MB_API_SECRET=
DATABASE_ENV=
```
Comentários: mínimo de 20 caracteres para APP_PASSWORD e 32 para SESSION_SECRET; MB_* ficam vazias e o app funciona sem elas; DATABASE_ENV = `development` só no .env.local (branch dev do Neon), nunca na Vercel — o seed recusa rodar sem ela (task 001d).

### README.md (pt-BR, passo a passo, comandos PowerShell)
1. Pré-requisitos: Node 22, `corepack enable`, pnpm.
2. `pnpm install`.
3. Neon: criar projeto; branch `main` = produção; criar branch `dev`; copiar a connection string de cada branch (com e sem pooler, conforme a documentação do Neon e do Drizzle para o driver escolhido).
4. Copiar `.env.example` para `.env.local` (`Copy-Item .env.example .env.local`) e preencher com a string do branch `dev`. Gerar SESSION_SECRET em PowerShell, por exemplo com `[Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Maximum 256 }))`; ou indicar um gerador equivalente com fonte criptográfica.
5. `pnpm db:migrate` e `pnpm db:seed` (manuais). O seed só roda com `DATABASE_ENV=development` no .env.local (branch dev); `--allow-production` existe apenas para uso consciente contra produção.
6. `pnpm dev`, abrir http://localhost:3000.
7. Vercel: importar o repositório; variáveis por ambiente — Production com DATABASE_URL do branch `main`; Preview com DATABASE_URL do branch `dev`; APP_PASSWORD e SESSION_SECRET distintos por ambiente. Nenhuma em `NEXT_PUBLIC_*`.
8. Migrations em produção: rodar `pnpm db:migrate` manualmente apontando para o branch `main`, antes do merge que depende delas. Nunca `drizzle-kit push` em produção.
9. `pnpm lint; pnpm typecheck; pnpm test`.
O README não contém nenhum valor real (strings de conexão, senhas, nomes de projeto do usuário).

### Página placeholder
src/app/page.tsx exibe só o nome do app ("Dashboard de Investimentos") e o texto "Em construção". Sem dados, sem chamadas ao banco.

## Fora de escopo
- Schema, migrations, domínio, autenticação, proxy, conectores, telas (tasks 001b–001f).
- Alterar .github/workflows/ci.yml, AGENTS.md, CLAUDE.md ou docs/.
- Adicionar componentes shadcn além do `init` (cada tela adiciona os seus).
- Deploy na Vercel (o usuário faz).

## Critérios de aceite
- [ ] `pnpm install --frozen-lockfile; pnpm lint; pnpm typecheck; pnpm test` passam localmente e no CI, sem DATABASE_URL nem outros segredos definidos.
- [ ] `pnpm build` passa sem variáveis de ambiente.
- [ ] package.json tem `packageManager` com versão exata e os scripts listados; nenhum usa sintaxe exclusiva de bash.
- [ ] `tsconfig.json` com `strict` e `noUncheckedIndexedAccess`.
- [ ] Teste de lint comprova que `parseFloat(x)` (global), `parseInt(x)` (global), `Number(x)`, `new Number(x)`, `Number.parseFloat(x)` e `+x` geram erro em arquivo sob src/lib/domain, src/lib/db, src/lib/connectors e src/lib/market, e NÃO geram erro em arquivo sob src/components.
- [ ] .env.example só com nomes; nenhum valor real versionado.
- [ ] README cobre os passos 1–9 acima, com comandos PowerShell.
- [ ] Nenhum script executa migration ou seed automaticamente.

## Testes obrigatórios
- tests/lint/money-rule.test.ts: usa a API `ESLint` do pacote eslint com `lintText(código, { filePath })` para os quatro diretórios restritos e para `src/components/x.tsx`; verifica erro / ausência de erro para cada construção proibida, com um caso próprio para o `parseFloat` GLOBAL (`const v = parseFloat(s)`) separado de `Number.parseFloat`. Inclui um caso permitido (`Number.isInteger(n)`) que não gera erro.
- tests/lint/client-imports.test.ts:
  - varre src/**/*.{ts,tsx}; para todo arquivo cuja primeira instrução seja `'use client'`, falha se ele importar diretamente `@/lib/db/…`, `@/lib/connectors/…` (exceto `@/lib/connectors/limits`), `@/lib/auth/session`, `@/lib/auth/env`, `@/lib/market/…` ou `node:…`;
  - também com `lintText`: `import { createDb } from '@/lib/db/create'` em `src/components/x.tsx` gera erro.
  - Nesta task não há arquivos `'use client'` além dos gerados pelo shadcn; o teste passa vazio e passa a valer para as tasks seguintes.

## Paralelismo
Sequencial: primeira task. 001b e 001c começam depois do merge desta.
