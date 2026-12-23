# 001b — Banco (schema + migrations) e domínio (funções puras)

## Objetivo
Criar o schema Drizzle e as migrations iniciais, o cliente de banco, o helper de testes com PGlite e toda a metodologia de cálculo em src/lib/domain (classificação, semântica das movimentações, posição, avaliação, consolidação, agrupamento, alocação, variação, prioridade de preços, formatação pt-BR), com testes.

## Contexto e decisões relevantes
- Spec-mãe: docs/tasks/001-esqueleto-dashboard.md, seções 4, 5, 6, 7 e 14 (decisões técnicas 1–7). Leia essas seções inteiras antes de começar.
- docs/decisions.md: carteiras isoladas por portfolio_id; custodiante preservado e agrupamento separado; ticker não identifica instrumento; fluxo externo/interno/nenhum e transferência como par com transfer_ref; posição de mercado por movimentações e de renda fixa por snapshot; saldo manual como snapshot sem movimentação; avaliações calculadas, não materializadas; PGlite nos testes; quantidades NUMERIC até 18 casas; BDR internacional; cripto natureza própria; tesouro exibido como "Tesouro Direto".
- Decisões técnicas de 2026-12-21 (docs/decisions.md, seção "Decisões técnicas da spec 001"): quantidade com sinal + CHECK por tipo; saldo em conta derivado (classe caixa); origem (connector_id) em accounts e assets; capacidade fora do banco; Neon com Pool/WebSocket. Esta task junta schema, tipos e domínio por exceção registrada (nenhuma task paralela consome o schema).
- Depende de 001a (dependências, lint, Vitest já configurados). Roda em paralelo com 001c, que só toca src/lib/auth/, src/app/login/, src/proxy.ts, src/instrumentation.ts e tests/auth/.

## Guias a ler antes de começar
- docs/agents/dominio.md
- docs/agents/banco.md
- docs/agents/convencoes.md

## Arquivos permitidos
- src/lib/db/schema.ts (criar)
- src/lib/db/create.ts (criar)
- src/lib/db/client.ts (criar)
- drizzle/** (criar — gerado por `pnpm db:generate`, mais uma migration SQL customizada para dados de referência)
- src/lib/domain/decimal.ts (criar)
- src/lib/domain/types.ts (criar)
- src/lib/domain/classification.ts (criar)
- src/lib/domain/movements.ts (criar)
- src/lib/domain/grouping.ts (criar)
- src/lib/domain/prices.ts (criar)
- src/lib/domain/positions.ts (criar)
- src/lib/domain/valuation.ts (criar)
- src/lib/domain/allocation.ts (criar)
- src/lib/domain/variation.ts (criar)
- src/lib/domain/identity.ts (criar)
- src/lib/domain/format.ts (criar)
- src/lib/domain/dates.ts (criar)
- tests/helpers/db.ts (criar)
- tests/domain/** (criar)
- tests/db/** (criar)

## Contrato

### Banco — src/lib/db/schema.ts
Postgres via Drizzle. Enums com `pgEnum`. Colunas NUMERIC com `mode: 'string'` (o padrão do Drizzle). Datas de negócio `date` com `mode: 'string'` (aaaa-mm-dd). Timestamps técnicos `timestamp with time zone`. Nomes de colunas em snake_case como abaixo; nomes de propriedades TypeScript em camelCase.

Enums:
- `portfolio_tipo`: demo, pessoal
- `connector_tipo`: demo, manual, b3_import, mercado_bitcoin
- `sync_resultado`: em_processamento, sucesso, erro, nao_implementado
- `natureza`: renda_fixa, renda_variavel, cripto, outros, nao_classificado
- `exposicao`: nacional, internacional, desconhecida
- `classe`: acao, fii, etf, bdr, tesouro, cdb, rdb, lci, lca, cripto, outros (sem `caixa`: caixa é só posição derivada no domínio)
- `indexador`: cdi, ipca, selic, prefixado, outros, desconhecido
- `tipo_movimentacao`: compra, venda, aporte, resgate, provento, taxa, transferencia, evento_corporativo, ajuste_manual
- `fluxo`: externo, interno, nenhum

Tabelas (NN = NOT NULL):
- `portfolios`: id text PK; tipo portfolio_tipo NN UNIQUE.
- `institutions`: id text PK; nome text NN; cor text NN (hex).
- `accounts`: id uuid PK default random; portfolio_id text NN → portfolios; institution_id text NN → institutions; connector_id text NN → connectors (origem); custodiante text NULL; descricao text NN; UNIQUE(portfolio_id, id).
- `connectors`: id text PK; tipo connector_tipo NN UNIQUE. Sem coluna de capacidade (calculada pelo registry em código, task 001d).
- `sync_runs`: id uuid PK; connector_id text NN → connectors; portfolio_id text NN → portfolios; iniciado_em timestamptz NN; finalizado_em timestamptz NULL; resultado sync_resultado NN; registros_processados integer NULL; erro text NULL; arquivo_hash text NULL; arquivo_nome text NULL; arquivo_tamanho integer NULL. Nenhuma coluna para conteúdo de arquivo.
- `assets`: id uuid PK; portfolio_id text NN → portfolios; connector_id text NN → connectors (origem); nome text NN; ticker text NULL; mercado text NULL; isin text NULL; emissor text NULL; vencimento date NULL; natureza NN; exposicao NN; classe NN; indexador NULL; taxa_contratada NUMERIC(12,6) NULL; percentual_indexador NUMERIC(12,6) NULL; spread NUMERIC(12,6) NULL; moeda text NN (código ISO 4217, ex.: BRL); source_id text NULL; UNIQUE(portfolio_id, id).
  - CHECK: `indexador IS NULL` quando natureza ≠ renda_fixa.
  - Ticker NÃO é único.
- `transactions`: id uuid PK; portfolio_id text NN; account_id uuid NN; asset_id uuid NULL; connector_id text NN → connectors; sync_run_id uuid NULL → sync_runs; data date NN; tipo NN; quantidade NUMERIC(38,18) NULL; preco_unitario NUMERIC(28,10) NULL; valor NUMERIC(28,10) NULL; taxas NUMERIC(28,10) NULL; moeda text NN; fluxo NN; transfer_ref uuid NULL; source_ref text NN; hash text NN UNIQUE.
  - FK composta (portfolio_id, account_id) → accounts(portfolio_id, id).
  - FK composta (portfolio_id, asset_id) → assets(portfolio_id, id) (com asset_id NULL a FK não se aplica — comportamento padrão MATCH SIMPLE).
  - CHECKs simples: `valor >= 0`, `taxas >= 0`, `preco_unitario >= 0` (quando não nulos); `(tipo = 'transferencia') = (transfer_ref IS NOT NULL)`.
  - CHECK de sinal por tipo (quantidade com sinal em todas as movimentações: positivo entra na posição, negativo sai), um único CHECK nomeado `transactions_quantidade_sinal`:
    - compra → `quantidade IS NULL OR quantidade > 0`
    - venda → `quantidade IS NULL OR quantidade < 0`
    - transferencia, evento_corporativo, ajuste_manual → `quantidade IS NOT NULL AND quantidade <> 0`
    - aporte, resgate, provento, taxa → `quantidade IS NULL`
    (quantidade nula em compra/venda só é válida para renda fixa — regra do domínio, não do banco.)
  - CHECK `transactions_valor_obrigatorio`: compra, venda, aporte, resgate, provento, taxa → `valor IS NOT NULL` (o efeito no caixa depende dele).
- `position_snapshots`: id uuid PK; portfolio_id text NN; account_id uuid NN; asset_id uuid NN; data date NN; quantidade NUMERIC(38,18) NULL; saldo_informado NUMERIC(28,10) NULL; connector_id text NN → connectors.
  - FKs compostas iguais às de transactions.
  - CHECK `quantidade IS NOT NULL OR saldo_informado IS NOT NULL`; `quantidade >= 0`; `saldo_informado >= 0`.
  - UNIQUE(account_id, asset_id, data, connector_id).
- `prices`: asset_id uuid NN → assets; data date NN; valor NUMERIC(28,10) NN CHECK ≥ 0; moeda text NN; fonte text NN; PK(asset_id, data, fonte).
- `indices`: codigo text NN; data date NN; valor NUMERIC(28,10) NN; PK(codigo, data). Sem uso nesta task.
- FKs sem ON DELETE CASCADE: exclusões são explícitas e em transação (task 001d).
- Índices: transactions(portfolio_id, data), position_snapshots(portfolio_id, data), prices(asset_id, data).

Exporte também os tipos inferidos (`typeof x.$inferSelect` / `$inferInsert`) que 001d usará.

### Migrations — drizzle/
1. `pnpm db:generate` gera a migration do schema (commitar o SQL e o diretório meta).
2. Migration SQL customizada (`drizzle-kit generate --custom`) com os dados de referência, idempotente (`ON CONFLICT DO NOTHING`):
   - portfolios: (`demo`, demo), (`pessoal`, pessoal).
   - institutions: `rico` "Rico", `tesouro_direto` "Tesouro Direto", `nubank` "Nubank", `mercado_bitcoin` "Mercado Bitcoin". Cores neutras e distintas entre si, sem usar as cores de marca das instituições (ex.: tons de cinza-azulado, verde-acinzentado, areia, ardósia).
   - connectors: (`demo`, demo), (`manual`, manual), (`b3_import`, b3_import), (`mercado_bitcoin`, mercado_bitcoin).
Nenhuma migration roda automaticamente.

### Banco — src/lib/db/create.ts e src/lib/db/client.ts
- `create.ts` (SEM `server-only`, não lê variáveis de ambiente; usado também pelo script de seed, que roda fora do Next):
  - `export type Db` — tipo comum ao driver do Neon e ao do PGlite (ex.: `PgDatabase<..., typeof schema>`), para que funções de 001d recebam `db: Db` e sejam testadas com PGlite.
  - `export function createDb(databaseUrl: string): Db` — cliente Drizzle do Neon com suporte a transações interativas (Pool/WebSocket — o driver HTTP não suporta `db.transaction`). Transações sempre por este cliente (Pool/WebSocket); driver HTTP é opcional e só para leituras — não é necessário nesta task. Confira na documentação oficial do Drizzle e do Neon o ciclo de vida do Pool em Functions da Vercel (criação, reuso e fechamento) e registre no PR os links consultados. Se a documentação divergir desta abordagem, PARE e reporte no PR como bloqueio.
  - Nunca importado por código de cliente (teste de 001a em tests/lint/client-imports.test.ts e `no-restricted-imports` em src/components).
- `client.ts` (`import 'server-only'`):
  - `export function getDb(): Db` — lê DATABASE_URL só quando chamado e devolve `createDb(url)` (uma instância por processo). Se ausente, lança erro com a mensagem "DATABASE_URL não configurada" — sem ecoar valores.
  - Reexporta `type Db`.

### Helper de teste — tests/helpers/db.ts
- `export async function createTestDb(): Promise<Db>` — PGlite em memória + drizzle-orm/pglite + aplica TODAS as migrations de drizzle/ (inclusive a de dados de referência) com o migrator do PGlite.
- Usado por 001b e por 001d–001i. Sem rede, sem DATABASE_URL.

### Domínio — src/lib/domain (puro: sem banco, sem `server-only`, sem Date.now() implícito, sem I/O)
Todos os valores financeiros entram e saem como `DecimalString` (string decimal canônica, ex.: "1234.5"); internamente, `Decimal` de decimal.ts.

**decimal.ts**
- Exporta `Decimal` (clone configurado: `precision: 50`, `rounding: ROUND_HALF_UP`) e helpers `dec(s: DecimalString): Decimal`, `toDecimalString(d: Decimal): DecimalString` (sem notação exponencial). Único lugar que configura decimal.js.

**types.ts** — tipos compartilhados (strings literais iguais aos enums do banco; única exceção: `Classe` inclui `'caixa'`, que não existe no banco):
```ts
export type DecimalString = string;
export type IsoDate = string; // aaaa-mm-dd
export type PortfolioId = 'demo' | 'pessoal';
export type InstitutionId = string;            // ex.: 'rico'
export type ConnectorId = 'demo' | 'manual' | 'b3_import' | 'mercado_bitcoin';
export type Natureza; Exposicao; Classe /* inclui 'caixa' */; Indexador; TipoMovimentacao; Fluxo; // uniões literais
export type AssetClasse = Exclude<Classe, 'caixa'>; // classes cadastráveis
export type PriceSource = 'simulado';

export interface Institution { id: InstitutionId; nome: string; cor: string }
export interface Account { id: string; portfolioId: PortfolioId; institutionId: InstitutionId; connectorId: ConnectorId; custodiante: string | null; descricao: string }
export interface Asset { id: string; portfolioId: PortfolioId; connectorId: ConnectorId; nome: string; ticker: string | null; classe: AssetClasse; natureza: Natureza; exposicao: Exposicao; indexador: Indexador | null; moeda: string; vencimento: IsoDate | null; emissor: string | null }
export interface Transaction { id: string; accountId: string; assetId: string | null; connectorId: ConnectorId; data: IsoDate; tipo: TipoMovimentacao; quantidade: DecimalString | null; precoUnitario: DecimalString | null; valor: DecimalString | null; taxas: DecimalString | null; moeda: string; fluxo: Fluxo; transferRef: string | null }
export interface Snapshot { id: string; accountId: string; assetId: string; connectorId: ConnectorId; data: IsoDate; quantidade: DecimalString | null; saldoInformado: DecimalString | null }
export interface Price { assetId: string; data: IsoDate; valor: DecimalString; moeda: string; fonte: string }
export interface PortfolioDataset { portfolioId: PortfolioId; institutions: Institution[]; accounts: Account[]; assets: Asset[]; transactions: Transaction[]; snapshots: Snapshot[]; prices: Price[] }
```

**classification.ts**
- `MARKET_CLASSES` = acao, fii, etf, bdr, cripto; `FIXED_INCOME_CLASSES` = tesouro, cdb, rdb, lci, lca. `isMarketClass(c)`, `isFixedIncomeClass(c)`. `outros` não é de mercado nem de renda fixa → posição "sem avaliação" nesta fase.
- `CASH_CLASSIFICATION` = `{ classe: 'caixa', natureza: 'outros', exposicao: 'nacional', indexador: null }` — classificação fixa da posição derivada "Saldo em conta".
- `validateClassification(input): string[]` (lista de erros em pt-BR): indexador só em renda_fixa; classe de RF exige natureza renda_fixa; acao/fii/etf/bdr exigem renda_variavel; cripto exige natureza cripto; bdr exige exposição internacional. Não preenche nada sozinho.
- `suggestNatureza(classe)` / `suggestExposicao(classe)` — só sugestões para formulários (bdr → internacional; demais → desconhecida, exceto tesouro → nacional).

**movements.ts** — semântica documentada em comentário no topo do arquivo, em pt-BR, e exportada como dado:
```ts
export const MOVEMENT_RULES: Record<TipoMovimentacao, {
  fluxo: Fluxo;               // único permitido nesta fase
  sinalQuantidade: 'positivo' | 'negativo' | 'diferente_de_zero' | 'nula'; // espelha o CHECK transactions_quantidade_sinal
  quantidadeOpcionalEmRendaFixa: boolean; // true em compra/venda
  ativo: 'obrigatorio' | 'proibido' | 'opcional' | 'so_renda_fixa';
  efeitoCaixa: string;        // descrição documental (tabela abaixo)
  fluxoExterno: 'entrada' | 'saida' | null;
}>;
export function cashEffect(t: Transaction, assetClasse: AssetClasse | null): DecimalString; // efeito com sinal no caixa da conta (tabela abaixo)
export function validateTransaction(t: Transaction, asset: Pick<Asset, 'id' | 'classe'> | null): string[];
// asset = o ativo de t.assetId (null quando t.assetId é null). Inconsistência (assetId sem asset, asset sem assetId ou ids diferentes) → erro "Ativo da movimentação não confere."
export function validateTransferPair(a: Transaction, b: Transaction): string[]; // mesmo transfer_ref, mesmo ativo (ou ambos sem ativo = caixa), contas diferentes, quantidades opostas que somam zero, mesma data, mesma moeda, fluxo interno
```
Quantidade tem sinal em TODAS as movimentações: positivo entra na posição, negativo sai. Regras (iguais à spec 001 §14.1–14.2):

| tipo | quantidade | ativo | efeito no caixa da conta | fluxo |
| --- | --- | --- | --- | --- |
| compra | > 0 (nula só em RF) | obrigatório | − (valor + taxas) | nenhum |
| venda | < 0 (nula só em RF) | obrigatório | + (valor − taxas) | nenhum |
| aporte | nula | opcional, só RF | sem ativo: + valor; com ativo RF: 0 | externo (entrada) |
| resgate | nula | opcional, só RF | sem ativo: − valor; com ativo RF: 0 | externo (saída) |
| provento | nula | opcional | + valor | nenhum |
| taxa | nula | opcional | − valor | nenhum |
| transferencia | ≠ 0 | opcional (sem ativo = caixa) | sem ativo: + quantidade (valor em moeda com sinal); com ativo: 0 | interno |
| evento_corporativo | ≠ 0 | obrigatório | 0 | nenhum |
| ajuste_manual | ≠ 0 | obrigatório | 0 | nenhum |

`taxas` nula conta como zero só no efeito do caixa (a taxa não informada não é inventada nem exibida como zero). Nenhuma movimentação altera saldo de renda fixa nesta fase (RF continua avaliada pelo snapshot). `validateTransaction` aplica esta tabela inteira, inclusive o que o CHECK do banco não vê (quantidade nula em compra/venda só para RF; aporte/resgate só com ativo RF) — por isso recebe o ativo junto com a movimentação. `validateTransferPair` não depende da classe e recebe só as duas movimentações.

**grouping.ts**
- `displayGroup(classe: Classe, account: Pick<Account,'institutionId'>): InstitutionId` — `tesouro` → `tesouro_direto`; demais (inclusive `caixa`) → `account.institutionId`. Única função de agrupamento usada por todas as telas.

**prices.ts**
- `PRICE_SOURCE_PRIORITY: readonly PriceSource[] = ['simulado']`.
- `pickPrice(prices, assetId, refDate): Price | null` — escolhe a fonte de maior prioridade que tenha preço com data ≤ refDate e devolve o mais recente dessa fonte; nunca combina fontes; ignora fontes fora da lista.
- `MARKET_STALE_DAYS = 7`, `FIXED_INCOME_STALE_DAYS = 45`.

**dates.ts**
- `todayInSaoPaulo(now: Date): IsoDate` (recebe `now`; nunca lê o relógio sozinho), `daysBetween(a, b)`, `addMonths(d, n)`, `endOfMonth(d)`, comparação de IsoDate como string. Sem dependências novas.

**positions.ts**
- `marketQuantity(transactions, accountId, assetId, refDate): DecimalString` — soma das quantidades com data ≤ refDate. Só é chamada para pares (conta, ativo) que têm movimentação até refDate; por isso "0" aqui significa posição zerada, não ausência de informação.
- `averageCost(transactions, accountId, assetId, refDate): DecimalString | null` — custo médio ponderado por conta: compra soma `valor + taxas` e quantidade; venda reduz custo proporcionalmente; transferência de saída reduz custo pelo médio da conta de origem e a de entrada recebe esse mesmo custo (pareada por transfer_ref). Retorna `null` (não calculável) se houver evento_corporativo, ajuste_manual, compra sem valor, ou par de transferência incompleto. Não é custo fiscal.
- `latestSnapshot(snapshots, accountId, assetId, refDate): Snapshot | null`.
- `cashBalance(transactions, assets, accountId, moeda, refDate): DecimalString` — soma de `cashEffect` das movimentações da conta naquela moeda com data ≤ refDate. Só é chamada para contas com ao menos uma movimentação de efeito no caixa ≠ 0 até refDate.

**valuation.ts**
```ts
export type ValuationStatus = 'avaliada' | 'zerada' | 'sem_avaliacao' | 'nao_avaliada_brl';
export type Alert =
  | { tipo: 'desatualizado'; desde: IsoDate }
  | { tipo: 'divergencia_snapshot'; quantidadeCalculada: DecimalString; quantidadeInformada: DecimalString; data: IsoDate }
  | { tipo: 'quantidade_negativa' }
  | { tipo: 'sem_preco' }
  | { tipo: 'sem_saldo' }
  | { tipo: 'caixa_negativo'; saldoCalculado: DecimalString };
export interface PositionValuation {
  tipo: 'ativo' | 'caixa';
  accountId: string; assetId: string | null; // null quando tipo = 'caixa'
  nome: string;                         // nome do ativo ou "Saldo em conta — <descrição da conta>"
  classificacao: { classe: Classe; natureza: Natureza; exposicao: Exposicao; indexador: Indexador | null };
  institutionId: InstitutionId; agrupamento: InstitutionId; moeda: string;
  quantidade: DecimalString | null;     // null = não aplicável (renda fixa sem quantidade) ou desconhecida
  precoUnitario: DecimalString | null;  // preço usado (mercado)
  precoMedio: DecimalString | null;
  valor: DecimalString | null;          // null = sem avaliação; NUNCA "0" por ausência
  status: ValuationStatus;
  dataValor: IsoDate | null;            // data do preço ou do snapshot usado
  fonte: string | null;                 // fonte do preço ou conector do snapshot
  desatualizada: boolean;
  alertas: Alert[];
}
export interface GroupTotal { agrupamento: InstitutionId; valor: DecimalString; numPosicoes: number; parcial: boolean }
export interface PortfolioValuation {
  dataReferencia: IsoDate;
  patrimonio: DecimalString;            // soma das posições avaliadas em BRL
  parcial: boolean;                     // existe posição sem avaliação ou não avaliada em BRL
  posicoes: PositionValuation[];        // exclui posições zeradas (mercado e caixa)
  porAgrupamento: GroupTotal[];
}
export function valuePortfolio(ds: PortfolioDataset, refDate: IsoDate): PortfolioValuation;
export function patrimonySeries(ds: PortfolioDataset, dates: IsoDate[]): { data: IsoDate; patrimonio: DecimalString; parcial: boolean }[];
```
Regras (spec 001 §7):
- Posição existe para cada par (conta, ativo) com movimentação ou snapshot até refDate.
- Mercado: quantidade = `marketQuantity`; valor = quantidade × `pickPrice`; sem preço → `sem_avaliacao` + alerta `sem_preco`; quantidade 0 → `zerada` (fora de `posicoes`); quantidade < 0 → alerta `quantidade_negativa` e `sem_avaliacao`. Snapshot de mercado com quantidade diferente da calculada na mesma data → alerta `divergencia_snapshot` (o snapshot nunca entra no valor).
- Renda fixa: valor = `saldo_informado` do snapshot mais recente ≤ refDate; sem snapshot → `sem_avaliacao` + `sem_saldo`; quantidade = quantidade do snapshot, se houver, senão null.
- Classe `outros`: `sem_avaliacao`; desde a 001k, `zerada` quando as quantidades movimentadas na conta somam zero.
- Caixa: uma posição por (conta, moeda) com efeito no caixa até refDate; valor = `cashBalance`; 0 → `zerada` (fora de `posicoes`); < 0 → `sem_avaliacao`, valor null, alerta `caixa_negativo` (patrimônio parcial); moeda ≠ BRL → `nao_avaliada_brl`. `dataValor` = refDate, `fonte` = "movimentações", nunca desatualizada, `precoMedio` null.
- Consequências obrigatórias (testadas): venda sem taxas com `valor` = quantidade × preço do dia não altera o patrimônio do dia; compra idem; resgate externo sem ativo reduz o patrimônio; aporte externo aumenta; transferência de caixa entre contas não altera.
- Moeda ≠ BRL (do ativo ou do preço): `nao_avaliada_brl`, valor null.
- Desatualizado: mercado com preço há mais de 7 dias corridos antes de refDate; RF com snapshot há mais de 45 dias. Continua avaliada, com `desatualizada: true` e alerta.
- Nada posterior a refDate é lido (movimentações, snapshots, preços).
- `porAgrupamento`: soma por `displayGroup`; a soma dos grupos é igual a `patrimonio`.

**allocation.ts**
```ts
export type AllocationDimension = 'natureza' | 'classe' | 'exposicao' | 'agrupamento' | 'indexador';
export const ALLOCATION_TOLERANCE_PP = '0.0001';
export interface AllocationSlice { chave: string; valor: DecimalString; percentual: DecimalString } // percentual em pontos (0–100), não arredondado
export function allocate(v: PortfolioValuation, dim: AllocationDimension): // usa posicao.classificacao; caixa entra como classe 'caixa'
  { fatias: AllocationSlice[]; base: DecimalString; coberturaParcial: boolean; vazia: boolean };
```
Denominador = soma das posições avaliadas; sem avaliação ficam fora; base 0 → `vazia: true`, `fatias: []`. Indexador nulo vira a chave `nao_aplicavel`. Nunca ajustar fatias para forçar 100.

**variation.ts**
```ts
export function patrimonyVariation(inicio: { patrimonio: DecimalString | null; parcial: boolean }, fim: { patrimonio: DecimalString | null; parcial: boolean }):
  { diferenca: DecimalString | null; percentual: DecimalString | null; parcialInicio: boolean; parcialFim: boolean };
```
`percentual` só quando início conhecido e > 0; `diferenca` null quando qualquer ponta é desconhecida. Nome e documentação deixam claro que NÃO é rentabilidade.

**identity.ts**
- `transactionHash({ connectorId, accountId, sourceRef }): string` — SHA-256 hex de `v1|connectorId|accountId|sourceRef` (usar `node:crypto`). Nunca inclui só ativo/data/quantidade/valor. Calculado uma vez na criação e não muda em edições.

**format.ts** (sem `Number`/float; manipulação de string sobre Decimal)
- `formatBRL("1234.5")` → `"R$ 1.234,50"`; negativos `"-R$ 1.234,50"`.
- `formatDecimal(s, casas)`, `formatQuantity(s)` (até 8 casas, sem zeros à direita), `formatPercent(s, casas = 2)` → `"12,34%"`.
- `formatDate("2026-01-31")` → `"31/01/2026"`; `formatDateTime(iso UTC)` → horário de America/Sao_Paulo (Intl permitido para datas).
- Arredondamento ROUND_HALF_UP só aqui.

## Fora de escopo
- Conectores, seed, dados demo, queries de leitura, Server Actions, telas (001d–001i).
- Autenticação (001c).
- Rentabilidade, TWR/MWR, precificação de renda fixa, câmbio, reconciliação.
- Alterar package.json, configs de lint/Vitest/TS (se faltar algo, pare e reporte).

## Critérios de aceite
- [ ] `pnpm db:generate` não gera diff após o commit (schema e migrations em sincronia).
- [ ] Migrations aplicam do zero em PGlite e criam os dados de referência (2 portfolios, 4 instituições, 4 conectores).
- [ ] Banco recusa transação e snapshot com conta ou ativo de outra carteira (FK composta).
- [ ] Banco aceita duas transações economicamente idênticas com hashes diferentes e recusa hash repetido.
- [ ] Banco recusa quantidade com sinal incompatível com o tipo (CHECK `transactions_quantidade_sinal`) e valor nulo nos tipos que exigem valor.
- [ ] accounts e assets têm `connector_id` de origem NOT NULL; tabela connectors sem coluna de capacidade.
- [ ] Caixa derivado: venda não altera o patrimônio no dia; resgate externo reduz o patrimônio e é fluxo externo; caixa negativo = sem avaliação sinalizada.
- [ ] Ciclo de vida do Pool do Neon conferido na documentação oficial, com links no PR (ou bloqueio reportado).
- [ ] Domínio sem `server-only`, sem acesso a banco, sem relógio implícito; lint de dinheiro passa.
- [ ] Testes cobrem todos os critérios "Financeiros" da spec 001 §13 que dependem só do domínio.
- [ ] `pnpm lint; pnpm typecheck; pnpm test` passam sem DATABASE_URL.

## Testes obrigatórios
tests/domain/ (puros, com datasets pequenos montados no teste):
- Soma de `porAgrupamento` = `patrimonio`, inclusive com posições parciais.
- Alocação soma 100 com tolerância 0,0001 p.p. em caso de divisão não exata (ex.: três posições iguais); carteira vazia → `vazia`, sem exceção; posição sem avaliação fora do denominador e `coberturaParcial: true`.
- Tesouro custodiado em conta `rico` cai em `tesouro_direto`, contado uma vez; `institutionId` continua `rico`.
- Par de transferência: patrimônio antes = depois; quantidade sai de uma conta e entra na outra; nenhum fluxo externo. Idem para transferência de caixa (sem ativo).
- Caixa: venda (sem taxas, valor = quantidade × preço do dia) não altera o patrimônio no dia; compra idem; venda com taxa reduz o patrimônio exatamente pela taxa; resgate externo sem ativo reduz o patrimônio e tem fluxo externo de saída; aporte externo sem ativo aumenta e tem fluxo externo de entrada; aporte com ativo RF não altera o caixa; provento aumenta o caixa; saldo negativo → `sem_avaliacao`, alerta `caixa_negativo`, `parcial: true`; caixa zerado não aparece em `posicoes`.
- `cashEffect` para cada linha da tabela de movements.ts.
- RF antes do primeiro snapshot → `sem_avaliacao`, valor null (não "0"); mercado sem preço → `sem_avaliacao`; patrimônio `parcial: true`.
- Preço com 8 dias → `desatualizada`; com 7 → não. Saldo RF com 46 dias → desatualizado; com 45 → não.
- Avaliação histórica ignora movimentação, snapshot e preço com data > refDate.
- Variação: início null ou "0" → percentual null; início > 0 → percentual correto.
- Compra/venda/transferência: quantidades coerentes; venda acima da posição → alerta `quantidade_negativa`.
- Preço médio: compra, compra, venda parcial; transferência leva o custo; evento_corporativo → null.
- `validateTransaction` e `validateTransferPair` recusam combinações inválidas (fluxo errado, sinal errado, par que não soma zero, compra sem quantidade de ativo de mercado, aporte com ativo de mercado, transferência mista ativo/caixa, `asset` que não corresponde a `t.assetId`).
- Snapshot de RDB não gera movimentação (valuation lê snapshot; transações inalteradas).
- `pickPrice` nunca combina fontes; fonte desconhecida é ignorada.
- `formatBRL`, `formatDate`, `formatPercent`, `formatQuantity` com casos de arredondamento, negativos e valores grandes (ex.: "123456789012.345").
- `transactionHash` determinístico e diferente para sourceRefs diferentes com mesmos dados econômicos.

tests/db/ (PGlite via createTestDb):
- Migrations + dados de referência.
- FK composta impede cruzar carteiras (transação e snapshot).
- Hash UNIQUE; duas transações iguais com sourceRef distintos coexistem.
- CHECKs: transferência sem transfer_ref recusada; snapshot sem quantidade e sem saldo recusado; indexador em ativo não-RF recusado.
- CHECK de sinal (um caso por linha): compra com quantidade −1 recusada e +1 aceita; venda com +1 recusada e −1 aceita; compra e venda com quantidade nula aceitas; transferencia, evento_corporativo e ajuste_manual com quantidade nula ou 0 recusados; aporte, resgate, provento e taxa com quantidade não nula recusados; compra/venda/aporte/resgate/provento/taxa sem valor recusados.
- connector_id de origem: conta e ativo sem connector_id recusados; connector_id inexistente recusado.
- Ida e volta de NUMERIC: "0.000000000000000001" e "12345678901234567890.123456789012345678" voltam idênticos como string.

## Paralelismo
Pode rodar em paralelo com: 001c / Sequencial após: 001a
