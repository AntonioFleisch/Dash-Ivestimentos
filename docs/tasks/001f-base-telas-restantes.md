# 001f — Base das telas restantes (sem telas)

## Objetivo
Criar as quatro peças que as telas de Ativo e Movimentações (001g), Conexões (001h) e Lançamentos (001i) dividem, para as três rodarem em paralelo sem disputar arquivos.

## Contexto e decisões relevantes
- docs/decisions.md: número ambíguo é recusado; quantidade com sinal, amarrado ao tipo; tasks paralelas não dividem arquivos.
- Usa só o que já está na `main` (001b e 001d). Não depende da 001e e não importa nada dela: pode ser feita e mergeada antes.
- Consome de 001b: `dec`, `MOVEMENT_RULES`, tipos. De 001d: `ManualError`, `parseDecimalInput`, `transactionInput`.

## Guias a ler antes de começar
- docs/agents/dominio.md
- docs/agents/seguranca.md
- docs/agents/convencoes.md

## Arquivos permitidos
- src/lib/domain/format.ts (alterar — só acrescentar `formatPlainDecimal`)
- src/lib/connectors/manual-schemas.ts (alterar — só a regra de `direcao`)
- src/lib/action-result.ts (criar)
- src/components/movement-labels.ts (criar)
- tests/domain/plain-decimal.test.ts (criar)
- tests/connectors/manual-schemas.test.ts (alterar — só acrescentar os casos de `direcao`)
- tests/app/action-result.test.ts (criar)

## Contrato

### Decimal sem milhar — src/lib/domain/format.ts
```ts
export function formatPlainDecimal(s: DecimalString): string; // "1234.500" → "1234,5"
```
- Vírgula decimal, precisão completa, sem separador de milhar e sem zeros à direita.
- É o formato dos números do CSV (001g) e dos valores iniciais dos formulários de edição (001i). `toDecimalString` e `formatQuantity` não servem: os dois podem gerar "1.234", que `parseDecimalInput` recusa como ambíguo, e `formatQuantity` ainda arredonda em 8 casas.

### Rótulos de movimentação — src/components/movement-labels.ts
```ts
export const tipoLabels: Record<TipoMovimentacao, string>;
export const fluxoLabels: Record<Fluxo, string>;
```
- Tipo: Compra, Venda, Aporte, Resgate, Provento, Taxa, Transferência, Evento corporativo, Ajuste manual. Fluxo: Externo, Interno, Nenhum.
- Os mesmos na tela, nos formulários e no CSV. Arquivo próprio, porque `src/components/labels.ts` é da 001e.

### Resultado das operações — src/lib/action-result.ts (com `import "server-only"`)
```ts
export interface ActionResult { ok: boolean; mensagem: string }
export const GENERIC_ERROR = "Não foi possível concluir a operação. Tente novamente.";
export async function runOperation<T>(operation: () => Promise<T>): Promise<{ ok: true; valor: T } | { ok: false; mensagem: string }>;
```
- `ManualError` (classe dos erros de regra, exportada por manual.ts) → a mensagem dela, que é escrita por nós. Qualquer outro erro → `GENERIC_ERROR`. Motivo: a mensagem do erro de banco (`DrizzleQueryError`) contém o SQL e os valores digitados.
- No log, só uma mensagem fixa; nunca o objeto do erro, a mensagem ou a causa dele.
- `operation` recebe só a escrita no banco ou a execução do conector. `requireSession()` e as funções que a chamam ficam fora: sem sessão, o redirect do Next é um erro lançado, e o `catch` o transformaria em mensagem de erro. Deixar essa regra num comentário curto na função.
- Componentes de cliente importam só o tipo (`import type { ActionResult }`).

### Direção do ajuste — `transactionInput` em src/lib/connectors/manual-schemas.ts
- `direcao` perde o padrão "entrada". Em evento corporativo e ajuste manual, ausente ou vazia é recusada no campo `direcao`, com "Escolha entrada ou saída." Nos demais tipos, ausente ou vazia é aceita.
- Motivo: com o padrão, um ajuste de saída sem a escolha seria gravado como entrada, sem aviso.
- manual.ts não muda.

## Fora de escopo
- Páginas, Server Actions, Route Handlers, queries e componentes visuais (001g, 001h e 001i).
- Alterar schema, migrations, package.json ou qualquer arquivo que o PR da 001e toque.

## Critérios de aceite
- [ ] `parseDecimalInput(formatPlainDecimal(x))` devolve o mesmo valor, inclusive para 1,234 e para 18 casas.
- [ ] Erro do banco não aparece na mensagem devolvida nem no log.
- [ ] Evento corporativo e ajuste manual sem entrada ou saída são recusados com mensagem; compra sem `direcao` continua aceita.
- [ ] Nenhum teste que já existia precisou mudar.
- [ ] `pnpm lint; pnpm typecheck; pnpm test; pnpm build` passam.

## Testes obrigatórios
- tests/domain/plain-decimal.test.ts: "1.234" → "1,234"; "1234" → "1234"; "-12.500" → "-12,5"; 18 casas preservadas; ida e volta com `parseDecimalInput` em todos os casos.
- tests/connectors/manual-schemas.test.ts: evento corporativo e ajuste manual sem `direcao` (ausente e vazia) → recusados com a mensagem; com "entrada" e com "saida" → aceitos; compra sem `direcao` → aceita.
- tests/app/action-result.test.ts: sucesso → o valor; `ManualError` → a mensagem dele; erro real do PGlite, provocado com um valor reconhecível → `GENERIC_ERROR`, sem esse valor nem o SQL na resposta e no log (`console.error` espionado).

## Paralelismo
Pode rodar em paralelo com: 001e / Sequencial após: 001d.
001g, 001h e 001i esperam esta e a 001e na `main`.
Se a 001e ainda estiver em andamento na pasta do projeto, usar outra pasta (git worktree a partir de `origin/main`).
