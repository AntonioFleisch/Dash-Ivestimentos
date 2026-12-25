# 002b — Avaliação e telas com dados reais

## Objetivo
Fazer a carteira avaliar e explicar dados de fontes reais: preço de mais de uma fonte, Tesouro pelo preço oficial, contas da B3 sem saldo em conta e lançamento inválido que não derruba o resto.

## Contexto e decisões relevantes
- Spec-mãe: docs/tasks/002-fontes-reais.md. Decisões de 2026-12-25 em docs/decisions.md.
- Os preços reais só chegam com a 002f, e os extratos com a 002d. Aqui tudo é conferido com dados fictícios nos testes.
- O contrato foi testado num protótipo: a carteira Demo ficou idêntica, em valores e alertas, nas seis datas conferidas.

## Guias a ler antes de começar
- docs/agents/dominio.md
- docs/agents/convencoes.md

## Arquivos permitidos
- src/lib/domain/prices.ts, movements.ts, positions.ts, valuation.ts e format.ts (alterar)
- src/lib/connectors/manual.ts (alterar)
- src/components/labels.ts, portfolio.tsx e position-row.tsx (alterar)
- src/app/(app)/page.tsx (alterar — só a chamada de `Sources`)
- src/app/(app)/carteira/page.tsx (alterar — só a chamada de `Sources`)
- src/app/(app)/movimentacoes/transaction-table.tsx (alterar)
- src/app/(app)/ativos/[id]/page.tsx, history.tsx e history-chart.tsx (alterar)
- tests/domain/real-data.test.ts (criar)
- tests/connectors/manual.test.ts (alterar — só acrescentar testes)
- tests/app/real-data-screens.test.ts (criar)
- tests/app/asset-transactions-screens.test.ts e tests/app/overview-institutions.test.ts (alterar — só para achar um elemento que mudou de lugar; a verificação continua a mesma)

## Contrato

### 1. Escolha do preço (prices.ts)
- `pickPrice`: vale a data mais recente até a data de referência. No mesmo dia, desempata por `PRICE_SOURCE_PRIORITY`: `b3`, `brapi`, `tesouro`, `mercado_bitcoin`, `simulado`. Fonte fora da lista é ignorada.
- `valuePortfolio` agrupa os preços por ativo uma vez por chamada (`Map.groupBy`), em vez de percorrer todos a cada posição. No protótipo, o período "Tudo" com 37.500 preços caiu de cerca de 1 s para 0,15 s.

### 2. Contas sem saldo em conta (movements.ts)
```ts
/** Falso para contas importadas da B3, cujos extratos não trazem depósitos nem saques. */
export function tracksCash(account: { connectorId: string }): boolean
```
- `valuePortfolio` não cria posição de saldo em conta para essas contas.
- manual.ts recusa movimentação sem aplicação numa conta dessas, e transferência sem aplicação em que uma das duas contas seja dessas: "As contas importadas da B3 não acompanham saldo em conta."

### 3. Lançamento inválido
- `cashEffect` devolve `null`, em vez de lançar erro, em: transferência de saldo sem quantidade; aporte ou resgate ligado a aplicação que não é renda fixa; movimentação sem o valor obrigatório.
- `cashBalance` continua devolvendo string e deixa as inválidas fora da soma.
- `valuePortfolio`: o saldo daquela conta e moeda aparece sem valor, com o alerta `{ tipo: "movimentacao_invalida" }`, mesmo que o resto some zero, e sem o alerta de saldo negativo. As outras contas não mudam.

### 4. Movimentação depois do último saldo
Alerta novo `{ tipo: "movimentacao_apos_saldo"; data: IsoDate }`, em renda fixa avaliada pelo saldo informado, quando a conta tem movimentação da aplicação depois da data do saldo e até a data de referência. Provento e taxa não contam. `data` é a da movimentação mais recente.

### 5. Tesouro Direto
```ts
// positions.ts
export function heldQuantity(
  transactions: Transaction[], snapshots: Snapshot[], accountId: string, assetId: string, refDate: IsoDate,
): DecimalString | null
```
Quantidade do último saldo que a informa, mais as movimentações posteriores a ele. Sem saldo com quantidade, soma todas as movimentações. Provento e taxa ficam de fora. `null` quando não há nada para somar ou quando alguma dessas movimentações não informa quantidade.

Avaliação da classe `tesouro`, na primeira linha que se aplicar:

| Situação na data de referência | Resultado |
| --- | --- |
| Quantidade zero e nenhum saldo informado depois da última movimentação | `zerada`, sai da lista |
| Quantidade positiva e preço com data igual ou posterior à do último saldo informado | quantidade × preço, com `precoUnitario`, `fonte` e `dataValor` do preço |
| Demais casos (sem preço, preço mais antigo que o saldo, quantidade desconhecida) | saldo informado, como hoje, com a quantidade calculada quando existir |
| Demais casos, com quantidade negativa | idem, mais o alerta `quantidade_negativa` |

- Preço em outra moeda: `nao_avaliada_brl`, como nas classes de mercado.
- Avaliado por preço, fica desatualizado depois de 7 dias (`MARKET_STALE_DAYS`); por saldo, continuam os 45 dias.
- As outras classes de renda fixa não mudam, a não ser pelo alerta do item 4.

### 6. Formatação (format.ts)
```ts
export function formatMoney(s: DecimalString, moeda: string): string  // "R$ 5,00", "-USD 1.500,26"
export function formatPrice(s: DecimalString, moeda: string): string  // preço unitário
```
`formatPrice` usa quatro algarismos significativos em valores abaixo de 1 e nunca menos de duas casas:

| Valor | Texto | Valor | Texto |
| --- | --- | --- | --- |
| 0.00005 | R$ 0,00005 | 0.5 | R$ 0,50 |
| 0.000123456 | R$ 0,0001235 | 0.99999 | R$ 1,00 |
| 0.8533333 | R$ 0,8533 | 0 | R$ 0,00 |
| 0.85 | R$ 0,85 | 15234.5 | R$ 15.234,50 |

Usar `formatPrice` no preço unitário e no preço médio da Carteira, no preço unitário de Movimentações, na página do ativo e no eixo e na dica do gráfico de preços. Valores e taxas usam `formatMoney`.

### 7. Telas
- labels.ts: `priceSourceLabel(fonte)` devolve "simulado", "Posição da B3", "brapi", "Tesouro Transparente" ou "Mercado Bitcoin".
- `Sources` recebe `{ valuation: PortfolioValuation }`, e não mais a carteira. Texto: "Preços: " e as fontes usadas nas posições, sem repetir e em ordem fixa, ou "Preços de mercado: nenhum ainda"; depois " · Outras aplicações: saldos informados · Saldo em conta: calculado pelas movimentações".
- `alertMessage`: "Movimentação depois do último saldo · 15/12/2026" e "Movimentação inválida nesta conta".
- Linha da Carteira: a coluna de referência mostra o preço unitário quando a posição foi avaliada por preço, inclusive no Tesouro, e o saldo informado nos demais casos de renda fixa.
- Página do ativo, tabela de posições:
  - título da coluna: "Preço unitário"; em Tesouro, "Preço ou saldo informado"; nas outras classes de renda fixa, "Saldo informado";
  - origem abaixo do valor: `priceSourceLabel` quando foi avaliada por preço ("Preço simulado" na Demo), ou o nome do conector quando foi por saldo;
  - quantidade ausente: "Indisponível" nas classes de mercado e "—" em renda fixa.
- Página do ativo, histórico:
  - painel "Histórico de preços" nas aplicações que não são de renda fixa, e também no Tesouro quando há preço. Um ponto por dia, escolhido por `pickPrice`, só com preços na moeda da aplicação. A série se chama "Preço simulado" se todos forem simulados, e "Preço unitário" nos demais casos;
  - painel "Saldos informados" em renda fixa. No Tesouro com preços e sem nenhum saldo, ele não aparece;
  - `HistoryChart` ganha `unit?: boolean`, que troca `formatMoney` por `formatPrice`.

## Fora de escopo
- Buscar preços (002f), gravar importações (002c) e tudo em src/app/(app)/conexoes.
- src/lib/domain/dates.ts, que a 002f altera ao mesmo tempo.
- Preço médio do Tesouro, saldo em conta em outra moeda e câmbio.
- Qualquer número de rentabilidade.

## Critérios de aceite
- [ ] Demo: patrimônio, posições e alertas iguais aos de antes em todas as datas.
- [ ] Um lançamento inválido afeta só o saldo da própria conta, e a carteira continua abrindo.
- [ ] Conta da B3 com compras não mostra saldo em conta negativo nem deixa o patrimônio parcial.
- [ ] Tesouro com quantidade e preço mostra quantidade × preço, a fonte e a data; sem quantidade ou sem preço, mostra o saldo informado.
- [ ] Preço de fração de centavo aparece com os algarismos na Carteira, em Movimentações, na página do ativo e no gráfico.
- [ ] Sem rolagem lateral em 375 px e sem erros no console, nos temas claro e escuro.
- [ ] Nenhum teste existente alterado, fora os da lista e só no que ela permite.
- [ ] `pnpm lint; pnpm typecheck; pnpm test` e o build passam.

## Testes obrigatórios
Em real-data.test.ts, com as fixtures de tests/domain/fixtures.ts:
- `pickPrice`: data mais recente vence qualquer fonte; empate pela ordem das fontes, com a lista em qualquer ordem; preço futuro ignorado.
- Tesouro: cada linha da tabela do item 5; preço e saldo na mesma data (vale o preço); provento sem quantidade não impede o cálculo; saldo com quantidade seguido de compra; venda total, na véspera e no dia; saldo posterior à venda total; preço em dólar; preço com mais de 7 dias.
- Alerta do item 4: compra, venda, aporte e resgate acusam; provento e taxa não; movimentação na mesma data do saldo não.
- Conta da B3: compra e venda sem posição de saldo, e patrimônio completo.
- Lançamento inválido em uma de duas contas.
- `formatPrice` com todos os valores da tabela, e `formatMoney` em dólar negativo.

Em manual.test.ts: as recusas do item 2, na criação e na edição, sem mudar nada no banco.

Em real-data-screens.test.ts, com `prerender` e PGlite, no padrão de tests/app/transaction-pages.test.ts:
- Carteira e página do ativo com Tesouro avaliado por preço e com Tesouro avaliado por saldo.
- `Sources` com duas fontes e sem nenhum preço.
- Quantidade "Indisponível" em ação e "—" em RDB.

## Paralelismo
Pode rodar em paralelo com: 002c, 002d, 002e e 002f / Sequencial após: 001k, 001l, 001m e 002a.
Cada sessão trabalha na própria pasta (git worktree a partir de `origin/main`). Copie o `.env.local` da pasta principal, sem abrir nem exibir o conteúdo. Não rode migrations nem seed.

Na conferência das telas, outra sessão pode estar usando a mesma carteira pessoal da branch dev: lance, pela própria tela, só dados fictícios com nome começando por "002b" e, no fim, apague só os seus. Posição avaliada por preço real não dá para montar assim: fica coberta pelos testes, e o Claude Code a confere no navegador na revisão.
