# 002a — Contrato da importação: banco e tipos

## Objetivo
Criar as colunas, as restrições e os tipos que a importação e os preços reais vão usar, sem mudar nada do que o app faz hoje.

## Contexto e decisões relevantes
- Spec-mãe: docs/tasks/002-fontes-reais.md. Decisões de 2026-12-25 em docs/decisions.md.
- As tasks 002b a 002f rodam em paralelo sobre este contrato. Nomes e tipos precisam sair exatamente como abaixo.
- O conector identifica contas e ativos pela chave que eles têm na origem e nunca lida com ids do banco. Quem liga uma coisa à outra é a 002c.
- O contrato foi testado num protótipo, sem mudar nenhum teste existente.

## Guias a ler antes de começar
- docs/agents/dominio.md
- docs/agents/banco.md
- docs/agents/convencoes.md

## Arquivos permitidos
- drizzle/0002_importacao.sql, drizzle/meta/0002_snapshot.json e drizzle/meta/_journal.json (gerados pelo drizzle-kit)
- src/lib/db/schema.ts (alterar)
- src/lib/db/save-prices.ts (criar)
- src/lib/domain/types.ts (alterar — só `PriceSource`)
- src/lib/connectors/base.ts (alterar)
- src/lib/connectors/registry.ts (alterar)
- src/lib/connectors/b3-import.ts (alterar)
- src/lib/connectors/mercado-bitcoin.ts (alterar)
- src/lib/connectors/sync-runs.ts (alterar — só a contagem de registros)
- tests/db/import-contract.test.ts (criar)

## Contrato

### 1. Schema e migration
```ts
// accounts: coluna nova (assets já tem a dela)
sourceId: text("source_id"),
// accounts e assets: restrição nova em cada uma
unique().on(t.portfolioId, t.connectorId, t.sourceId),
// syncRuns: coluna nova
avisos: text("avisos").array().notNull().default([]),
```
Gerar com `corepack pnpm db:generate --name importacao`, que não acessa o banco. O SQL tem só isto:
```sql
ALTER TABLE "accounts" ADD COLUMN "source_id" text;
ALTER TABLE "sync_runs" ADD COLUMN "avisos" text[] DEFAULT '{}' NOT NULL;
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_portfolio_id_connector_id_source_id_unique" UNIQUE("portfolio_id","connector_id","source_id");
ALTER TABLE "assets" ADD CONSTRAINT "assets_portfolio_id_connector_id_source_id_unique" UNIQUE("portfolio_id","connector_id","source_id");
```
Lançamentos manuais e a demo continuam com `source_id` nulo, que o Postgres não trata como repetido.

### 2. Tipos
```ts
// src/lib/domain/types.ts
export type PriceSource = "simulado" | "b3" | "brapi" | "tesouro" | "mercado_bitcoin";

// src/lib/connectors/base.ts
export interface ImportedAccount {
  chave: string;
  institutionId: InstitutionId;
  custodiante: string | null;
  descricao: string;
}
export type ImportedAsset = { chave: string } &
  Omit<NewAsset, "id" | "portfolioId" | "connectorId" | "sourceId">;
export type ImportedTransaction = {
  conta: string;          // chave da conta
  ativo: string | null;   // chave do ativo
  sourceRef: string;
  tipo: Exclude<TipoMovimentacao, "transferencia">;
} & Pick<Transaction, "data" | "quantidade" | "precoUnitario" | "valor" | "taxas" | "moeda">;
export type ImportedPosition = { conta: string; ativo: string } &
  Pick<Snapshot, "data" | "quantidade" | "saldoInformado">;
export type ImportedPrice = { ativo: string; fonte: PriceSource } &
  Pick<Price, "data" | "valor" | "moeda">;
export interface ImportBatch {
  contas: ImportedAccount[];
  ativos: ImportedAsset[];
  transacoes: ImportedTransaction[];
  posicoes: ImportedPosition[];
  precos: ImportedPrice[];
}
export interface ConnectorResult {
  resultado: Exclude<SyncResultado, "em_processamento">;
  lote: ImportBatch;
  avisos: string[];
  erros: string[];
  metadados: Record<string, string>;
}
```
- Saem `NormalizedTransaction`, `ObservedPosition` e os campos `transacoes`, `posicoes` e `referenciasOrigem` de `ConnectorResult`.
- `emptyResult` devolve o `lote` com as cinco listas vazias. O resto dele não muda.

### 3. Capacidades junto de cada conector
- `getCapabilities` da B3 e do Mercado Bitcoin saem de registry.ts e viram exportações de b3-import.ts e mercado-bitcoin.ts, com o mesmo conteúdo.
- registry.ts importa os dois módulos com `import * as` e cita cada função pelo nome (`importFile: b3.importFile`), sem espalhar o módulo com `...`.
- Motivo: a 002d e a 002e mudam a capacidade do próprio conector sem disputar registry.ts.

### 4. Contagem de registros
Em sync-runs.ts, `registrosProcessados` passa a somar `result.lote.transacoes.length` e `result.lote.posicoes.length`. A gravação do lote e dos avisos fica para a 002c.

### 5. Gravação de preços
```ts
// src/lib/db/save-prices.ts, com "server-only"
export async function savePrices(db: Db, rows: NewPrice[]): Promise<void>
```
- Insere em blocos de 500. Se já existe preço do mesmo ativo, data e fonte, troca `valor` e `moeda`.
- A lista não pode repetir ativo, data e fonte: documentar no comentário da função. Lista vazia não faz nada.

## Fora de escopo
- Aplicar a migration em qualquer banco.
- Gravar o lote (002c), avaliar com as fontes novas (002b) e buscar preços (002f).
- tests/connectors/stubs.test.ts, que a 001m divide ao mesmo tempo, e qualquer tela.
- Dependências novas.

## Critérios de aceite
- [ ] A migration tem só os quatro comandos acima; 0000 e 0001 não mudam; rodar `db:generate` de novo não encontra diferença.
- [ ] Nenhum teste existente foi alterado, e todos passam.
- [ ] As capacidades dos dois conectores são iguais às de antes.
- [ ] Nenhum arquivo fora da lista no `git diff --stat origin/main`.
- [ ] `pnpm lint; pnpm typecheck; pnpm test` e o build passam.

## Testes obrigatórios
Em import-contract.test.ts, com PGlite:
- Mesma carteira, conector e `source_id` são recusados em contas e em ativos, com o nome da restrição. Conector diferente é aceito, e várias linhas sem chave também.
- `avisos` começa como lista vazia e devolve intacto um texto com vírgula e aspas.
- `savePrices`: lista vazia; repetir a data e a fonte troca o valor; outra data e outra fonte são preservadas; mais de 500 linhas de uma vez.

## Paralelismo
Pode rodar em paralelo com: 001k, 001l e 001m / Sequencial após: nenhuma.
Cada sessão trabalha na própria pasta (git worktree a partir de `origin/main`). Não precisa de `.env.local` nem de banco. Não rode migrations nem seed.

O preview da Vercel só abre as páginas com dados depois que a migration estiver na branch dev do Neon, o que é feito fora do PR. Registre no PR como pendência, não como falha.
