# 001d — Conectores, dados demo, lançamentos manuais e queries

## Objetivo
Implementar a camada de dados sobre o schema e o domínio de 001b: interface e registry de conectores, registro de sync_runs, conector demo com seed determinístico, conector manual (escrita na carteira pessoal), stubs da B3 e do Mercado Bitcoin, provedor de mercado simulado e as queries de leitura protegidas por `requireSession()`. Sem telas.

## Contexto e decisões relevantes
- Spec-mãe: docs/tasks/001-esqueleto-dashboard.md, seções 6 (idempotência, integridade), 8 (conectores), 12 (onde fica o quê) e 14 (decisões técnicas).
- docs/decisions.md: B3 por importação de Excel (cobre Rico e Tesouro); Mercado Bitcoin por API somente leitura; saldo de renda fixa manual como snapshot, sem gerar movimentação; upload lido em memória (limite 4 MB), só hash e metadados; demo com data âncora fixa e seed que recria a carteira demo inteira; migrations e seed sempre manuais; carteiras isoladas.
- Consome de 001b: `Db`, `createDb` (src/lib/db/create.ts), `getDb` (src/lib/db/client.ts), schema, tipos e funções de src/lib/domain (`validateTransaction`, `validateTransferPair`, `validateClassification`, `transactionHash`, `todayInSaoPaulo`, tipos). Helper `createTestDb()` em tests/helpers/db.ts.
- Consome de 001c: `requireSession()` de src/lib/auth/session.ts.
- Limite de upload: a Vercel aceita corpo de até 4,5 MB por padrão (https://vercel.com/docs/functions/limitations, conferido em 2026-12-21); usamos 4 MiB (4 194 304 bytes).
- `attachDatabasePool` (`@vercel/functions`) fecha conexões ociosas antes de a Vercel suspender a função (https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package). A documentação não cita o Pool do Neon, mas a versão 4.0.7 o aceita: detecta o pool pelo formato (`options.idleTimeoutMillis` e evento `release`). Conferido em 2026-12-22 com `@neondatabase/serverless` 1.2.2, nos tipos e em execução com conexão simulada.
- Mercado Bitcoin e B3: NÃO consulte nem presuma formatos ou endpoints; os stubs não têm parse nem rede.

## Guias a ler antes de começar
- docs/agents/dominio.md
- docs/agents/banco.md
- docs/agents/seguranca.md
- docs/agents/convencoes.md

## Arquivos permitidos
- src/lib/connectors/base.ts (criar)
- src/lib/connectors/registry.ts (criar)
- src/lib/connectors/sync-runs.ts (criar)
- src/lib/connectors/demo.ts (criar)
- src/lib/connectors/demo-seed.ts (criar)
- src/lib/connectors/manual.ts (criar)
- src/lib/connectors/manual-schemas.ts (criar)
- src/lib/connectors/b3-import.ts (criar)
- src/lib/connectors/mercado-bitcoin.ts (criar)
- src/lib/market/types.ts (criar)
- src/lib/market/simulated.ts (criar)
- src/lib/db/queries.ts (criar)
- src/lib/db/create.ts (alterar: só `attachDatabasePool`)
- package.json e pnpm-lock.yaml (alterar: só adicionar `@vercel/functions`)
- src/lib/portfolio.ts (criar)
- scripts/seed.ts (criar)
- scripts/seed-guard.ts (criar)
- src/lib/connectors/limits.ts (criar)
- tests/connectors/** (criar)
- tests/db/queries.test.ts (criar)
- tests/db/client.test.ts (alterar: só acrescentar o teste de `attachDatabasePool`)
- tests/scripts/seed-guard.test.ts (criar)

## Contrato

### src/lib/db/create.ts
- Adicionar a dependência `@vercel/functions` na versão exata `4.0.7`.
- Em `createDb`, chamar `attachDatabasePool(pool)` logo depois de criar o `Pool`. Manter `idleTimeoutMillis: 5000`, o `pool.on("error")` e a assinatura de `createDb`.
- Sem condição por ambiente: fora da Vercel (local, seed, testes) a função não segura o processo.

### src/lib/portfolio.ts
```ts
export const PORTFOLIO_IDS = ['demo', 'pessoal'] as const;
export function parsePortfolioId(x: unknown): PortfolioId | null;
export function defaultReferenceDate(p: PortfolioId, now: Date): IsoDate; // demo → DEMO_ANCHOR_DATE; pessoal → todayInSaoPaulo(now)
```

### src/lib/connectors/base.ts
```ts
export type Capacidade = 'nao_implementado' | 'nao_configurado' | 'disponivel';
export type SyncResultado = 'em_processamento' | 'sucesso' | 'erro' | 'nao_implementado';
export interface ConnectorCapabilities {
  capacidade: Capacidade;
  sincronizar: boolean;        // exibe ação "Sincronizar"
  importarArquivo: boolean;    // exibe ação "Importar arquivo"
  lancamentoManual: boolean;   // exibe ação "Lançar manualmente"
  instituicoes: InstitutionId[];
  descricao: string;           // pt-BR, diz claramente o que está ou não implementado
}
export interface NormalizedTransaction { accountId: string; assetId: string | null; data: IsoDate; tipo: TipoMovimentacao; quantidade: DecimalString | null; precoUnitario: DecimalString | null; valor: DecimalString | null; taxas: DecimalString | null; moeda: string; fluxo: Fluxo; transferRef: string | null; sourceRef: string }
export interface ObservedPosition { accountId: string; assetId: string; data: IsoDate; quantidade: DecimalString | null; saldoInformado: DecimalString | null }
export interface ConnectorResult { resultado: Exclude<SyncResultado, 'em_processamento'>; transacoes: NormalizedTransaction[]; posicoes: ObservedPosition[]; referenciasOrigem: string[]; avisos: string[]; erros: string[]; metadados: Record<string, string> }
export interface ConnectorContext { db: Db; portfolioId: PortfolioId; now: Date }
export interface UploadedFile { nome: string; tamanho: number; bytes: Uint8Array }
export interface Connector {
  id: ConnectorId;
  nome: string; // "Dados de demonstração", "Lançamentos manuais", "Importação de arquivos B3", "Mercado Bitcoin"
  validateConfig(env: Record<string, string | undefined>): { ok: true } | { ok: false; motivo: string };
  getCapabilities(env: Record<string, string | undefined>): ConnectorCapabilities;
  sync?(ctx: ConnectorContext): Promise<ConnectorResult>;
  importFile?(ctx: ConnectorContext, file: UploadedFile): Promise<ConnectorResult>;
}
```
Conectores NÃO calculam patrimônio. Persistir `transacoes`/`posicoes` de um conector real fica para a task do primeiro conector real; nesta task nenhum conector com `sync`/`importFile` devolve registros.

### src/lib/connectors/registry.ts
- `CONNECTORS: Readonly<Record<ConnectorId, Connector>>` e `getConnector(id)`. Único ponto que lista conectores.
- Capacidades: demo → disponivel (sem sincronizar; recriado por `pnpm db:seed`), instituições as quatro; manual → disponivel, lancamentoManual, instituições as quatro; b3_import → nao_implementado, importarArquivo, instituições `rico` e `tesouro_direto`; mercado_bitcoin → nao_implementado, sincronizar, instituição `mercado_bitcoin`.
- A capacidade é calculada SÓ aqui, em código, a partir do ambiente recebido (`getCapabilities(env)`); não existe no banco. A tabela `connectors` (id, tipo) serve às FKs; todo id do registry existe nela — teste garante.

### src/lib/connectors/sync-runs.ts
```ts
export async function runConnector(ctx: ConnectorContext, connectorId: ConnectorId, action: 'sync' | { file: UploadedFile }): Promise<{ syncRunId: string; result: ConnectorResult }>;
export async function getConnectorStatuses(db: Db, portfolioId: PortfolioId): Promise<ConnectorStatus[]>;
export async function listSyncRuns(db: Db, portfolioId: PortfolioId, limit: number): Promise<SyncRunRow[]>;
export interface ConnectorStatus { connectorId: ConnectorId; ultimaTentativa: SyncRunRow | null; ultimoSucesso: SyncRunRow | null; erroRecente: string | null; registrosProcessados: number | null }
```
- `runConnector`: cria sync_run `em_processamento`, chama o conector, finaliza com `resultado`, `finalizado_em`, `registros_processados` e `erro` (mensagem genérica em pt-BR, sem valores financeiros nem segredos). Exceção do conector → `erro`.
- `ultimoSucesso` considera SOMENTE `resultado = 'sucesso'`; `nao_implementado` nunca conta como sucesso.

### src/lib/connectors/b3-import.ts — STUB
- `importFile`: recusa se a extensão (case-insensitive) não for `.xlsx` ou se `bytes.length > 4_194_304` (mensagens em pt-BR: "Envie um arquivo .xlsx." / "O arquivo excede o limite de 4 MB."). Calcula SHA-256 dos bytes. Devolve `resultado: 'nao_implementado'`, `metadados: { arquivoHash, arquivoNome, arquivoTamanho }` — que `runConnector` grava em sync_runs.
- Não grava o arquivo, não faz parse, não usa o nome em caminhos, não envia a serviços externos, não cria movimentações nem snapshots. Nome guardado truncado a 255 caracteres, só como texto.
- Usa `B3_MAX_BYTES` de `src/lib/connectors/limits.ts`.

### src/lib/connectors/limits.ts
- `export const B3_MAX_BYTES = 4_194_304;` e `export const B3_ACCEPTED_EXTENSION = '.xlsx';`. Arquivo sem nenhum import: é o único de src/lib/connectors que código de cliente pode importar (validação no navegador, 001h).

### src/lib/connectors/mercado-bitcoin.ts — STUB
- `validateConfig`: informa se MB_API_KEY e MB_API_SECRET estão preenchidas, sem expor valores. Nunca é obrigatório.
- `sync`: devolve `resultado: 'nao_implementado'`. Nenhuma chamada de rede (sem `fetch`, sem SDK).

### src/lib/market/types.ts e simulated.ts
```ts
export interface PriceQuote { data: IsoDate; valor: DecimalString; moeda: string }
export interface MarketDataProvider {
  readonly fonte: string; // 'simulado'
  getDailyPrices(req: { instrumentKey: string; from: IsoDate; to: IsoDate }): Promise<PriceQuote[]>;
}
export function createSimulatedProvider(config: { seed: number; instruments: Record<string, { precoInicial: DecimalString; moeda: string; diasUteis: boolean }> }): MarketDataProvider;
```
- Passeio aleatório determinístico: PRNG inteiro com semente (ex.: mulberry32, implementado no arquivo, sem dependência); o inteiro sorteado vira `Decimal` por divisão (sem float em preço); preços com 2 casas, sempre > 0. `diasUteis: true` → só segunda a sexta (B3); `false` → todos os dias (cripto). Usado só pelo demo.

### src/lib/connectors/demo.ts
- `export const DEMO_ANCHOR_DATE: IsoDate = '2026-11-30'` (segunda-feira) e `DEMO_SEED = 20261130`. Nunca usa a data atual.
- `export async function buildDemoDataset(): Promise<DemoDataset>` com contas, ativos, movimentações, snapshots e preços de 2024-12-01 a 2026-11-30, todos em BRL e fictícios:
  - Todas as contas e ativos com `connector_id = 'demo'`.
  - Rico: 2 contas (para a transferência interna); ações, FIIs, ETFs e BDRs (nomes e tickers fictícios ou genéricos; nada que pareça recomendação).
  - Tesouro (Selic, IPCA+, prefixado): contas com `institution_id = 'rico'` e `custodiante = 'Rico'`.
  - Nubank: ao menos 2 RDBs com condições diferentes (instrumentos distintos), conta Nubank.
  - Mercado Bitcoin: ao menos 2 criptos, conta Mercado Bitcoin.
  - Movimentações: compras, vendas (nunca acima da posição), aportes, resgates, proventos, taxas e ao menos uma transferência (par com `transfer_ref`) entre as duas contas Rico. Fluxos conforme `MOVEMENT_RULES`.
  - Preços diários dos ativos de mercado (provedor simulado, fonte `simulado`), preço disponível em DEMO_ANCHOR_DATE.
  - Snapshots mensais (último dia de cada mês, e na âncora) de saldo de todos os ativos de renda fixa, coerentes com aportes e resgates (saldo cresce de forma plausível; resgate reduz). Também há snapshot em toda data de movimentação de RF (compra, venda, aporte ou resgate com ativo RF), refletindo a movimentação — evita quedas falsas no gráfico entre a saída do caixa e o próximo saldo.
  - Saldo em conta coerente (docs/decisions.md, caixa derivado): dinheiro entra nas contas por aportes externos sem ativo (ou direto na RF por aporte com ativo RF); compras só acontecem com caixa suficiente; vendas e proventos voltam ao caixa; resgates externos saem do caixa ou direto da RF. O caixa de toda conta, calculado por `cashBalance`, nunca é negativo em nenhuma data.
  - IDs determinísticos: UUID derivado de SHA-256 de uma chave estável (ex.: `demo:account:rico-1`); `source_ref` `demo:<n>`; `hash` via `transactionHash`. Rodar duas vezes produz exatamente os mesmos dados.
  - Toda movimentação passa em `validateTransaction(t, ativoDeT)`; todo par em `validateTransferPair`.

### src/lib/connectors/demo-seed.ts
```ts
export async function replaceDemoPortfolio(db: Db, now: Date): Promise<{ transacoes: number; snapshots: number; precos: number }>;
export async function deleteDemoPortfolio(db: Db): Promise<void>;
```
- Ambas operam SOMENTE em `portfolio_id = 'demo'` (constante no código, não parâmetro) e numa única transação de banco.
- Ordem de exclusão explícita: prices dos ativos demo → transactions → position_snapshots → sync_runs → assets → accounts. Mantém a linha `portfolios('demo')`.
- `replaceDemoPortfolio` exclui, insere o dataset e registra um sync_run do conector `demo` com `resultado = 'sucesso'` e `registros_processados`; as transações demo apontam para esse sync_run.

### src/lib/connectors/manual.ts e manual-schemas.ts
Escrita SOMENTE na carteira `pessoal` (constante no código). Funções recebem `db` e entrada já validada; não conhecem sessão (as Server Actions de 001i chamam `requireSession()` antes). Todas as que tocam mais de uma linha usam transação.

`manual-schemas.ts` exporta os schemas zod usados pelas Server Actions (entrada de formulário: strings), com mensagens em pt-BR:
- `parseDecimalInput(s)`: aceita "1234,56", "1.234,56" e "1234.56" → `DecimalString` canônica; recusa vazio, notação exponencial e mais de 18 casas. Manipulação de string; sem `Number`.
- Datas `aaaa-mm-dd` válidas; IDs uuid.
- `accountInput`, `assetInput` (aplica `validateClassification`; classe `caixa` não é cadastrável), `transactionInput` (valida formato e campos; `validateTransaction` é aplicada em `manual.ts`, depois de carregar o ativo da carteira pessoal; o formulário informa a quantidade em módulo e a função aplica o sinal do tipo), `transferInput` (ativo opcional — sem ativo é transferência de caixa em BRL; conta origem e destino diferentes; quantidade ou valor > 0; data), `balanceInput` (conta, ativo de renda fixa, data, saldo ≥ 0).

`manual.ts`:
```ts
createAccount / updateAccount / deleteAccount
createAsset / updateAsset / deleteAsset
createTransaction / updateTransaction / deleteTransaction
createTransfer / updateTransfer / deleteTransfer     // sempre o par, na mesma transação, com transfer_ref novo (uuid)
createBalanceSnapshot / updateBalanceSnapshot / deleteBalanceSnapshot
```
Regras:
- IDs recebidos são verificados: existem e pertencem a `pessoal`; senão erro "Registro não encontrado." (mesma mensagem para inexistente e de outra carteira).
- Contas e ativos criados pelo manual gravam `connector_id = 'manual'`.
- Só edita/exclui contas, ativos, transações e snapshots com `connector_id = 'manual'`; os de outro conector → erro "Este registro veio de outra fonte e não pode ser alterado aqui."
- `createTransaction` e `updateTransaction`: carregam o ativo (se houver) da carteira pessoal e chamam `validateTransaction(t, ativo)` antes de gravar; erros voltam como mensagens em pt-BR.
- `createTransaction`: `source_ref` = uuid novo; `hash = transactionHash({ connectorId: 'manual', accountId, sourceRef })`; `connector_id = 'manual'`; `sync_run_id` nulo. Edição preserva `source_ref` e `hash`. Duas entradas idênticas são duas movimentações.
- Transferência: saída com quantidade negativa e entrada positiva, mesmo ativo, mesma data, `fluxo = 'interno'`. Excluir/editar uma perna afeta o par.
- `deleteAccount` e `deleteAsset` recusam se houver movimentação, snapshot ou preço ligado ("Exclua antes os lançamentos desta conta/aplicação.").
- `updateAsset` recusa mudar a `classe` se o ativo tiver movimentação, snapshot ou preço ligado, de qualquer conector ("Exclua antes os lançamentos desta aplicação para mudar a classe."). A `moeda` segue a mesma regra desde a 001k. Os demais campos continuam editáveis. Motivo: um aporte ligado a um ativo que deixou de ser renda fixa faz `cashEffect` lançar erro e derruba a avaliação da carteira inteira.
- `createBalanceSnapshot`: só para ativo de renda fixa; grava `position_snapshots` com `saldo_informado`, `quantidade` nula, `connector_id = 'manual'`; NÃO cria movimentação; segundo saldo na mesma data para o mesmo par → erro "Já existe saldo nesta data; edite o existente."; datas diferentes preservam o histórico.
- Movimentações manuais podem usar contas/ativos de outra origem da carteira pessoal (ex.: lançar um aporte numa conta vinda da B3), mas nunca alterá-los.

### src/lib/db/queries.ts (`import 'server-only'`)
Toda função exportada começa com `await requireSession()`.
```ts
export async function getPortfolioDataset(db: Db, portfolioId: PortfolioId, refDate: IsoDate): Promise<PortfolioDataset>; // só registros da carteira e com data ≤ refDate; NUMERIC como string
export async function listInstitutions(db: Db): Promise<Institution[]>;
export async function getConnectorOverview(db: Db, portfolioId: PortfolioId): Promise<Array<{ connector: { id: ConnectorId; nome: string }; capabilities: ConnectorCapabilities; status: ConnectorStatus }>>;
```
001e acrescenta funções neste arquivo; a partir da 001g, cada área tem o próprio arquivo de queries, com a mesma regra.

### scripts/seed-guard.ts e scripts/seed.ts
- `assertSeedAllowed({ argv, env }): void` — permite se `env.DATABASE_ENV === 'development'` OU `argv` contém `--allow-production`; caso contrário lança erro "Seed recusado: defina DATABASE_ENV=development (branch dev do Neon) ou use --allow-production." Ausência da variável = recusa.
- `scripts/seed.ts`: carrega `.env.local` se existir (`process.loadEnvFile`), chama `assertSeedAllowed`, cria o cliente com `createDb(process.env.DATABASE_URL)` (não importa client.ts nem nada com `server-only`), chama `replaceDemoPortfolio`, imprime só contagens. Sai com código 1 em erro, sem imprimir a connection string.
- `DATABASE_ENV` já está no .env.example e no README (task 001a).

## Fora de escopo
- Telas, Server Actions, Route Handlers (001e, 001g, 001h e 001i).
- Parse de Excel da B3, chamadas à API do Mercado Bitcoin, preços reais, Nubank automático.
- Persistência genérica de resultados de conectores reais; reconciliação; detecção de duplicidade entre fontes.
- Alterar schema ou migrations (se faltar algo, pare e reporte — mudança de schema é task própria).
- Alterar package.json além de adicionar `@vercel/functions`.

## Critérios de aceite
- [ ] `pnpm db:seed` duas vezes contra o branch dev produz os mesmos dados (mesmas contagens e mesmos hashes); a carteira pessoal fica intacta.
- [ ] `pnpm db:seed` sem `DATABASE_ENV=development` e sem `--allow-production` sai com erro e não conecta ao banco.
- [ ] Dataset demo cobre as quatro instituições; Tesouro com `institution_id = 'rico'`; ao menos uma transferência; nenhuma venda acima da posição.
- [ ] `valuePortfolio(dataset demo, DEMO_ANCHOR_DATE)` tem `parcial: false` e nenhuma posição desatualizada.
- [ ] Stubs registram `nao_implementado` com hash/nome/tamanho (B3) e nunca aparecem como último sucesso.
- [ ] Mercado Bitcoin não faz nenhuma chamada de rede.
- [ ] Toda função exportada de queries.ts rejeita quando `requireSession` rejeita.
- [ ] `updateAsset` não muda a classe de ativo com lançamentos.
- [ ] `createDb` registra o pool com `attachDatabasePool`; em package.json, só `@vercel/functions` foi adicionada.
- [ ] `pnpm lint; pnpm typecheck; pnpm test` passam sem DATABASE_URL.

## Testes obrigatórios
tests/connectors/ e tests/db/ (PGlite via `createTestDb`; `vi.mock('@/lib/auth/session')` onde houver queries):
- Seed 2x: contagens iguais, conjunto de hashes igual, nenhuma duplicata.
- Isolamento: criar dados manuais em `pessoal`, rodar `replaceDemoPortfolio` e `deleteDemoPortfolio` → pessoal intacto; `getPortfolioDataset('pessoal')` não contém nenhum ativo ou preço demo, mesmo com ticker igual a um ativo demo.
- Dataset demo: determinismo (duas chamadas iguais), todas as movimentações válidas, pares de transferência válidos, quantidades nunca negativas em qualquer data, caixa de toda conta nunca negativo (verificar em toda data com movimentação), snapshot de RF em toda data de movimentação de RF, preço disponível na âncora, avaliação completa na âncora (sem alerta `caixa_negativo`).
- Manual: conta e ativo de origem `demo`/`b3_import` (inseridos direto no teste na carteira pessoal) não podem ser editados nem excluídos, com a mensagem de outra fonte; conta e ativo criados pelo manual têm `connector_id = 'manual'`; transferência de caixa cria par sem ativo; duas movimentações idênticas coexistem; editar não muda hash; excluir uma perna de transferência remove o par; conta/ativo de `demo` recusados; transação de conector `demo` não editável; `deleteAccount` com lançamentos recusado; saldo de RDB cria snapshot e zero movimentações; segundo saldo na mesma data recusado; saldos em datas diferentes preservados; correção e exclusão de snapshot manual.
- `updateAsset`: RDB com aporte → mudar a classe para ação é recusado e nada é gravado; o mesmo com só um snapshot; mudar só o nome é aceito; ativo sem lançamentos pode mudar de classe.
- `createDb`: `attachDatabasePool` (mockado com `vi.mock('@vercel/functions')`) é chamado uma vez, com o pool do cliente. Os testes existentes de tests/db/client.test.ts continuam passando sem alteração.
- `parseDecimalInput`: "1.234,56" → "1234.56"; "0,000000000000000001" aceito; 19 casas recusado; "1e3" recusado; "abc" recusado.
- B3 stub: `.xls`, `.csv` e sem extensão recusados; 4 194 305 bytes recusado; arquivo válido → sync_run `nao_implementado` com hash correto, nenhuma linha nova em transactions/position_snapshots; nenhuma escrita em disco (espiar `node:fs` para garantir que não é chamado).
- MB stub: `globalThis.fetch` espionado não é chamado; sync_run `nao_implementado`.
- `getConnectorStatuses`: com runs `nao_implementado` e `erro`, `ultimoSucesso` é null; com um `sucesso` anterior, é ele.
- Registry × banco: todo id do registry existe na tabela `connectors`; MB com e sem MB_API_KEY/SECRET continua `nao_implementado` e `validateConfig` não expõe valores.
- Queries: com `requireSession` mockado para rejeitar, todas rejeitam sem tocar no banco; `getPortfolioDataset` não retorna nada com data > refDate.
- seed-guard: sem variável → erro; `DATABASE_ENV=production` → erro; `development` → ok; `--allow-production` → ok.
- Simulado: mesma semente → mesmos preços; `diasUteis` sem sábados e domingos; preços > 0 com 2 casas.

## Paralelismo
Sequencial após: 001b e 001c
