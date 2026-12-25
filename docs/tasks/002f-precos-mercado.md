# 002f — Preços de mercado

## Objetivo
Um botão em Conexões que busca o preço das ações, FIIs, ETFs e BDRs na brapi e o preço oficial do Tesouro Direto, e grava os dois na carteira pessoal.

## Contexto e decisões relevantes
- Spec-mãe: docs/tasks/002-fontes-reais.md, seção 3, com os links das fontes. Decisões de 2026-12-25 em docs/decisions.md.
- `savePrices` e `PriceSource` vêm da 002a. Quem usa os preços na avaliação é a 002b: até ela ser mesclada, os preços gravados não mudam a Carteira.
- A interface `MarketDataProvider`, de src/lib/market/types.ts, continua só para os preços simulados. A brapi só dá a cotação do dia, e o arquivo do Tesouro é lido uma vez para todos os títulos. `PriceQuote` é reaproveitado.
- O contrato foi testado num protótipo contra as duas fontes reais.

## Guias a ler antes de começar
- docs/agents/dominio.md
- docs/agents/seguranca.md
- docs/agents/convencoes.md

## Arquivos permitidos
- src/lib/market/brapi.ts, tesouro.ts e update-prices.ts (criar)
- src/lib/db/price-queries.ts (criar)
- src/lib/domain/dates.ts (alterar — só acrescentar `addDays`)
- src/app/(app)/conexoes/page.tsx (alterar)
- src/app/(app)/conexoes/price-actions.ts, price-form.tsx e price-panel.tsx (criar)
- .env.example e README.md (alterar — só o item 6)
- tests/market/market-prices.test.ts (criar)
- tests/app/price-actions.test.ts (criar)
- tests/app/connections-screens.test.ts (alterar — só para achar um bloco que mudou de lugar; a verificação continua a mesma)

## Contrato

### 1. Cotação da brapi (brapi.ts, com "server-only")
```ts
export type QuoteResult =
  | { ok: true; quote: PriceQuote }
  | { ok: false; motivo: "nao_encontrado" | "chave_recusada" | "limite" | "indisponivel" }
  | { ok: false; motivo: "ticker_trocado"; atual: string };
export async function fetchQuote(ticker: string, token: string): Promise<QuoteResult>
```
Pedido: `GET https://brapi.dev/api/v2/stocks/quote?symbols=<ticker>`, com `Authorization: Bearer <chave>`, `cache: "no-store"`, `redirect: "error"` e limite de 10 s. Resposta real, resumida:
```json
{"results":[{"requestedSymbol":"PETR4","symbol":"PETR4","changed":false,
  "data":{"currency":"BRL","regularMarketPrice":41.04,"regularMarketTime":"2026-12-23T21:00:00.000Z"}}]}
```
- Validar com zod: exatamente um resultado; moeda com três letras maiúsculas; preço maior que zero.
- **Preço:** o texto exato do número, sem passar por `number`. No Node 22, o reviver do `JSON.parse` recebe `{ source }` no terceiro parâmetro. O TypeScript ainda não o declara, então é preciso um cast.
- **Data:** o dia de `regularMarketTime` em São Paulo.
- **Ticker trocado** (`changed: true`): devolver `ticker_trocado` com o `symbol`, sem o preço. A proporção entre o ticker antigo e o novo pode ser outra.
- **Falhas:** 401 e 403 → `chave_recusada`; 404 → `nao_encontrado`; 429 → `limite`; todo o resto, incluindo rede, tempo e formato inesperado → `indisponivel`. Nunca lança erro nem escreve no log.

### 2. Arquivo do Tesouro (tesouro.ts, com "server-only")
```ts
export interface TreasuryPrice { chave: string; data: IsoDate; valor: DecimalString }
export function treasuryKey(nome: string, vencimento: IsoDate): string
export async function readTreasuryPrices(
  chaves: ReadonlySet<string>, desde: IsoDate,
): Promise<{ precos: TreasuryPrice[]; completo: boolean }>
```
Endereço: `https://www.tesourotransparente.gov.br/ckan/dataset/df56aa42-484a-4a59-8184-7676580c81e3/resource/796d2059-14e9-44e3-80c9-2d9e30b405c1/download/precotaxatesourodireto.csv`
```text
Tipo Titulo;Data Vencimento;Data Base;Taxa Compra Manha;Taxa Venda Manha;PU Compra Manha;PU Venda Manha;PU Base Manha
Tesouro IPCA+;15/05/2035;23/12/2026;…;…;…;…;2629,19
```
- **`treasuryKey`:** nome sem acentos, em minúsculas, sem espaços sobrando e sem o ano no fim, mais o vencimento: "Tesouro IPCA+ 2035" com 2035-05-15 vira `tesouro ipca+|2035-05-15`. Só o nome não basta: IPCA+ e IPCA+ com Juros Semestrais têm o mesmo vencimento. O ano do nome não serve de vencimento em Educa+ e Renda+.
- **Leitura:** o arquivo tem 15 MB, do mais recente para o mais antigo. Ler em fluxo, aceitar linha cortada entre dois blocos e parar na primeira data anterior a `desde`, encerrando o download. Não usar `Range`: o servidor ignora o fim do intervalo.
- **Valor:** a última coluna, `PU Base Manha`, trocando a vírgula por ponto. Preço zero é ignorado (há registros antigos assim).
- **Formato inesperado lança erro**, para nunca gravar preço errado: cabeçalho diferente, arquivo vazio, número de colunas diferente de oito, data ou preço em outro formato, data que aumenta de uma linha para a outra.
- **Tempo:** limite de 40 s. Se acabar com algum preço lido, devolver o que leu com `completo: false`. O servidor às vezes demora até 35 s para começar a responder.

### 3. Atualização (update-prices.ts, com "server-only")
```ts
export interface PriceUpdate { gravados: number; avisos: string[] }
export async function updateMarketPrices(db: Db, now: Date): Promise<PriceUpdate>
```
Sempre a carteira pessoal. As duas fontes rodam ao mesmo tempo, e o problema de uma não impede a outra. No fim, `savePrices` numa transação.

**brapi** (`fonte: "brapi"`):
- Classes `acao`, `fii`, `etf` e `bdr`, com quantidade maior que zero hoje. Ticker sem espaços nas pontas, em maiúsculas e no formato `/^[A-Z0-9]{5,7}$/`.
- Uma consulta por ticker, mesmo que o ativo esteja em mais de uma conta ou cadastro, e uma de cada vez, que é o limite do plano. Primeiro quem está há mais tempo sem preço da brapi; empate pelo ticker.
- Parar depois de 40 s, de três `indisponivel` seguidos, de `chave_recusada` ou de `limite`.

**Tesouro** (`fonte: "tesouro"`, moeda BRL):
- Aplicações da classe `tesouro` com movimentação ou saldo, mesmo já vendidas, para o gráfico do passado.
- Primeira busca: desde 10 dias antes do primeiro lançamento, porque não há preço em fim de semana nem feriado. O maior intervalo sem dados desde 2019 foi de 5 dias.
- Buscas seguintes: se já há preço gravado na data do primeiro lançamento ou antes dela, só desde o último preço. Se um lançamento mais antigo aparecer depois, volta a valer a regra da primeira busca.
- Aplicação sem falta de preço no começo e com o último preço de ontem ou de hoje já está em dia. Se todas estiverem, o arquivo não é baixado.

**Avisos**, nestes textos:

| Situação | Aviso |
| --- | --- |
| Sem ticker válido | "{nome}: informe o ticker para buscar o preço." |
| Sem `BRAPI_TOKEN` e com algo a consultar | "Ações, FIIs, ETFs e BDRs não foram atualizados: falta a chave da brapi." |
| Chave recusada | "A brapi recusou a chave. Confira BRAPI_TOKEN." |
| Limite | "O limite de consultas da brapi foi atingido. Tente mais tarde." |
| Ticker sem cotação | "A brapi não tem cotação para {ticker}." |
| Ticker trocado | "{ticker} agora é {atual}. O preço não foi gravado, porque a proporção pode ter mudado." |
| Uma falha | "A brapi não respondeu para {ticker}." |
| Parou antes do fim, por tempo ou falhas | "{n} ativos ficaram sem consulta à brapi. Tente de novo." (singular: "1 ativo ficou") |
| Título sem vencimento | "{nome}: informe o vencimento para buscar o preço." |
| Título que o arquivo não tem | "O Tesouro não tem preço para {nome} com vencimento em {data}. Use o nome oficial, como "Tesouro IPCA+ 2035"." |
| Leitura incompleta | "O histórico do Tesouro ficou incompleto, com preços só desde {data}." |
| Falha no arquivo | "Não foi possível ler os preços do Tesouro Direto. Tente de novo em alguns minutos." |

### 4. Consultas e datas
```ts
// price-queries.ts, com requireSession
export async function listPriceSources(
  db: Db, portfolioId: PortfolioId,
): Promise<{ fonte: string; ultima: IsoDate; ativos: number }[]>
// dates.ts
export function addDays(d: IsoDate, n: number): IsoDate
```

### 5. Tela Conexões
- **page.tsx:** `export const maxDuration = 60;`, que vale também para as Server Actions da página. `<PricePanel portfolio={portfolio} />` é o primeiro bloco, logo abaixo do título.
- **page.tsx, `Status`:** com avisos em `ultimaTentativa.avisos`, mostrar no fim "Avisos da última execução" e a lista.
- **Painel "Preços de mercado":**
  - selo de alerta "Falta a chave da brapi" quando `BRAPI_TOKEN` está vazia. Só a presença da chave é lida; o valor nunca vai para o HTML;
  - "Os preços só mudam quando você atualiza. Cada ação, FII, ETF ou BDR usa uma das 1.000 consultas mensais do plano gratuito da brapi.";
  - "Tesouro Direto: preencha o vencimento na aplicação e a quantidade nas compras. Cripto ainda não tem fonte.";
  - botão "Atualizar preços" ("Atualizando…"), desabilitado na Demo, com "Disponível na carteira pessoal.", e até `useReady()`;
  - para cada fonte, o último preço e o número de ativos: "brapi" ("Ações, FIIs, ETFs e BDRs, com atraso de pelo menos 15 minutos") e "Tesouro Transparente (dados abertos, ODbL)" ("Tesouro Direto, preço da manhã"). Texto: "Último preço em 23/12/2026 · 2 ativos" ou "Nenhum preço ainda".
- **`updatePrices()`** (price-actions.ts): `requireSession`; na Demo, recusa com "Disponível na carteira pessoal."; usa `runOperation`; no fim, `revalidatePath("/", "layout")`. Devolve `ActionResult & { avisos?: string[] }`: "3 preços gravados.", "1 preço gravado." ou "Nenhum preço novo.". `ok` é falso quando nada foi gravado e há avisos.
- **Formulário:** `onSubmit` + `startTransition`. O resultado aparece com `role="status"` ou `role="alert"`, seguido da lista de avisos.

### 6. Variável e README
- .env.example: `BRAPI_TOKEN=`, com um comentário de uma linha como o das outras: chave opcional e gratuita, para o preço de ações, FIIs, ETFs e BDRs.
- README, seção 4: incluir `BRAPI_TOKEN` entre as que podem ficar vazias. Seção 7: dizer que ela é opcional, criada em brapi.dev, e que a brapi fica sabendo quais tickers são consultados, mas não as quantidades.

## Fora de escopo
- Histórico da brapi: o fechamento pode vir ajustado por proventos, e o valor do passado sairia errado.
- Preço de cripto, câmbio, agendamento automático e cotações do site da B3, que proíbe coleta automatizada.
- Avaliação e telas de carteira (002b), upload e sincronização (002c).
- Dependências novas.

## Critérios de aceite
- [ ] Na branch dev, com uma compra fictícia de Tesouro com vencimento e quantidade, "Atualizar preços" grava os preços do arquivo oficial. Clicar de novo não duplica nada.
- [ ] Sem `BRAPI_TOKEN`, o painel mostra o selo, e o Tesouro é atualizado mesmo assim.
- [ ] A chave não aparece no HTML, no log, nos avisos nem no endereço do pedido.
- [ ] Nenhum preço é gravado a partir de resposta em formato inesperado ou de ticker trocado.
- [ ] Os avisos de uma importação continuam na tela depois de recarregar.
- [ ] Sem rolagem lateral em 375 px e sem erros no console, nos temas claro e escuro.
- [ ] Nenhum teste existente alterado, fora o da lista e só no que ela permite.
- [ ] `pnpm lint; pnpm typecheck; pnpm test` e o build passam.

## Testes obrigatórios
Sempre com `fetch` simulado. Em market-prices.test.ts:
- `fetchQuote`: sucesso com preço de muitas casas, conferindo o texto exato, o endereço e o cabeçalho; horário UTC que muda o dia em São Paulo; cada falha do item 1; preço zero, nulo e HTML no lugar do JSON.
- `treasuryKey`: com e sem ano, com acento, espaços extras e "com Juros Semestrais".
- `readTreasuryPrices`: blocos de poucos bytes; parada na data, com o download cancelado; preço zero ignorado; cada formato inesperado; tempo esgotado com e sem preços lidos.
- `updateMarketPrices`, com PGlite: dois cadastros do mesmo ticker numa consulta; ativo vendido, cripto e Demo não consultados; falha de cada fonte sem afetar a outra; três falhas seguidas e, na vez seguinte, quem ficou sem preço primeiro; continuação do último preço do Tesouro e volta ao começo com um lançamento mais antigo; cada aviso da tabela.

Em price-actions.test.ts:
- `updatePrices` sem sessão e na Demo não chama nenhuma fonte.
- Painel com e sem a chave: o valor dela não está no HTML.
- Página com avisos na última execução e sem avisos.

## Paralelismo
Pode rodar em paralelo com: 002b, 002c, 002d e 002e / Sequencial após: 001k, 001l, 001m e 002a.
Cada sessão trabalha na própria pasta (git worktree a partir de `origin/main`). Copie o `.env.local` da pasta principal, sem abrir nem exibir o conteúdo. Não rode migrations nem seed. Outra sessão pode estar usando a mesma carteira pessoal da branch dev: lance só dados fictícios com nome começando por "002f" e, no fim, apague só os seus.
