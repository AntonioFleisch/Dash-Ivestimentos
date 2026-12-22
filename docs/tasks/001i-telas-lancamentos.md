# 001i — Telas: Lançamentos manuais

## Objetivo
Criar as telas para cadastrar, corrigir e excluir contas, aplicações, movimentações, transferências e saldos de renda fixa na carteira pessoal.

## Contexto e decisões relevantes
- Spec-mãe: docs/tasks/001-esqueleto-dashboard.md, seções 8 (Manual), 9, 10, 12 e 14 (decisões 1, 2 e 13).
- docs/decisions.md: saldo de renda fixa manual é snapshot, sem movimentação; o manual só edita registros de origem manual; número ambíguo é recusado; formulário com campo digitado envia por `onSubmit` + `startTransition`; um arquivo de queries por área.
- Consome de 001b: `MOVEMENT_RULES`, `isFixedIncomeClass`, `suggestNatureza`, `suggestExposicao`, tipos. De 001c: `requireSession()`. De 001d: `getDb`, manual.ts, manual-schemas.ts, `getConnector` (nome da origem).
- Da 001e, reaproveitar: `getSelectedPortfolio()`; `filterValues` (sem `caixa` e sem `nao_aplicavel`, que não são cadastráveis); `label`; `Button`; as classes `panel`, `control` e `warning` de globals.css.
- Da 001f: `formatPlainDecimal`, `tipoLabels`, `ActionResult`, `runOperation` e a regra de `direcao` em `transactionInput`.

## Guias a ler antes de começar
- docs/agents/dominio.md
- docs/agents/seguranca.md
- docs/agents/banco.md
- docs/agents/convencoes.md

## Arquivos permitidos
- src/app/(app)/lancamentos/** (criar — páginas, formulários, `actions.ts` e `initial-values.ts`)
- src/lib/db/entry-queries.ts (criar)
- src/components/navigation.tsx (alterar — só destacar Lançamentos também nas subrotas)
- src/components/ui/alert-dialog.tsx (criar com `pnpm dlx shadcn@4.24.1 add alert-dialog`; não sobrescrever button.tsx)
- tests/db/entry-queries.test.ts (criar)
- tests/app/lancamentos-actions.test.ts (criar)

Componentes desta task ficam em src/app/(app)/lancamentos, não em src/components: 001g e 001h rodam ao mesmo tempo, e nenhuma mexe nos arquivos da outra.

## Contrato

### Rotas
- `/lancamentos` (índice com contas, aplicações, movimentações e saldos), `/lancamentos/contas`, `/lancamentos/aplicacoes`, `/lancamentos/movimentacoes`, `/lancamentos/transferencias` e `/lancamentos/saldos`. Estrutura interna livre: criar e editar em subrotas ou na própria página.
- Título em `<h1>`. O `PageHeader` da 001e exige data de referência, que não se aplica aqui.
- Carteira selecionada diferente de `pessoal`: as páginas mostram "Lançamentos manuais só na carteira pessoal." e as actions recusam.
- Sem nenhuma conta, os outros formulários dão lugar a "Cadastre uma conta antes.", com link.
- Edição de registro inexistente → `notFound()`. O texto da página vem da 001g; até o merge dela, o padrão do Next é aceitável.

### Queries — src/lib/db/entry-queries.ts
```ts
export interface ManualEntries { contas: AccountRow[]; aplicacoes: AssetRow[]; movimentacoes: TransactionRow[]; saldos: PositionSnapshotRow[] }
export async function listManualEntries(db: Db): Promise<ManualEntries>; // começa com await requireSession(); sempre a carteira pessoal
```
- Contas e aplicações de todas as origens; movimentações e saldos só de origem manual.
- Sem corte por data: lançamento com data futura precisa aparecer para ser corrigido. `getPortfolioDataset` não serve aqui, porque corta na data de referência.
- Ordem fixa: contas e aplicações por nome; movimentações e saldos do mais recente para o mais antigo; desempate por `id`.

### Server Actions — lancamentos/actions.ts
- Uma por operação de manual.ts: criar, editar e excluir conta, aplicação, movimentação, transferência e saldo. Assinatura: `(formData: FormData) => Promise<ActionResult>`. Nas de editar e excluir, o `id` vem no FormData; se não for UUID, "Registro não encontrado.", sem consultar o banco.
- Sequência: `await requireSession()` → carteira `pessoal` por `getSelectedPortfolio()` → schema de manual-schemas.ts → `runOperation(() => manual.ts)` → `revalidatePath('/', 'layout')`, porque um lançamento afeta todas as telas.
- Só manual.ts fica dentro de `runOperation`. Sem sessão, o redirect do Next é um erro lançado, e dentro dele viraria mensagem de erro.
- Erro de validação: "<rótulo do campo>: <mensagem do schema>", um por linha; sem campo, só a mensagem. Motivo: a aplicação tem três campos decimais com a mesma mensagem, e sem o rótulo não dá para saber qual corrigir.
- Contas e aplicações de outra origem (connector_id ≠ manual) aparecem sem botões de editar e excluir, com a origem indicada; a action recusa mesmo assim.

### Formulários
- Envio: `useActionState` com `onSubmit`, `preventDefault()` e `startTransition(() => action(new FormData(form)))`. Não usar `<form action={...}>`: o React 19 limpa os campos quando a action termina, mesmo com erro, e devolver os valores no estado recupera os textos, mas não os selects.
- Depois de um erro, tudo o que foi digitado continua na tela. O botão fica desabilitado durante o envio, para dois cliques não criarem dois lançamentos.
- Depois de criar com sucesso, o formulário é limpo, para um novo clique não repetir o lançamento. Depois de editar, ficam os valores salvos.
- Sessão expirada no envio: a tela de erro da 001e aparece e "Tentar novamente" leva ao login. Não criar tratamento próprio.
- Campos decimais como texto (aceitam vírgula), sem `type="number"`; datas `type="date"`; quantidade em módulo, porque o sinal vem do tipo ou de `direcao`.
- Movimentação: campos conforme `MOVEMENT_RULES`. Campo que não se aplica ao tipo escolhido não aparece e não é enviado. Aporte e resgate listam só aplicações de renda fixa, mais "Saldo em conta" (sem ativo).
- Evento corporativo e ajuste manual mostram o campo obrigatório "Entrada ou saída" (`direcao`), sem opção pré-selecionada.
- Transferência: com ativo, pede a quantidade; sem ativo, move saldo em conta e pede o valor, em BRL. As duas pernas aparecem como uma linha só (de → para).
- Aplicação: ao escolher a classe, natureza e exposição são preenchidas por `suggestNatureza` e `suggestExposicao` e continuam editáveis.
- Componentes de cliente não importam src/lib/db nem src/lib/connectors, nem para tipos (tests/lint/client-imports.test.ts recusa). Os tipos dos formulários ficam em `initial-values.ts`.

### Edição — lancamentos/initial-values.ts
- Uma função pura por formulário: recebe o registro gravado e devolve os valores iniciais, com os nomes de campo do schema.
- Campos decimais usam `formatPlainDecimal`; a quantidade aparece em módulo e `direcao` vem do sinal gravado. Não usar `toDecimalString` nem `formatQuantity`: os dois podem gerar "1.234", que é recusado como ambíguo.
- Salvar sem mudar nada mantém todos os valores.

### Saldos de renda fixa (RDB, spec 001 §8 Manual)
- Cadastrar aplicação → registrar aporte inicial → "Atualizar saldo" (data + saldo), que cria um snapshot. A tela mostra o histórico de saldos e deixa corrigir e excluir. Não oferece "gerar rendimento".

### Exclusão
- Sempre com confirmação, no `AlertDialog`, dizendo o que será excluído. Transferência: avisa que as duas pernas saem juntas.
- Se a action recusar (ex.: conta com lançamentos), a janela continua aberta com a mensagem.

## Fora de escopo
- Editar dados de outras fontes, importar arquivos, preços, rentabilidade.
- Ativo e Movimentações (001g) e Conexões (001h), inclusive links de edição no extrato.
- Alterar schema, migrations, auth, package.json, globals.css, src/lib/connectors, src/lib/db/queries.ts ou o comportamento das telas da 001e.

## Critérios de aceite
- [ ] Sem sessão, `/lancamentos` e todas as Server Actions são recusados sem tocar no banco.
- [ ] Na pessoal: criar, editar e excluir conta, aplicação, movimentação, transferência e saldo; atualizar saldo de RDB não cria movimentação. Na demo, tudo é recusado.
- [ ] Abrir um lançamento para edição e salvar sem mudar nada mantém todos os valores, inclusive quantidade 1,234 e ajuste de saída.
- [ ] Evento corporativo e ajuste manual sem entrada ou saída são recusados com mensagem.
- [ ] Depois de um erro de validação, os formulários mantêm tudo o que foi digitado, inclusive os selects, e a mensagem diz o campo.
- [ ] Dois cliques em salvar criam um lançamento só.
- [ ] Lançamento com data futura aparece na lista e pode ser corrigido.
- [ ] Falha do banco mostra só a mensagem genérica; SQL e valores digitados não aparecem na tela nem no log.
- [ ] `pnpm lint; pnpm typecheck; pnpm test; pnpm build` passam, sem mudança em package.json nem em button.tsx.

## Testes obrigatórios
- tests/db/entry-queries.test.ts: sem sessão → recusada sem tocar no banco; só a carteira pessoal; movimentação e saldo de outra origem fora; data futura incluída; mesma ordem depois de salvar um registro sem mudar nada.
- tests/app/lancamentos-actions.test.ts:
  - cada action, sem sessão → recusa sem tocar no banco, e o redirect não vira mensagem de erro; carteira demo → recusa;
  - entrada inválida → mensagem com o rótulo do campo; `id` que não é UUID → "Registro não encontrado.";
  - fluxo completo de RDB (aplicação, aporte, dois saldos, correção, exclusão) sem movimentações extras;
  - editar e excluir conta ou aplicação de outra origem → recusado;
  - transferência de caixa cria par sem ativo e não altera o patrimônio;
  - para cada um dos cinco formulários, reenviar os valores de `initial-values.ts` não altera o registro; incluir ajuste de saída com quantidade 1,234;
  - `ManualError` → a mensagem dele; falha do banco simulada, com SQL e um valor reconhecível na mensagem → `GENERIC_ERROR`, sem esse texto na resposta nem no log (`console.error` espionado).

## Paralelismo
Pode rodar em paralelo com: 001g e 001h / Sequencial após: 001e e 001f.
Cada sessão trabalha na própria pasta (git worktree a partir de `origin/main`). No banco de dev, grave só na carteira pessoal e apague no fim o que criou.
