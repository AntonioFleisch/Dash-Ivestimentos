# 001g — Telas: Ativo e Movimentações, com exportação CSV

## Objetivo
Criar a página de um ativo e o extrato unificado de movimentações, com filtros, ordenação, paginação e exportação CSV.

## Contexto e decisões relevantes
- Spec-mãe: docs/tasks/001-esqueleto-dashboard.md, seções 9 (itens 4 e 5), 10 e 12.
- docs/decisions.md: carteiras isoladas; informação ausente nunca vira zero; ordem fixa nas telas; Recharts direto, sem o componente `chart` do shadcn; nenhum número de rentabilidade; um arquivo de queries por área.
- Consome de 001b: `valuePortfolio`, `displayGroup`, format.ts, `todayInSaoPaulo`, tipos. De 001c: `requireSession()`. De 001d: `getDb`, `getPortfolioDataset`, `getConnector` (nome da origem).
- Da 001e, reaproveitar antes de criar algo equivalente: `getSelectedPortfolio()` (src/lib/portfolio-selection.ts); `defaultReferenceDate()` (src/lib/portfolio.ts); `SearchParams`, `filterValues` e `groupPositions` (src/lib/domain/filters.ts); `axisTicks` (src/lib/domain/series.ts); `PageHeader`, `positionValue` e `label` (src/components/portfolio.tsx); o `Popover` de src/components/ui; as classes `panel`, `control`, `segments` e `warning` de globals.css. `src/components/position-filters.tsx` é o modelo da barra de filtros.
- Da 001f: `formatPlainDecimal`, `tipoLabels` e `fluxoLabels`.

## Guias a ler antes de começar
- docs/agents/dominio.md
- docs/agents/seguranca.md
- docs/agents/banco.md
- docs/agents/convencoes.md

## Arquivos permitidos
- src/app/(app)/not-found.tsx (criar)
- src/app/(app)/ativos/** (criar)
- src/app/(app)/movimentacoes/** (criar)
- src/lib/domain/csv.ts (criar)
- src/lib/domain/transaction-filters.ts (criar)
- src/lib/db/transaction-queries.ts (criar)
- src/components/position-row.tsx (alterar — só exportar `alertMessage`)
- tests/domain/csv.test.ts, tests/domain/transaction-filters.test.ts (criar)
- tests/db/transaction-queries.test.ts (criar)
- tests/app/export-route.test.ts, tests/app/transaction-pages.test.ts (criar)

Componentes desta task ficam na pasta da rota que os usa, não em src/components: 001h e 001i rodam ao mesmo tempo, e nenhuma mexe nos arquivos da outra.

## Contrato

### Rotas
| Rota | Arquivo | Conteúdo |
| --- | --- | --- |
| `/ativos/[id]` | ativos/[id]/page.tsx | Ativo da carteira selecionada; id de outra carteira, inexistente ou que não é UUID → o conteúdo de `not-found.tsx` |
| `/movimentacoes` | movimentacoes/page.tsx | Extrato unificado |
| `GET /movimentacoes/exportar` | movimentacoes/exportar/route.ts | CSV com os mesmos filtros da tela |

`src/app/(app)/not-found.tsx`: "Página não encontrada nesta carteira." com link para /carteira, mantendo o menu. É o que aparece ao trocar de carteira na página de um ativo.
- A página do ativo renderiza esse componente no lugar do ativo, sem lançar `notFound()`. Motivo: o Next só desfaz o `notFound()` quando o endereço muda; quem trocasse de carteira e voltasse continuaria vendo a mensagem até recarregar a página. O arquivo também atende o `notFound()` da 001i.
- O status HTTP é 200; confira pelo conteúdo.

### Filtros de movimentações — src/lib/domain/transaction-filters.ts
```ts
export interface TransactionFilters { de?: IsoDate; ate?: IsoDate; tipo?: TipoMovimentacao[]; agrupamento?: InstitutionId[]; assetId?: string }
export type TransactionSort = 'data_desc' | 'data_asc' | 'valor_desc' | 'valor_asc';
export interface TransactionQuery { filtros: TransactionFilters; ordem: TransactionSort }
export function parseTransactionQuery(searchParams: SearchParams): TransactionQuery;
export function transactionQueryToSearchParams(q: TransactionQuery): URLSearchParams;
```
- Parâmetros da URL: `de`, `ate`, `tipo`, `agrupamento`, `ativo` (→ `assetId`) e `ordem` (padrão `data_desc`). Valores múltiplos separados por vírgula, como em `parseFilters`.
- A tela e o CSV usam a mesma função. Valor inválido é ignorado: data inexistente (2026-02-31, ou o ano 0000, que o JavaScript aceita e o Postgres recusa), tipo, instituição ou ordem desconhecidos, `ativo` que não é UUID. Motivo: UUID ou data inválida derruba a consulta com erro do banco.
- `pagina` é lida na própria página (o lint de dinheiro proíbe `Number()` em src/lib/domain); valor que não é inteiro → 1.

### Queries — src/lib/db/transaction-queries.ts (cada uma começa com `await requireSession()`)
```ts
export interface TransactionListItem { id: string; data: IsoDate; tipo: TipoMovimentacao; ativo: string | null; assetId: string | null; conta: string; agrupamento: InstitutionId; quantidade: DecimalString | null; precoUnitario: DecimalString | null; valor: DecimalString | null; taxas: DecimalString | null; moeda: string; fluxo: Fluxo; origem: string /* nome do conector */; connectorId: ConnectorId }
export async function listTransactions(db: Db, p: PortfolioId, q: TransactionQuery, page: number, pageSize: number): Promise<{ linhas: TransactionListItem[]; total: number; pagina: number }>;
export async function listAllTransactions(db: Db, p: PortfolioId, q: TransactionQuery): Promise<TransactionListItem[]>; // sem paginação, para o CSV
export async function getAssetDetail(db: Db, p: PortfolioId, assetId: string): Promise<AssetRow | null>;
export async function listAssetOptions(db: Db, p: PortfolioId): Promise<{ id: string; nome: string }[]>; // opções do filtro de ativo
```
- Valores sempre como string. Filtro por agrupamento com a mesma regra de `displayGroup`: Tesouro em conta da Rico entra em `tesouro_direto`, não em `rico`; movimentação sem ativo segue a instituição da conta.
- Ordem sempre completa: desempate por `id`, para a paginação não repetir nem pular linhas; `valor` nulo vai para o fim nos dois sentidos.
- `listTransactions` limita a página ao intervalo válido (abaixo de 1 → 1; acima da última → última) e devolve em `pagina` a que usou.
- Movimentações com data futura entram na lista. Elas ficam fora do patrimônio até a data chegar, mas precisam aparecer para serem corrigidas.
- `getAssetDetail` devolve null para id que não é UUID, sem consultar o banco.
- `listAssetOptions` devolve todos os ativos da carteira, por nome em ordem pt-BR (`localeCompare`, como na 001e), com desempate por `id`. As linhas da página não servem de opções, porque só trazem os ativos daquelas 25, e `getPortfolioDataset` carregaria todos os preços.

### Ativo
- Cadastro: nome, ticker, mercado, ISIN, emissor, vencimento, moeda, natureza, classe, exposição, indexador, taxa contratada, % do indexador, spread e origem. Campo opcional só aparece quando preenchido.
- Posições na data de referência da carteira, uma linha por conta: conta, instituição (agrupamento), custodiante, quantidade, preço ou saldo com data e fonte, valor e alertas (`alertMessage`). Vêm de `getPortfolioDataset` + `valuePortfolio`; a página não calcula valor.
- Valor total por `groupPositions` das posições do ativo, na dimensão `classe`, que dá sempre um grupo só: por `agrupamento`, um ativo em duas instituições teria dois totais. O subtotal é null quando nada foi avaliado: nesse caso, "Sem avaliação", nunca "R$ 0,00". Total parcial é indicado. Sem posição na data: "Sem posição em dd/mm/aaaa."
- Ativo em outra moeda: não há valor em BRL. A linha diz "Sem conversão para BRL" no lugar do preço ou saldo e do valor. Como na Carteira, esse caso vem de `status` (`nao_avaliada_brl`) e não gera alerta. O gráfico mostra os preços ou saldos com o código da moeda, nunca com "R$".
- Gráfico, com conversão para number só dentro do componente:
  - mercado: preços do ativo até a data de referência, com a fonte ("Preço simulado");
  - renda fixa: saldos informados, uma série por conta e um ponto por data informada, sem criar pontos. Uma linha liga os pontos da mesma conta, mesmo quando outra conta tem datas no meio, e o eixo X é proporcional ao tempo, porque as datas são irregulares. Cores da alocação, nesta ordem: `#27a095`, `#b35345`, `#1a74b4`, `#a38b10`, `#9781d8`. Legenda com o nome da conta e a moeda;
  - sem dados: "Sem histórico de preços." ou "Nenhum saldo informado.", no lugar do gráfico.
- Movimentações do ativo: as 10 mais recentes, por `listTransactions`, e o link "Ver todas" para `/movimentacoes?ativo=<id>`.

### Movimentações
- Título em `<h1>`: o extrato não tem data de referência. O `PageHeader`, com data, é só para a página do ativo.
- 25 por página. Colunas: Data, Tipo, Ativo, Conta, Instituição, Quantidade, Preço unitário, Valor, Taxas e Origem. Sem ativo → "Saldo em conta". Campo nulo → "—", nunca zero.
- Na transferência sem ativo, `quantidade` é dinheiro (spec 001 §14.1): a tela mostra em moeda, com sinal ("-R$ 500,00"). No CSV fica o número, como nas outras linhas.
- Valor em moeda diferente de BRL aparece com o código da moeda ("USD 1.234,56"), nunca com "R$".
- Filtros por período, tipo, instituição e ativo (opções de `listAssetOptions`); ordenação por Data e por Valor; tudo em search params. Mudar filtro ou ordem volta para a página 1.
- Os campos de data aplicam o filtro ao sair do campo, com Enter ou num botão, nunca a cada mudança: ao digitar, o navegador já entrega uma data completa no primeiro dígito do ano (0002), e a tela recarregaria no meio da digitação. "Limpar filtros" também os esvazia.
- Carteira sem movimentações: "Esta carteira ainda não tem movimentações." Filtros sem resultado: "Nenhuma movimentação corresponde aos filtros.", com "Limpar filtros".
- "Exportar CSV" é um link `<a>` comum para `/movimentacoes/exportar?<mesmos filtros e ordenação>`. Não usar `<Link>`, que faz dois pedidos à rota, nem o atributo `download`: com a sessão expirada, ele baixa a página de login como se fosse o arquivo.

### src/lib/domain/csv.ts
```ts
export function toCsv(header: string[], rows: CsvCell[][]): string; // começa com BOM "\uFEFF", separador ";", linhas "\r\n"
export type CsvCell = { tipo: 'texto'; valor: string | null } | { tipo: 'numero'; valor: DecimalString | null } | { tipo: 'data'; valor: IsoDate | null };
```
- Texto: se começar com `=`, `+`, `-`, `@`, tab ou CR, prefixar `'`; envolver em aspas quando contiver `;`, `"`, CR ou LF; aspas internas duplicadas.
- Número: `formatPlainDecimal`, sem neutralização (ex.: "-12,5" permanece número); nulo → célula vazia.
- Data: dd/mm/aaaa.

### GET /movimentacoes/exportar
- `await requireSession()` antes de tudo; carteira via `getSelectedPortfolio()`; `parseTransactionQuery`; `listAllTransactions`.
- Resposta: `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="movimentacoes-<carteira>-<aaaa-mm-dd>.csv"` (data de hoje em São Paulo), `Cache-Control: private, no-store`.
- Colunas: Data; Tipo; Ativo; Conta; Instituição; Quantidade; Preço unitário; Valor; Taxas; Moeda; Fluxo; Origem. Tipo, fluxo e instituição com os mesmos rótulos da tela.

## Fora de escopo
- Conexões (001h) e Lançamentos (001i), inclusive links de edição no extrato.
- Preços reais, rentabilidade, reconciliação, duplicidade entre fontes.
- Alterar schema, migrations, auth, package.json, globals.css, src/lib/db/queries.ts ou o comportamento das telas da 001e.

## Critérios de aceite
- [ ] Sem sessão, `/ativos/x`, `/movimentacoes` e `GET /movimentacoes/exportar` são recusados sem tocar no banco.
- [ ] Ativo de outra carteira, inexistente ou com id inválido mostra "Página não encontrada nesta carteira.", com o menu. Ao voltar para a carteira certa, o ativo aparece sem recarregar a página.
- [ ] Ativo sem nenhuma posição avaliada mostra "Sem avaliação", sem "R$ 0,00". Dinheiro em outra moeda nunca aparece com "R$", nem no gráfico.
- [ ] No filtro de período, dá para digitar a data pelo teclado, e "Limpar filtros" esvazia os campos (verificação manual descrita no PR).
- [ ] Parâmetros inválidos em `/movimentacoes` e na exportação são ignorados, sem tela de erro.
- [ ] CSV: todos os registros dos filtros (não só a página), BOM, `;`, vírgula decimal, dd/mm/aaaa; abre corretamente no Excel pt-BR (verificação manual descrita no PR).
- [ ] Com a sessão expirada, exportar o CSV leva ao login, sem baixar nada.
- [ ] Sem erros no console nas telas desta task, nos temas claro e escuro (verificação manual descrita no PR).
- [ ] `pnpm lint; pnpm typecheck; pnpm test; pnpm build` passam.

## Testes obrigatórios
- tests/domain/csv.test.ts: BOM; `;` e aspas em texto; quebra de linha em texto; `=SOMA(A1)`, `+1`, `-1`, `@x` em texto neutralizados; número "-12.5" vira "-12,5" sem neutralização; nulo vira vazio; data dd/mm/aaaa.
- tests/domain/transaction-filters.test.ts: ida e volta entre filtros e URL; data inexistente (2026-02-31 e 0000-01-01), tipo, instituição, ordem e UUID inválidos ignorados.
- tests/db/transaction-queries.test.ts:
  - cada função exportada, sem sessão → recusada sem tocar no banco;
  - 60 movimentações na mesma data → as páginas, juntas, trazem cada uma exatamente uma vez;
  - página 0, negativa e acima da última → página válida, sem erro;
  - `valor` nulo no fim em `valor_asc` e `valor_desc`; movimentação com data futura incluída;
  - Tesouro em conta da Rico aparece em `tesouro_direto` e não em `rico`; nada da outra carteira aparece;
  - `getAssetDetail` com id de outra carteira e com id que não é UUID → null;
  - `listAssetOptions` só com ativos da carteira, na ordem definida.
- tests/app/export-route.test.ts: sem sessão → redirect para /login e sem corpo CSV; com sessão (mock) e PGlite com mais de 25 movimentações → CSV com todas as linhas filtradas; headers de cache e content-type.
- tests/app/transaction-pages.test.ts: as duas páginas renderizadas em HTML sobre PGlite, com sessão, cookies e `getDb` simulados (ex.: `prerender` de `react-dom/static`, que aceita componentes async). O demo não tem estes casos, e o banco de dev só pode ser lido:
  - aplicação sem saldo informado → "Sem avaliação", sem "R$ 0,00";
  - ativo em duas instituições → um total só, com a soma;
  - ativo de outra carteira → "Página não encontrada nesta carteira.";
  - renda fixa em USD → "Sem conversão para BRL", sem "R$";
  - no extrato, transferência de caixa → "-R$ 500,00"; provento em USD → "USD 1.234,56".

## Paralelismo
Pode rodar em paralelo com: 001h, 001i e 001j / Sequencial após: 001e e 001f.
Cada sessão trabalha na própria pasta (git worktree a partir de `origin/main`). No banco de dev, esta task só lê.
- A pasta nova não traz o `.env.local`, e sem ele o app não sobe: copie o da pasta principal, sem abrir nem exibir o conteúdo. Lint, tipos, testes e build não precisam dele.
- Com as sessões testando ao mesmo tempo, os testes de tests/lint podem passar do limite de 20 s. Antes de concluir que quebraram, rode só o arquivo de novo.
