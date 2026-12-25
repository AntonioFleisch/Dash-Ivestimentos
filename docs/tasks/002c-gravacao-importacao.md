# 002c — Gravação das importações

## Objetivo
Gravar no banco o lote que um conector devolve, de uma vez só e sem duplicar nada ao repetir, e contar o resultado para a pessoa.

## Contexto e decisões relevantes
- Spec-mãe: docs/tasks/002-fontes-reais.md. Decisões de 2026-12-25 em docs/decisions.md.
- Contrato do lote: `ImportBatch` e `ConnectorResult`, em src/lib/connectors/base.ts (002a).
- Hoje `runConnector` só registra a execução e descarta o resultado. Se o processo cai no meio, a execução fica para sempre em `em_processamento`.
- Nenhum conector devolve dados ainda: a B3 é a 002d e o Mercado Bitcoin, a 002e. Aqui o conector é simulado nos testes com `vi.spyOn(getConnector("b3_import"), "importFile")`.
- O contrato foi testado num protótipo, sem mudar nenhum teste existente.

## Guias a ler antes de começar
- docs/agents/dominio.md
- docs/agents/banco.md
- docs/agents/seguranca.md
- docs/agents/convencoes.md

## Arquivos permitidos
- src/lib/connectors/persist-batch.ts (criar)
- src/lib/connectors/sync-runs.ts (alterar)
- src/app/(app)/conexoes/actions.ts (alterar — só `syncConnector`)
- src/app/(app)/conexoes/forms.tsx (alterar — só `UploadForm`)
- src/app/(app)/conexoes/b3/upload/route.ts (alterar)
- tests/connectors/persist-batch.test.ts (criar)
- tests/app/import-replies.test.ts (criar)

## Contrato

### 1. persist-batch.ts
```ts
export interface BatchResult {
  novas: number;        // movimentações criadas
  existentes: number;   // movimentações que já estavam no banco
  posicoes: number;
  precos: number;
  repetidos: string[];  // tickers do lote que também têm lançamentos de outra fonte
}
export async function persistBatch(
  tx: Db, origin: { portfolioId: PortfolioId; connectorId: ConnectorId; syncRunId: string }, lote: ImportBatch,
): Promise<BatchResult>
export function describeImport(r: Omit<BatchResult, "repetidos">, avisos: number): string
```

**Validação, antes de gravar.** Um lote com defeito é erro do conector e é recusado inteiro, com `throw`:
- chave repetida: conta; ativo; conta + `sourceRef`; conta + ativo + data da posição; ativo + data + fonte do preço;
- conta ou ativo citado que o lote não traz;
- `validateClassification` e `validateTransaction` com algum erro.

**Gravação**, dentro da transação recebida, em blocos de 500 linhas:
1. Bloquear a linha da carteira em `portfolios` com `.for("no key update")`, para uma importação por vez. `for("update")` bloquearia também os lançamentos manuais, por causa das chaves estrangeiras.
2. Contas: inserir com `sourceId` = `chave`; se já existe, não mexer.
3. Ativos: inserir; se já existe com a mesma classe, preencher só o que está vazio (`ticker`, `mercado`, `isin`, `emissor`, `vencimento`, `indexador`, `taxaContratada`, `percentualIndexador`, `spread`), sem trocar nome nem dado existente. Com classe diferente, não mexer.
4. Movimentações: `hash` de `transactionHash({ connectorId, accountId, sourceRef })`, `fluxo` de `MOVEMENT_RULES`, com `syncRunId`; se o hash já existe, não mexer. `novas` conta as que o banco devolveu.
5. Posições: inserir ou atualizar `quantidade` e `saldoInformado` da mesma conta, ativo, data e conector.
6. Preços: `savePrices`.
7. `repetidos`: tickers do lote, sem diferenciar maiúsculas nem espaços nas pontas, de ativos de outro conector na mesma carteira que tenham movimentação ou posição. Ativo só cadastrado não conta.

### 2. runConnector
- Devolve também `gravacao: BatchResult | null`.
- **Antes de começar:** execuções da mesma carteira em `em_processamento` iniciadas há mais de 15 minutos viram `erro`, com "Execução interrompida." e `finalizadoEm`.
- **Resultado `sucesso`:** gravar o lote e finalizar a execução na mesma `db.transaction`. Se algo falhar, nada fica gravado, e a execução vira `erro` com "Não foi possível gravar os dados. Nada foi alterado."
- **Log da falha:** só `console.error("Falha ao gravar a importação.", <código do Postgres, ou "">)`. A mensagem do driver traz o SQL com os valores.
- **O que a execução guarda:** `avisos`; em `erro`, `erros[0]` do conector ou o texto genérico de hoje; em `registrosProcessados`, a soma de movimentações, posições e preços do lote no sucesso, e zero nos demais casos.
- Com `repetidos`, acrescentar aos avisos, no fim: "Também há lançamentos de outra fonte para TEST3, TEST4. Se forem os mesmos investimentos, exclua os manuais: eles contam em dobro."

### 3. Mensagem
`describeImport` cita só o que houve, com singular e plural:
- "Importação concluída: 2 movimentações novas, 1 movimentação já existia, 1 posição, 3 preços. Há 2 avisos."
- "Importação concluída, sem nada para gravar."

Os avisos ficam guardados na execução. A lista aparece em Conexões, pela 002f.

### 4. Respostas
- Rota de upload, com `gravacao`: 200 e `{ resultado: "sucesso", mensagem }`, com a mensagem de `describeImport`. As outras respostas não mudam.
- `syncConnector`, com `gravacao`: `revalidatePath("/", "layout")` e `{ ok: true, mensagem }`. Sai o texto "Sincronização concluída.".
- `UploadForm`: guarda um `ActionResult` em vez de texto, e o sucesso aparece como `role="status"`, sem o ícone de alerta. Continua usando o `Feedback` do próprio arquivo.

## Fora de escopo
- Ler arquivo da B3 ou chamar o Mercado Bitcoin.
- src/app/(app)/conexoes/page.tsx, que a 002f altera ao mesmo tempo.
- base.ts, registry.ts e os conectores.
- Desfazer uma importação e tela de divergências.

## Critérios de aceite
- [ ] Importar o mesmo lote duas vezes não muda a contagem de nenhuma tabela, fora a de execuções.
- [ ] Falha no meio não deixa nenhuma linha do lote, e a execução fica como erro.
- [ ] O log de uma falha não contém valores, SQL nem a mensagem do banco.
- [ ] Duas movimentações idênticas com `sourceRef` diferentes são gravadas.
- [ ] Execução antiga em processamento é encerrada; a de menos de 15 minutos e a de outra carteira não.
- [ ] Nenhum teste existente foi alterado.
- [ ] `pnpm lint; pnpm typecheck; pnpm test` e o build passam.

## Testes obrigatórios
Em persist-batch.test.ts, com PGlite:
- Gravar e repetir; períodos que se cruzam; posição e preço da mesma data atualizados; dados vazios do ativo completados; ativo com classe diferente intacto; mais de 1.000 movimentações.
- Uma recusa para cada item da validação, com as tabelas vazias depois.
- Falha no banco: criar um trigger que lança erro na inserção de preços, conferir que nada ficou, que o log só tem o código e que o texto do erro não aparece em lugar nenhum; remover o trigger e gravar com sucesso.
- Execuções interrompidas, com os três casos do critério.
- `repetidos` com ticker em minúsculas e espaços, e ativo só cadastrado.
- `describeImport`: nada, singular, plural, com e sem avisos.

Em import-replies.test.ts, com o conector simulado:
- Upload com sucesso, com erro do conector e com falha de gravação.
- `syncConnector` com sucesso revalida todas as páginas; com erro, mostra a mensagem do conector.
- As duas entradas, sem sessão, não executam o conector.

## Paralelismo
Pode rodar em paralelo com: 002b, 002d, 002e e 002f / Sequencial após: 001k, 001l, 001m e 002a.
Cada sessão trabalha na própria pasta (git worktree a partir de `origin/main`). Não precisa de `.env.local` nem de banco. Não rode migrations nem seed.
