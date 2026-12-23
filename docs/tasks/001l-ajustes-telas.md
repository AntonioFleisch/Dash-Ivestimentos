# 001l — Ajustes de telas

## Objetivo
Corrigir sete defeitos de interface achados na revisão final da spec 001.

## Contexto e decisões relevantes
- Spec-mãe: docs/tasks/001-esqueleto-dashboard.md, seções 7 (desatualizado), 9 (seletor e banner da carteira) e 10.
- docs/decisions.md: formulário com campo digitado envia por `onSubmit` + `startTransition`; e as decisões de 2026-12-23.
- O contrato abaixo foi testado num protótipo com o build de produção.

## Guias a ler antes de começar
- docs/agents/dominio.md
- docs/agents/convencoes.md

## Arquivos permitidos
- src/components/portfolio-sync.tsx (criar)
- src/components/use-ready.ts (criar)
- src/app/(app)/layout.tsx (alterar)
- src/app/(app)/page.tsx (alterar)
- src/app/(app)/instituicoes/page.tsx (alterar)
- src/app/(app)/lancamentos/form.tsx (alterar)
- src/app/(app)/lancamentos/delete-button.tsx (alterar)
- src/app/(app)/conexoes/forms.tsx (alterar)
- next.config.ts (alterar)
- tests/app/overview-institutions.test.ts (criar)
- tests/app/forms-ready.test.ts (criar)

## Contrato

### 1. Carteira trocada em outra aba
O layout não é renderizado de novo ao navegar, mas cada página lê o cookie. Com duas abas, uma mostra "Pessoal" marcada e os valores da Demo.
```tsx
// src/components/portfolio-sync.tsx ("use client"), renderizado no layout com a carteira lida do cookie
export function PortfolioSync({ portfolio }: { portfolio: string }): null
```
- Num `useEffect` com `[portfolio, router]`: abrir `new BroadcastChannel("carteira")`; ao receber uma carteira diferente da própria, `router.refresh()`; depois de registrar o ouvinte, enviar a própria carteira; fechar o canal na limpeza.
- Limite aceito: um formulário de Lançamentos aberto em outra aba perde o que foi digitado quando a carteira muda para Demo. O salvamento já seria recusado.

### 2. Valor desatualizado na Visão geral
- Abaixo do `PartialNotice`, se houver posição com `desatualizada`: "1 posição desatualizada · desde 10/10/2026" ou "2 posições desatualizadas · desde …", com a data mais antiga, classe `warning` e ícone `Clock3`.
- Em Maiores posições, a linha desatualizada mostra o mesmo aviso da Carteira ("Desatualizado · 10/10/2026"), por `alertMessage` de position-row.tsx, abaixo do valor.

### 3. Cartões de Instituições com filtro de instituição
- Cartão de instituição que o filtro exclui: "Fora do filtro" no lugar de "Sem posições", sem a linha de porcentagem e número de posições. Sem filtro de instituição, nada muda. O link do cartão não muda.

### 4. Formulário usado antes de o React assumir a página
Em rede lenta, um clique em Salvar nesse intervalo não salva, não avisa e põe os valores no endereço da página.
```ts
// src/components/use-ready.ts ("use client")
const subscribe = () => () => {};
export function useReady() { return useSyncExternalStore(subscribe, () => true, () => false); }
```
- `EntryForm`: `fieldset` e botão desabilitados com `pending || !ready`.
- `UploadForm` (campo e botão) e `SyncForm` (botão): `disabled || pending || !ready`.
- O texto dos botões não muda nesse intervalo.

### 5. Janela de exclusão mostra a recusa anterior ao reabrir
- Mover `useActionState`, a mensagem e o rodapé de `DeleteButton` para um componente dentro de `AlertDialogContent`, que é desmontado ao fechar.

### 6. Texto da janela de exclusão
- Sem ponto depois da descrição, que pode terminar em "un.". O aviso das duas pernas vai em linha própria, num `<span className="mt-2 block">` dentro da mesma `AlertDialogDescription`.

### 7. Selo do Next no `pnpm dev`
- `devIndicators: { position: "bottom-right" }` em next.config.ts, porque hoje ele cobre o botão de tema. As outras opções não mudam.

## Fora de escopo
- Cálculos, conectores e banco (001k) e testes das outras telas (001m).
- position-row.tsx, portfolio.tsx e navigation.tsx.

## Critérios de aceite
- [ ] Com duas abas, trocar a carteira em uma atualiza menu, aviso de demonstração e conteúdo da outra, sem recarregar, nos dois sentidos; com as abas paradas, nenhuma requisição se repete.
- [ ] Saldo de renda fixa com mais de 45 dias é sinalizado na Visão geral, no total e em Maiores posições; com valores em dia, nada aparece.
- [ ] Em `/instituicoes?agrupamento=rico`, só o cartão da Rico mostra valor; os outros mostram "Fora do filtro".
- [ ] Com os scripts atrasados, os formulários ficam desabilitados até a página estar pronta, e o endereço não recebe valores.
- [ ] Exclusão recusada, janela fechada e reaberta: a recusa não aparece. Nenhum texto termina em "..".
- [ ] No `pnpm dev`, o botão de tema pode ser clicado.
- [ ] Sem rolagem lateral em 375 px e sem erros no console, nos temas claro e escuro.
- [ ] `pnpm lint; pnpm typecheck; pnpm test` passam.

## Testes obrigatórios
- overview-institutions.test.ts, com `prerender` e PGlite, no padrão de tests/app/transaction-pages.test.ts: Visão geral com saldo antigo e com saldo em dia (fixar a data do teste); Instituições com e sem filtro de instituição.
- forms-ready.test.ts, com `prerender`: no HTML do servidor, os controles de `EntryForm`, `UploadForm` e `SyncForm` vêm desabilitados.
- Os demais critérios são conferidos no navegador e descritos no PR. Use a carteira pessoal da branch dev só com dados fictícios e apague-os no fim.

## Paralelismo
Pode rodar em paralelo com: 001k e 001m / Sequencial após: 001g, 001h, 001i e 001j (já na main).
Cada sessão trabalha na própria pasta (git worktree a partir de `origin/main`). Copie o `.env.local` da pasta principal, sem abrir nem exibir o conteúdo. Não rode migrations nem seed.
