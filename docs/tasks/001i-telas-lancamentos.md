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
- Dinheiro nas listas: moeda diferente de BRL aparece com o código ("USD 1.234,56"), nunca com "R$"; no saldo, a moeda é a da aplicação. Na transferência sem ativo, o dinheiro está em `quantidade` (spec 001 §14.1) e aparece em reais.

### Queries — src/lib/db/entry-queries.ts
```ts
export interface ManualEntries { contas: AccountRow[]; aplicacoes: AssetRow[]; movimentacoes: TransactionRow[]; saldos: PositionSnapshotRow[] }
export async function listManualEntries(db: Db): Promise<ManualEntries>; // começa com await requireSession(); sempre a carteira pessoal
```
- Contas e aplicações de todas as origens; movimentações e saldos só de origem manual.
- Sem corte por data: lançamento com data futura precisa aparecer para ser corrigido. `getPortfolioDataset` não serve aqui, porque corta na data de referência.
- Ordem fixa: contas por descrição e aplicações por nome, em ordem pt-BR (`localeCompare`, como na 001e); movimentações e saldos do mais recente para o mais antigo; desempate por `id`.

### Server Actions — lancamentos/actions.ts
- Uma por operação de manual.ts: criar, editar e excluir conta, aplicação, movimentação, transferência e saldo. Assinatura: `(formData: FormData) => Promise<ActionResult>`. Nas de editar e excluir, o `id` vem no FormData; se não for UUID, "Registro não encontrado.", sem consultar o banco.
- Sequência: `await requireSession()` → carteira `pessoal` por `getSelectedPortfolio()` → schema de manual-schemas.ts → `runOperation(() => manual.ts)` → `revalidatePath('/', 'layout')`, porque um lançamento afeta todas as telas.
- Só manual.ts fica dentro de `runOperation`. Sem sessão, o redirect do Next é um erro lançado, e dentro dele viraria mensagem de erro.
- Erro de validação: "<rótulo do campo>: <mensagem do schema>", um por linha; sem campo, só a mensagem. Motivo: a aplicação tem três campos decimais com a mesma mensagem, e sem o rótulo não dá para saber qual corrigir.
- Duas recusas antes do schema, que aceitaria os dois casos sem avisar:
  - aplicação em branco onde ela é opcional (aporte, resgate, provento, taxa e transferência) → "Aplicação: Escolha a aplicação ou Saldo em conta." A opção "Saldo em conta" envia `assetId=saldo_em_conta`, que a action troca por vazio. Motivo: em branco, o schema grava em conta, e um aporte de RDB contaria em dobro no patrimônio depois do primeiro saldo;
  - movimentação sem o campo `moeda` → "Moeda: Informe a moeda." Motivo: quando o campo falta, o schema preenche BRL, e uma compra em dólar entraria em reais.
- Contas e aplicações de outra origem (connector_id ≠ manual) aparecem sem botões de editar e excluir, com a origem indicada; a action recusa mesmo assim.

### Formulários
- Envio: `useActionState` com `onSubmit`, `preventDefault()` e `startTransition(() => action(new FormData(form)))`. Não usar `<form action={...}>`: o React 19 limpa os campos quando a action termina, mesmo com erro, e devolver os valores no estado recupera os textos, mas não os selects.
- Depois de um erro, tudo o que foi digitado continua na tela. O botão fica desabilitado durante o envio, para dois cliques não criarem dois lançamentos.
- Depois de criar com sucesso, o formulário é limpo, para um novo clique não repetir o lançamento. Depois de editar, ficam os valores salvos.
- Sessão expirada no envio: a tela de erro da 001e aparece e "Tentar novamente" leva ao login. Não criar tratamento próprio.
- Campos decimais como texto (aceitam vírgula), sem `type="number"`; quantidade em módulo, porque o sinal vem do tipo ou de `direcao`.
- Datas `type="date"` com `min="1990-01-01"`: quem digita "26" no ano envia 0026, e o schema aceita.
- Conta e aplicação começam em "Escolha…", e a tela exige as duas. Onde a aplicação é opcional, "Saldo em conta" (sem ativo) é uma opção própria, nunca a pré-selecionada. Se trocar o tipo tira da lista a aplicação escolhida, o campo volta a "Escolha…".
- Movimentação: tipo, conta, data e moeda sempre; aplicação e quantidade conforme `MOVEMENT_RULES`; valor em todos os tipos, menos evento corporativo e ajuste manual; preço unitário e taxas só em compra e venda. Campo que não se aplica ao tipo escolhido não aparece e não é enviado: o schema aceita valor, preço e taxas em qualquer tipo, mas o caixa só desconta taxas em compra e venda. Aporte e resgate listam só aplicações de renda fixa, mais "Saldo em conta".
- Rótulo do valor: "Valor (sem as taxas)" em compra e venda, porque o cálculo desconta as taxas à parte; "Valor líquido" em provento.
- Moeda da movimentação: com aplicação, é a dela, visível, sem edição e enviada em campo oculto (um campo `disabled` não vai no `FormData`); com "Saldo em conta", é um campo que começa em BRL. Na edição, vale a gravada até a pessoa trocar a aplicação.
- Evento corporativo e ajuste manual mostram o campo obrigatório "Entrada ou saída" (`direcao`), sem opção pré-selecionada.
- Transferência: com ativo, pede a quantidade; sem ativo, move saldo em conta e pede o valor, em BRL. As duas pernas aparecem como uma linha só (de → para).
- Aplicação: ao escolher a classe, natureza e exposição são preenchidas por `suggestNatureza` e `suggestExposicao` e continuam editáveis. Indexador só aparece quando a natureza é renda fixa e começa em "Desconhecido": em branco, a Alocação o mostraria como "Não aplicável".
- Componentes de cliente não importam src/lib/db nem src/lib/connectors, nem para tipos (tests/lint/client-imports.test.ts recusa). Os tipos dos formulários ficam em `initial-values.ts`.

### Edição — lancamentos/initial-values.ts
- Uma função pura por formulário: recebe o registro gravado e devolve os valores iniciais, com os nomes de campo do schema.
- Campos decimais usam `formatPlainDecimal`; a quantidade aparece em módulo, `direcao` vem do sinal gravado, e registro sem ativo abre com `saldo_em_conta`. Não usar `toDecimalString` nem `formatQuantity`: os dois podem gerar "1.234", que é recusado como ambíguo.
- Salvar sem mudar nada mantém todos os valores.

### Saldos de renda fixa (RDB, spec 001 §8 Manual)
- Cadastrar aplicação → registrar aporte inicial → "Atualizar saldo" (data + saldo), que cria um snapshot. A tela mostra o histórico de saldos e deixa corrigir e excluir. Não oferece "gerar rendimento".
- Com uma aplicação de renda fixa escolhida, as duas telas avisam. Movimentação: "Este lançamento não muda o saldo. Depois de salvar, atualize em Saldos." Transferência: "Esta transferência não muda os saldos. Depois de salvar, atualize as duas contas em Saldos." Com "Saldo em conta" ou ativo de mercado, nenhum aviso. Motivo: em renda fixa, o patrimônio vem só do último saldo informado.

### Exclusão
- O botão fica nas listas, não na página de edição: `revalidatePath` refaz a página aberta, e a do registro excluído viraria "não encontrada" no lugar do sucesso. Se a edição abrir na própria página da lista, o registro em edição não mostra o botão.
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
- [ ] Aporte, resgate, provento, taxa e transferência sem escolher a aplicação nem "Saldo em conta" são recusados com mensagem.
- [ ] Movimentação de aplicação em USD é gravada em USD, e abrir e salvar sem mudar nada mantém a moeda.
- [ ] Falha do banco ao salvar ou excluir mostra só a mensagem genérica; SQL e valores digitados não aparecem na tela nem no log. Falha ao carregar a página ou a carteira selecionada segue a tela de erro da 001e, e o Next registra a consulta, que não leva valores digitados.
- [ ] Sem erros no console nas telas desta task, nos temas claro e escuro (verificação manual descrita no PR).
- [ ] `pnpm lint; pnpm typecheck; pnpm test; pnpm build` passam, sem mudança em package.json nem em button.tsx.

## Testes obrigatórios
- tests/db/entry-queries.test.ts: sem sessão → recusada sem tocar no banco; só a carteira pessoal; movimentação e saldo de outra origem fora; data futura incluída; mesma ordem depois de salvar um registro sem mudar nada.
- tests/app/lancamentos-actions.test.ts:
  - cada action, sem sessão → recusa sem tocar no banco, e o redirect não vira mensagem de erro; carteira demo → recusa;
  - entrada inválida → mensagem com o rótulo do campo; `id` que não é UUID → "Registro não encontrado.";
  - aplicação em branco em aporte e em transferência → recusada, sem gravar; com `saldo_em_conta` → gravada sem ativo; movimentação sem o campo `moeda` → recusada, sem gravar;
  - fluxo completo de RDB (aplicação, aporte, dois saldos, correção, exclusão) sem movimentações extras;
  - editar e excluir conta ou aplicação de outra origem → recusado;
  - transferência de caixa, saindo de uma conta com saldo, cria par sem ativo e não altera o patrimônio;
  - para cada um dos cinco formulários, reenviar os valores de `initial-values.ts` não altera o registro (na transferência, fora `transfer_ref`, que `updateTransfer` troca a cada edição); incluir ajuste de saída com quantidade 1,234, quantidade 1000, movimentação em USD e registro sem ativo;
  - `ManualError` → a mensagem dele; falha do banco simulada, com o cookie `carteira` definido e com SQL e um valor reconhecível na mensagem → `GENERIC_ERROR`, sem esse texto na resposta nem no log (`console.error`, `console.warn` e `console.log` espionados).

## Paralelismo
Pode rodar em paralelo com: 001g, 001h e 001j / Sequencial após: 001e e 001f.
Cada sessão trabalha na própria pasta (git worktree a partir de `origin/main`). No banco de dev, grave só na carteira pessoal e apague no fim o que criou.
- A pasta nova não traz o `.env.local`, e sem ele o app não sobe: copie o da pasta principal, sem abrir nem exibir o conteúdo. Lint, tipos, testes e build não precisam dele.
- Com as sessões testando ao mesmo tempo, os testes de tests/lint podem passar do limite de 20 s. Antes de concluir que quebraram, rode só o arquivo de novo.
