# Dashboard de Investimentos

Dashboard pessoal, SOMENTE OBSERVAÇÃO: consolida Rico e Tesouro Direto (extrato B3), Nubank (RDB, lançamento manual) e Mercado Bitcoin (API read-only). Nunca envia ordens, movimenta dinheiro ou armazena senhas de instituições.

## Papéis e fluxo

- Claude Code = arquiteto e revisor: escreve specs em docs/tasks/, registra decisões, revisa PRs. Não implementa.
- Codex = engenheiro: implementa UMA task por vez a partir de `docs/tasks/NNN-*.md`, em branch própria, e abre PR.
- Usuário decide e faz o merge. Decisões ficam em docs/decisions.md.
- Fluxo: spec (Claude Code) → implementação (Codex) → PR + preview Vercel → revisão (Claude Code) → ajustes (Codex) → merge (usuário).
- Quem implementou não revisa o próprio código. Troca de papéis só quando o usuário disser explicitamente.

## Mapa

- src/app/ páginas e rotas · src/components/ UI · src/lib/domain/ cálculos (funções puras) · src/lib/db/ schema e queries · src/lib/auth/ sessão · src/lib/connectors/ fontes de dados · src/lib/market/ preços · scripts/ seed · tests/
- docs/tasks/ specs · docs/decisions.md decisões · docs/backlog.md adiado · docs/agents/ guias por assunto

## Stack

Next.js App Router + TypeScript strict na Vercel · Postgres (Neon) + Drizzle · Tailwind + shadcn/ui + Recharts · Vitest + PGlite · pnpm (versão em packageManager) · Node 22.

## Como verificar

`pnpm lint; pnpm typecheck; pnpm test` — os três passam antes de qualquer PR.

Ambiente local é Windows/PowerShell: scripts do package.json multiplataforma (sem `&&`, `rm -rf`, `export VAR=`).

## Regras invioláveis

1. Dinheiro e quantidade nunca em number/float: decimal.js no código, NUMERIC no banco, string ao cruzar fronteiras.
2. Não alterar arquivos fora da lista permitida pela task.
3. Segredos só em variáveis de ambiente server-side; nunca commitar `.env*`, extratos reais ou dados pessoais.
4. Toda Server Action e Route Handler verifica a sessão por conta própria, além do middleware/proxy.
5. Não contradizer docs/decisions.md.
6. Nenhum número de rentabilidade na interface até a task dedicada.

## Antes de começar uma task

Leia a task inteira e os guias que ela referencia. Guias (leia só os relevantes):

- docs/agents/dominio.md — dinheiro, datas, posição, classificação, idempotência
- docs/agents/banco.md — schema, migrations, Neon, seed, testes com banco
- docs/agents/seguranca.md — autenticação, segredos, logs, uploads
- docs/agents/convencoes.md — nomes, commits, dependências, branches e PRs

## Pare e reporte (sem improvisar)

Spec ambígua, contrato faltando, teste existente precisando mudar, ou conflito com este arquivo ou com docs/decisions.md. Abra o PR como draft com uma seção "Bloqueios" explicando o problema.

## Pronto =

Checks passam; critérios de aceite marcados no PR; código novo de domínio com teste; PR preenchido conforme o template.
