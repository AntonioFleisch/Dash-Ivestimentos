# 001f — Telas: Ativo, Movimentações (CSV), Conexões (upload B3), Lançamentos manuais, excluir demo + revisão final

## Objetivo
Completar as seis telas da spec 001: Ativo, Movimentações com exportação CSV, Conexões com upload B3 (stub) e sincronização MB (stub), telas de lançamento manual da carteira pessoal (contas, aplicações, movimentações, transferências, saldos de renda fixa) e a ação "Excluir dados demo". Fechar com a verificação de todos os critérios da spec-mãe.

## Contexto e decisões relevantes
- Spec-mãe: docs/tasks/001-esqueleto-dashboard.md, seções 8, 9 (itens 4–6 e exclusão do demo), 10, 12 (onde ficam actions e route handlers) e 13 (todos os critérios).
- docs/decisions.md: upload lido em memória (limite 4 MB), só hash e metadados; saldo de RF manual como snapshot sem movimentação; carteiras isoladas; nenhum número de rentabilidade.
- Server Actions têm limite padrão de corpo de 1 MB (https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions); por isso o upload é Route Handler, não Server Action. Não alterar `bodySizeLimit`.
- Consome de 001b: domínio (`valuePortfolio`, `pickPrice`, format.ts, tipos). De 001c: `requireSession()`. De 001d: `manual.ts`, `manual-schemas.ts`, `runConnector`, `getConnectorOverview`, `listSyncRuns`, `deleteDemoPortfolio`, `B3_MAX_BYTES` (de src/lib/connectors/limits.ts — o único arquivo de conectores que Client Components podem importar), `CONNECTORS`, `getDb`, queries.
- Da 001e, reaproveitar antes de criar algo equivalente: `getSelectedPortfolio()` (src/lib/portfolio-selection.ts); `filterValues` (src/lib/domain/filters.ts); `PageHeader`, `EmptyPortfolio`, `positionValue` e `shareLabel` (src/components/portfolio.tsx); `label` (src/components/labels.ts); os textos de alerta de src/components/position-row.tsx; as classes `panel`, `control`, `segments` e `warning` de globals.css, que não muda nesta task.

## Guias a ler antes de começar
- docs/agents/dominio.md
- docs/agents/seguranca.md
- docs/agents/banco.md
- docs/agents/convencoes.md

## Arquivos permitidos
- src/app/(app)/ativos/[id]/page.tsx (criar)
- src/app/(app)/not-found.tsx (criar)
- src/app/(app)/movimentacoes/page.tsx (criar)
- src/app/(app)/movimentacoes/exportar/route.ts (criar)
- src/app/(app)/conexoes/page.tsx (criar)
- src/app/(app)/conexoes/actions.ts (criar — `syncConnector`, `deleteDemoData`)
- src/app/(app)/conexoes/b3/upload/route.ts (criar)
- src/app/(app)/lancamentos/** (criar — páginas, formulários e `actions.ts`)
- src/lib/domain/csv.ts (criar)
- src/lib/domain/transaction-filters.ts (criar)
- src/lib/domain/format.ts (alterar — só acrescentar `formatPlainDecimal`)
- src/lib/connectors/manual-schemas.ts (alterar — só a regra de `direcao`)
- src/lib/db/queries.ts (alterar — só acrescentar funções)
- src/components/** (criar/alterar componentes próprios desta task; não alterar o comportamento dos de 001e, com três exceções: acrescentar rótulos em labels.ts, exportar os textos de alerta de position-row.tsx e, em navigation.tsx, destacar Lançamentos também nas subrotas)
- src/components/ui/** (criar via `pnpm dlx shadcn@latest add <componente>`)
- tests/app/**, tests/domain/csv.test.ts, tests/domain/plain-decimal.test.ts, tests/domain/transaction-filters.test.ts (criar)
- tests/connectors/manual-schemas.test.ts (alterar — só acrescentar os casos de `direcao`)

## Contrato

### Rotas
| Rota | Arquivo | Conteúdo |
| --- | --- | --- |
| `/ativos/[id]` | ativos/[id]/page.tsx | Ativo da carteira selecionada; id de outra carteira, inexistente ou que não é UUID → `notFound()` |
| `/movimentacoes` | movimentacoes/page.tsx | Extrato unificado |
| `GET /movimentacoes/exportar` | movimentacoes/exportar/route.ts | CSV com os mesmos filtros da tela |
| `/conexoes` | conexoes/page.tsx | Conectores, ações, histórico, excluir demo |
| `POST /conexoes/b3/upload` | conexoes/b3/upload/route.ts | Upload B3 (stub) |
| `/lancamentos` e subrotas | lancamentos/** | Formulários manuais (só carteira pessoal) |

`src/app/(app)/not-found.tsx`: "Página não encontrada nesta carteira." com link para /carteira, mantendo o menu. É o que aparece ao trocar de carteira na página de um ativo. O status HTTP pode ser 200, porque o `loading.tsx` faz a resposta começar antes; conferir pelo conteúdo, não pelo status.

### Filtros de movimentações — src/lib/domain/transaction-filters.ts
```ts
export interface TransactionFilters { de?: IsoDate; ate?: IsoDate; tipo?: TipoMovimentacao[]; agrupamento?: InstitutionId[]; assetId?: string }
export type TransactionSort = 'data_desc' | 'data_asc' | 'valor_desc' | 'valor_asc';
export interface TransactionQuery { filtros: TransactionFilters; ordem: TransactionSort }
export function parseTransactionQuery(searchParams: Record<string, string | string[] | undefined>): TransactionQuery;
export function transactionQueryToSearchParams(q: TransactionQuery): URLSearchParams;
```
- Parâmetros da URL: `de`, `ate`, `tipo`, `agrupamento`, `ativo` (→ `assetId`) e `ordem` (padrão `data_desc`). Valores múltiplos separados por vírgula, como em `parseFilters`.
- A tela e o CSV usam a mesma função. Valor inválido é ignorado: data inexistente (2026-02-31), tipo, instituição ou ordem desconhecidos, `ativo` que não é UUID. Motivo: UUID ou data inválida derruba a consulta com erro do banco.
- `pagina` é lida na própria página (o lint de dinheiro proíbe `Number()` em src/lib/domain): inteiro a partir de 1; inválida → 1; acima da última → última.

### Queries novas (src/lib/db/queries.ts; cada uma começa com `await requireSession()`)
```ts
export async function listTransactions(db: Db, p: PortfolioId, f: TransactionFilters, sort: TransactionSort, page: number, pageSize: number): Promise<{ linhas: TransactionRow[]; total: number }>;
export async function listAllTransactions(db: Db, p: PortfolioId, f: TransactionFilters, sort: TransactionSort): Promise<TransactionRow[]>; // sem paginação, para CSV
export async function getAssetDetail(db: Db, p: PortfolioId, assetId: string): Promise<AssetDetail | null>;
export interface TransactionRow { id: string; data: IsoDate; tipo: TipoMovimentacao; ativo: string | null; assetId: string | null; conta: string; agrupamento: InstitutionId; quantidade: DecimalString | null; precoUnitario: DecimalString | null; valor: DecimalString | null; taxas: DecimalString | null; moeda: string; fluxo: Fluxo; origem: string /* nome do conector */; connectorId: ConnectorId }
```
Filtro por agrupamento usa `displayGroup` (mesma regra das outras telas). Valores sempre como string.
- Ordem sempre completa: desempate por `id`, para a paginação não repetir nem pular linhas; `valor` nulo vai para o fim nos dois sentidos.
- Movimentações com data futura entram na lista. Elas ficam fora do patrimônio até a data chegar, mas precisam aparecer para serem corrigidas.
- `getAssetDetail` devolve null para id que não é UUID, sem consultar o banco.

### Rótulos — src/components/labels.ts
Os mesmos na tela, nos formulários e no CSV. Tipo: Compra, Venda, Aporte, Resgate, Provento, Taxa, Transferência, Evento corporativo, Ajuste manual. Fluxo: Externo, Interno, Nenhum.

### Ativo
- Identificação (nome, ticker, ISIN, emissor, vencimento, moeda) e classificação (natureza, classe, exposição, indexador; campos opcionais de RF só quando preenchidos).
- Posições por conta/instituição (custodiante e agrupamento), valor total, status (sem avaliação, desatualizado), fonte e data.
- Gráfico: preço histórico (mercado, fonte simulado) ou saldo informado histórico (RF, pontos dos snapshots, sem interpolar). Recharts direto, sem o componente `chart` do shadcn.
- Movimentações do ativo (link para /movimentacoes filtrado).

### Movimentações
- Tabela paginada (25 por página), ordenação e filtros (período, tipo, instituição/agrupamento, ativo) em search params; coluna Origem (conector). Movimentações sem ativo mostram "Saldo em conta" na coluna Ativo.
- "Exportar CSV" é um link `<a>` comum para `/movimentacoes/exportar?<mesmos filtros e ordenação>`. Não usar `<Link>`, que faz dois pedidos à rota, nem o atributo `download`: com a sessão expirada, ele baixa a página de login como se fosse o arquivo.

### src/lib/domain/csv.ts
```ts
export function toCsv(header: string[], rows: CsvCell[][]): string; // começa com BOM "\uFEFF", separador ";", linhas "\r\n"
export type CsvCell = { tipo: 'texto'; valor: string | null } | { tipo: 'numero'; valor: DecimalString | null } | { tipo: 'data'; valor: IsoDate | null };
```
- Texto: se começar com `=`, `+`, `-`, `@`, tab ou CR, prefixar `'`; envolver em aspas quando contiver `;`, `"`, CR ou LF; aspas internas duplicadas.
- Número: `formatPlainDecimal`, sem neutralização (ex.: "-12,5" permanece número); nulo → célula vazia.
- Data: dd/mm/aaaa.

### src/lib/domain/format.ts
```ts
export function formatPlainDecimal(s: DecimalString): string; // "1234.500" → "1234,5"
```
- Vírgula decimal, precisão completa, sem separador de milhar e sem zeros à direita. Usada nos números do CSV e nos formulários de edição.

### GET /movimentacoes/exportar
- `await requireSession()` antes de tudo; carteira via `getSelectedPortfolio()`; filtros validados; `listAllTransactions`.
- Resposta: `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="movimentacoes-<carteira>-<aaaa-mm-dd>.csv"`, `Cache-Control: private, no-store`.
- Colunas: Data; Tipo; Ativo; Conta; Instituição; Quantidade; Preço unitário; Valor; Taxas; Moeda; Fluxo; Origem.

### Conexões
- Um bloco por conector do registry: nome, capacidade (texto claro: "Disponível", "Não implementado", "Não configurado"), instituições atendidas, descrição, último resultado, última tentativa, último sucesso ("Nunca" quando não houver), erro recente, registros processados, histórico (últimas 10 execuções via `listSyncRuns`). Datas em America/Sao_Paulo.
- B3: "Importação de arquivos B3" (nunca "conexão automática"), input `.xlsx`, validação de tamanho também no cliente usando `B3_MAX_BYTES` importado de `@/lib/connectors/limits` (mensagem "O arquivo excede o limite de 4 MB."); após envio, mostra o resultado real: "Recebido, mas a importação ainda não está implementada. Nenhum dado foi gravado."
- Mercado Bitcoin: botão "Sincronizar" registra `nao_implementado` e exibe isso; nunca simula sucesso.
- Manual: link "Lançar manualmente" → /lancamentos.
- Demo: "Excluir dados demo" com confirmação (diálogo que exige digitar `EXCLUIR`).
- Upload, sincronização e lançamentos só na carteira pessoal; na demo, as ações ficam desabilitadas com explicação.

### POST /conexoes/b3/upload
- `await requireSession()`; carteira via `getSelectedPortfolio()`; se não for `pessoal` → 400.
- Lê `request.formData()`; recusa sem arquivo; recusa `file.size > B3_MAX_BYTES` ANTES de ler os bytes (413, mensagem clara); lê `arrayBuffer()` em memória; chama `runConnector(ctx, 'b3_import', { file })`.
- Não grava em disco, não usa o nome do arquivo em caminhos, não loga nome nem conteúdo. Resposta JSON `{ resultado, mensagem }` sem eco do conteúdo; `Cache-Control: private, no-store`.
- No cliente: `response.redirected` significa sessão expirada → ir para /login; resposta que não é JSON → mensagem genérica.

### src/app/(app)/conexoes/actions.ts
```ts
export async function syncConnector(formData: FormData): Promise<{ resultado: SyncResultado; mensagem: string }>; // requireSession; só 'mercado_bitcoin' nesta fase; carteira pessoal
export async function deleteDemoData(formData: FormData): Promise<{ ok: boolean; mensagem: string }>; // requireSession; exige confirmacao === 'EXCLUIR' validada no servidor; chama deleteDemoPortfolio (que só toca 'demo')
```

### Lançamentos — src/app/(app)/lancamentos/**
- Páginas: `/lancamentos` (índice com contas, aplicações, movimentações manuais e saldos), `/lancamentos/contas`, `/lancamentos/aplicacoes`, `/lancamentos/movimentacoes`, `/lancamentos/transferencias`, `/lancamentos/saldos` (estrutura interna livre: novo/editar via subrotas ou diálogos).
- Se a carteira selecionada não for `pessoal`, as páginas mostram "Lançamentos manuais só na carteira pessoal" e as actions recusam.
- `src/app/(app)/lancamentos/actions.ts`: uma Server Action por operação de `manual.ts` (criar/editar/excluir conta, aplicação, movimentação, transferência, saldo). Cada uma: `await requireSession()` → confere carteira `pessoal` → valida com os schemas de `manual-schemas.ts` → chama `manual.ts` → `revalidatePath('/', 'layout')`, porque um lançamento afeta todas as telas. Erros devolvidos como mensagem em pt-BR, conforme a seção "Mensagens de erro".
- Contas e aplicações de outra origem (connector_id ≠ manual) aparecem sem botões de editar/excluir, com a indicação da origem; a action recusa mesmo assim.
- Transferências: com ativo (move quantidade) ou sem ativo (move saldo em conta entre contas, em BRL).
- Envio: `useActionState` com `onSubmit`, `preventDefault()` e `startTransition(() => action(new FormData(form)))`. Não usar `<form action={...}>` em formulário com campos digitados: o React 19 limpa os campos quando a action termina, mesmo com erro, e devolver os valores no estado recupera os textos, mas não os selects.
- Depois de um erro, tudo o que foi digitado continua na tela. O botão fica desabilitado durante o envio, para dois cliques não criarem dois lançamentos.
- Sessão expirada no envio: a tela de erro da 001e aparece e "Tentar novamente" leva ao login. Não criar tratamento próprio.
- Formulários: campos decimais como texto (aceitam vírgula), sem `type="number"`; quantidade digitada em módulo (o sinal vem do tipo, exceto em evento corporativo e ajuste manual); datas `type="date"`; selects de conta/ativo listam só registros da carteira pessoal.
- Evento corporativo e ajuste manual podem somar ou tirar quantidade. O formulário mostra o campo obrigatório "Entrada ou saída" (`direcao`), sem opção pré-selecionada. Em `transactionInput`, `direcao` perde o padrão "entrada": ausente ou vazia, é recusada nesses dois tipos com "Escolha entrada ou saída." e ignorada nos demais.
- Edição: os valores iniciais vêm de uma função pura em lancamentos/** (testável sem renderizar a tela). Campos decimais usam `formatPlainDecimal`; a quantidade aparece em módulo e `direcao` vem do sinal gravado. Não usar `toDecimalString` nem `formatQuantity`: os dois podem gerar "1.234", que é recusado como ambíguo, e `formatQuantity` ainda arredonda em 8 casas. Salvar sem mudar nada mantém todos os valores.
- Fluxo de RDB (spec 001 §8 Manual): cadastrar aplicação → registrar aporte inicial → "Atualizar saldo" (data + saldo) cria snapshot; a tela mostra o histórico de saldos e deixa corrigir/excluir; não oferece "gerar rendimento".
- Exclusão sempre com confirmação.

### Mensagens de erro — todas as actions e o upload
- A tela só mostra mensagens escritas por nós: as dos schemas de `manual-schemas.ts`, as de `ManualError` (classe dos erros de regra, exportada por `manual.ts`), as de `runConnector` e as fixas definidas nesta task.
- Qualquer outro erro vira "Não foi possível concluir a operação. Tente novamente." (no upload, com status 500). Motivo: a mensagem do erro de banco (`DrizzleQueryError`) contém o SQL e os valores digitados.
- No log, só uma mensagem fixa; nunca o objeto do erro, a mensagem ou a causa dele.
- O `try/catch` envolve só a operação (`manual.ts`, `runConnector` ou `deleteDemoPortfolio`). `requireSession()` e as funções que a chamam ficam fora: sem sessão, o redirect do Next é um erro lançado, e um `catch` o transformaria em mensagem de erro.

### Revisão final
No PR, uma seção "Critérios da spec 001" com cada item da seção 13 da spec-mãe marcado e com a evidência (teste ou verificação manual). Itens que dependem do usuário (deploy na Vercel, README validado no Windows) ficam marcados como "a validar pelo usuário".

## Fora de escopo
- Parse real da B3, chamada real ao Mercado Bitcoin, preços reais, rentabilidade, reconciliação, duplicidade entre fontes.
- Recriar o demo pela interface (só `pnpm db:seed`).
- Alterar schema, migrations, auth, package.json, o comportamento das telas de 001e ou os conectores de 001d (exceto a regra de `direcao` em manual-schemas.ts).

## Critérios de aceite
- [ ] Sem sessão: `/ativos/x`, `/movimentacoes`, `/conexoes`, `/lancamentos`, `GET /movimentacoes/exportar`, `POST /conexoes/b3/upload` e todas as Server Actions desta task são recusados sem tocar no banco.
- [ ] CSV: todos os registros dos filtros (não só a página), BOM, `;`, vírgula decimal, dd/mm/aaaa; abre corretamente no Excel pt-BR (verificação manual descrita no PR).
- [ ] Upload B3: `.xlsx` ≤ 4 MB gera sync_run `nao_implementado` e nenhuma movimentação/snapshot; > 4 MB e outras extensões recusados com mensagem clara.
- [ ] Mercado Bitcoin "Sincronizar" registra `nao_implementado`; nenhum conector aparece como sucesso sem ter tido sucesso.
- [ ] Lançamentos na pessoal: criar/editar/excluir conta, aplicação, movimentação, transferência e saldo; atualizar saldo de RDB não cria movimentação; ações recusadas na demo.
- [ ] Abrir um lançamento para edição e salvar sem mudar nada mantém todos os valores, inclusive quantidade 1,234 e ajuste de saída.
- [ ] Evento corporativo e ajuste manual sem entrada ou saída são recusados com mensagem.
- [ ] "Excluir dados demo" exige `EXCLUIR` validado no servidor e preserva a carteira pessoal.
- [ ] Ativo de outra carteira, inexistente ou com id inválido mostra "Página não encontrada nesta carteira.", com o menu.
- [ ] Parâmetros inválidos em `/movimentacoes` e na exportação são ignorados, sem tela de erro.
- [ ] Depois de um erro de validação, os formulários mantêm tudo o que foi digitado, inclusive os selects; dois cliques em salvar criam um lançamento só.
- [ ] Com a sessão expirada, exportar o CSV e enviar arquivo levam ao login, sem baixar nada.
- [ ] Falha do banco numa action ou no upload mostra só a mensagem genérica; SQL e valores digitados não aparecem na tela nem no log.
- [ ] Seção "Critérios da spec 001" preenchida no PR.
- [ ] `pnpm lint; pnpm typecheck; pnpm test; pnpm build` passam.

## Testes obrigatórios
- tests/domain/csv.test.ts: BOM; `;` e aspas em texto; quebra de linha em texto; `=SOMA(A1)`, `+1`, `-1`, `@x` em texto neutralizados; número "-12.5" vira "-12,5" sem neutralização; nulo vira vazio; data dd/mm/aaaa.
- tests/domain/plain-decimal.test.ts: "1.234" → "1,234"; "1234" → "1234"; "-12.500" → "-12,5"; 18 casas preservadas; `parseDecimalInput(formatPlainDecimal(x))` devolve o mesmo valor em todos os casos.
- tests/domain/transaction-filters.test.ts: ida e volta entre filtros e URL; data inexistente, tipo, instituição, ordem e UUID inválidos ignorados.
- tests/connectors/manual-schemas.test.ts: evento corporativo e ajuste manual sem `direcao` (ausente e vazia) → recusados com a mensagem; com "entrada" e com "saida" → aceitos; compra sem `direcao` → aceita.
- tests/app/export-route.test.ts: sem sessão → redirect para /login e sem corpo CSV; com sessão (mock) e PGlite com mais de 25 movimentações → CSV com todas as linhas filtradas; headers de cache e content-type.
- tests/app/upload-route.test.ts: sem sessão → recusado; carteira demo → 400; arquivo > limite → 413 sem chamar `arrayBuffer`; `.xlsx` válido → sync_run `nao_implementado`, zero transações/snapshots novos, nenhuma escrita em disco.
- tests/app/conexoes-actions.test.ts: sem sessão → recusa; `deleteDemoData` sem `EXCLUIR` → recusa sem excluir; com `EXCLUIR` → demo vazio e pessoal intacto; `syncConnector('mercado_bitcoin')` → `nao_implementado`.
- tests/app/lancamentos-actions.test.ts: sem sessão → recusa sem tocar no banco (para cada action); carteira demo → recusa; entrada inválida → mensagem de erro; fluxo completo de RDB (aplicação, aporte, dois saldos, correção, exclusão) sem movimentações extras; editar/excluir conta ou ativo de outra origem → recusado; transferência de caixa cria par sem ativo e não altera o patrimônio; ajuste de saída com quantidade 1,234: reenviar os valores iniciais da edição não altera o registro.
- tests/app/asset-detail.test.ts: `getAssetDetail` com id de outra carteira e com id que não é UUID → null.
- tests/app/list-transactions.test.ts: 60 movimentações na mesma data → as páginas, juntas, trazem cada uma exatamente uma vez; `valor` nulo no fim em `valor_asc` e `valor_desc`; movimentação com data futura incluída.
- Em upload-route, conexoes-actions e lancamentos-actions: falha do banco simulada, com SQL e um valor reconhecível na mensagem → mensagem genérica, sem esse texto na resposta nem no log (`console.error` espionado). Em lancamentos-actions: `ManualError` → a mensagem dele; sem sessão, o redirect não vira mensagem de erro.

## Paralelismo
Sequencial após: 001e
