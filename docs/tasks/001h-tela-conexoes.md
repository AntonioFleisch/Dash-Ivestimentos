# 001h — Tela: Conexões, com upload B3, sincronização e exclusão do demo

## Objetivo
Mostrar o estado real de cada conector e oferecer as ações desta fase: enviar arquivo da B3, sincronizar o Mercado Bitcoin (as duas ainda não implementadas, e ditas assim) e excluir os dados demo.

## Contexto e decisões relevantes
- Spec-mãe: docs/tasks/001-esqueleto-dashboard.md, seções 8, 9 (item 6 e exclusão do demo), 10 e 12.
- docs/decisions.md: upload lido em memória (limite 4 MB), só hash e metadados; capacidade calculada pelo registry; carteiras isoladas; formulário com campo digitado envia por `onSubmit` + `startTransition`.
- Server Actions têm limite padrão de corpo de 1 MB (https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions); por isso o upload é Route Handler, não Server Action. Não alterar `bodySizeLimit`.
- Consome de 001c: `requireSession()`. De 001d: `getDb`, `getConnectorOverview` e `portfolioHasData` (src/lib/db/queries.ts), `listSyncRuns` e `runConnector` (src/lib/connectors/sync-runs.ts), `getConnector` (registry.ts), `deleteDemoPortfolio` (demo-seed.ts), `B3_MAX_BYTES` e `B3_ACCEPTED_EXTENSION` (limits.ts, o único arquivo de conectores que Client Components podem importar).
- Da 001e, reaproveitar: `getSelectedPortfolio()`; `label` (src/components/labels.ts); `Button`; as classes `panel`, `control` e `warning` de globals.css.
- Da 001f: `ActionResult`, `runOperation` e `GENERIC_ERROR` (src/lib/action-result.ts). Componentes de cliente importam só o tipo.

## Guias a ler antes de começar
- docs/agents/seguranca.md
- docs/agents/banco.md
- docs/agents/convencoes.md

## Arquivos permitidos
- src/app/(app)/conexoes/** (criar — página, componentes, `actions.ts` e `b3/upload/route.ts`)
- tests/app/upload-route.test.ts, tests/app/conexoes-actions.test.ts (criar)

Componentes desta task ficam em src/app/(app)/conexoes, não em src/components: 001g e 001i rodam ao mesmo tempo, e nenhuma mexe nos arquivos da outra.

## Contrato

### /conexoes — page.tsx
- Começa com `await requireSession()`: `listSyncRuns` não verifica a sessão.
- Título em `<h1>`. O `PageHeader` da 001e exige data de referência, que não se aplica aqui.
- Um bloco por conector de `getConnectorOverview`: nome, capacidade, instituições atendidas, descrição, último resultado, última tentativa, último sucesso ("Nunca" quando não houver), erro recente e registros processados. Datas em America/Sao_Paulo (`formatDateTime`).
- Capacidade: "Disponível", "Não implementado", "Não configurado". Resultado: "Em processamento", "Sucesso", "Erro", "Não implementado".
- Histórico: um bloco só, no fim da página, com as últimas 10 execuções da carteira (`listSyncRuns`) e o nome do conector em cada uma.
- B3: "Importação de arquivos B3" (nunca "conexão automática"), com o envio de arquivo.
- Mercado Bitcoin: botão "Sincronizar".
- Manual: link "Lançar manualmente" → /lancamentos (página da 001i; até o merge dela, 404 é aceitável). O bloco não mostra resultado, datas, erro nem registros: lançamento manual não gera execução, e "Nunca" seria falso.
- Demo: o bloco mostra sempre o estado da carteira demo (`getConnectorOverview(db, 'demo')`), mesmo com a pessoal selecionada. É nela que o seed registra a execução; com o estado da pessoal, apareceria "Nunca" ao lado do botão de excluir.
- Demo: "Excluir dados demo", nas duas carteiras. Sem dados na carteira demo (`portfolioHasData`), o botão fica desabilitado, com "A carteira demo está vazia."
- Upload e sincronização só na carteira pessoal; na demo, ficam desabilitados com a explicação "Disponível na carteira pessoal."

### actions.ts
```ts
export async function syncConnector(formData: FormData): Promise<ActionResult>;
export async function deleteDemoData(formData: FormData): Promise<ActionResult>;
```
- As duas começam com `await requireSession()`. `runOperation` envolve só `runConnector` ou `deleteDemoPortfolio`.
- `syncConnector`: `connectorId` diferente de `mercado_bitcoin` → recusa; carteira demo → recusa; chama `runConnector`. Com `nao_implementado`, devolve `{ ok: false, mensagem: "A sincronização ainda não está implementada. Nenhuma consulta foi enviada." }` e `revalidatePath('/conexoes')`. Com `erro`, devolve `{ ok: false }` com a mensagem do conector e revalida também. A tela mostra a mensagem como aviso, nunca como sucesso.
- `deleteDemoData`: exige `confirmacao === 'EXCLUIR'`, conferido no servidor; senão, "Digite EXCLUIR para confirmar.", sem excluir. Sucesso: "Dados demo excluídos." e `revalidatePath('/', 'layout')`, porque a exclusão afeta todas as telas.

### Confirmação de "Excluir dados demo"
- Na própria página, sem janela: o botão abre o campo "Digite EXCLUIR para confirmar" e os botões "Excluir definitivamente" e "Cancelar". O texto diz que só a carteira demo é apagada e que `pnpm db:seed` a recria.
- O botão fica desabilitado durante o envio.

### POST /conexoes/b3/upload — b3/upload/route.ts
- `await requireSession()`; carteira via `getSelectedPortfolio()`.
- Lê `request.formData()`, campo `arquivo`; recusa `file.size > B3_MAX_BYTES` ANTES de ler os bytes; lê `arrayBuffer()` em memória; chama `runConnector(ctx, 'b3_import', { file })`.
- Não grava em disco, não usa o nome do arquivo em caminhos, não loga nome nem conteúdo.
- Resposta JSON `{ resultado, mensagem }`, sem eco do nome nem do conteúdo; `Cache-Control: private, no-store`:

| Caso | Status | Mensagem |
| --- | --- | --- |
| Arquivo aceito (`nao_implementado`) | 200 | "Recebido, mas a importação ainda não está implementada. Nenhum dado foi gravado." |
| Carteira demo | 400 | "Disponível na carteira pessoal." |
| Sem arquivo, ou arquivo vazio | 400 | "Escolha um arquivo .xlsx." |
| Conector devolveu `erro`: recusa (ex.: extensão) ou falha interna, que `runConnector` não lança | 400 | a mensagem do conector |
| Acima do limite | 413 | "O arquivo excede o limite de 4 MB." |
| Qualquer outro erro | 500 | `GENERIC_ERROR` |

- "Nenhum dado foi gravado" se refere a posições e movimentações: a tentativa fica no histórico, com hash, nome e tamanho.
- `runOperation` envolve a leitura do corpo e o `runConnector`; `requireSession()` e `getSelectedPortfolio()` ficam fora.

### Envio no navegador
- Input `.xlsx`; o tamanho também é conferido antes de enviar, com `B3_MAX_BYTES` e a mesma mensagem.
- O `fetch` usa `redirect: "manual"`, e `response.type === "opaqueredirect"` significa sessão expirada → ir para /login. Não seguir o redirect: o navegador reenvia o arquivo para /login e, a partir de cerca de 1,5 MB, a tela trava ou mostra erro.
- Falha de rede ou resposta que não é JSON → a mensagem genérica, que a página passa por prop (action-result.ts é `server-only`).
- Depois de uma resposta JSON, `router.refresh()` atualiza o histórico.

## Fora de escopo
- Parse real da B3, chamada real ao Mercado Bitcoin, armazenar arquivos.
- Recriar o demo pela interface (só `pnpm db:seed`).
- Ativo e Movimentações (001g) e Lançamentos (001i).
- Alterar schema, migrations, auth, package.json, os conectores da 001d ou as telas da 001e.

## Critérios de aceite
- [ ] Sem sessão, `/conexoes`, `POST /conexoes/b3/upload` e as duas Server Actions são recusados sem tocar no banco.
- [ ] Upload B3: `.xlsx` ≤ 4 MB gera sync_run `nao_implementado` e nenhuma movimentação ou snapshot; > 4 MB e outras extensões são recusados com mensagem clara.
- [ ] "Sincronizar" registra `nao_implementado`; nenhum conector aparece como sucesso sem ter tido sucesso.
- [ ] Upload e sincronização são recusados no servidor quando a carteira é demo.
- [ ] "Excluir dados demo" exige `EXCLUIR` validado no servidor e preserva a carteira pessoal.
- [ ] Com a sessão expirada, enviar arquivo leva ao login, com um arquivo pequeno e com um de quase 4 MB (verificação manual descrita no PR).
- [ ] Com a carteira pessoal selecionada, o bloco Demo mostra a última carga do demo, e o bloco Manual não diz "Nunca".
- [ ] Falha do banco no envio, na sincronização ou na exclusão mostra só a mensagem genérica; SQL, nome do arquivo e valores não aparecem na resposta nem no log. Falha ao carregar a página ou a carteira selecionada segue a tela de erro da 001e, e o Next registra a consulta, que não leva dados pessoais.
- [ ] Sem erros no console na tela desta task, nos temas claro e escuro (verificação manual descrita no PR).
- [ ] `pnpm lint; pnpm typecheck; pnpm test; pnpm build` passam.

## Testes obrigatórios
- tests/app/upload-route.test.ts: sem sessão → recusado; carteira demo e sem arquivo → 400; extensão errada → 400 com a mensagem do conector; `importFile` lançando erro → 400 com "Não foi possível executar o conector."; arquivo > limite → 413 sem chamar `arrayBuffer`; `.xlsx` válido → 200, sync_run `nao_implementado`, zero transações e snapshots novos, nenhuma escrita em disco.
- tests/app/conexoes-actions.test.ts: sem sessão → recusa, e o redirect não vira mensagem de erro; `deleteDemoData` sem `EXCLUIR` → recusa sem excluir; com `EXCLUIR` → demo vazio e pessoal intacto; `syncConnector` com `mercado_bitcoin` → `nao_implementado`; com outro conector ou na demo → recusa sem sync_run.
- Nos dois, com o cookie `carteira` definido: falha do banco simulada, com SQL e um valor reconhecível na mensagem → `GENERIC_ERROR`, sem esse texto na resposta nem no log (`console.error`, `console.warn` e `console.log` espionados). Sem o cookie, `getSelectedPortfolio()` consulta o banco fora de `runOperation`, e o erro escapa.

## Paralelismo
Pode rodar em paralelo com: 001g, 001i e 001j / Sequencial após: 001e e 001f.
Cada sessão trabalha na própria pasta (git worktree a partir de `origin/main`). As três telas usam o mesmo banco de dev: não exclua o demo nele, porque a 001g precisa desses dados. A exclusão é conferida em PGlite; no navegador, confira só a recusa.
- A pasta nova não traz o `.env.local`, e sem ele o app não sobe: copie o da pasta principal, sem abrir nem exibir o conteúdo. Lint, tipos, testes e build não precisam dele.
- Com as sessões testando ao mesmo tempo, os testes de tests/lint podem passar do limite de 20 s. Antes de concluir que quebraram, rode só o arquivo de novo.
