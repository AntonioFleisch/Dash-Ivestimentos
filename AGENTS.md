# Dashboard de Investimentos — regras para agentes

## O que é
Dashboard pessoal, SOMENTE OBSERVAÇÃO, que consolida investimentos de: Rico e Tesouro Direto (via extrato B3), Nubank (RDB, lançamento manual) e Mercado Bitcoin (API read-only).
Nunca envia ordens, nunca movimenta dinheiro, nunca armazena senhas de plataformas.

## Stack (manter simples)
- Next.js (App Router) + TypeScript, rodando inteiro na Vercel (sem backend separado, sem Docker).
- Postgres gerenciado (Neon) via Drizzle ORM; migrations versionadas.
- UI: Tailwind + shadcn/ui + Recharts. Formatação pt-BR (R$ 1.234,56; dd/mm/aaaa).
- Testes: Vitest. Gerenciador: pnpm.
- Ambiente local é Windows: comandos devem funcionar em PowerShell.

## Comandos
- pnpm dev | pnpm lint | pnpm typecheck | pnpm test | pnpm db:migrate | pnpm db:seed

## Regras de domínio (não negociáveis)
- Dinheiro e quantidades NUNCA em number/float: usar decimal.js no código e NUMERIC no banco.
- Instituição (onde o ativo está) ≠ Conector (por onde o dado chega). Não misturar.
- Importações idempotentes: hash por linha de origem; reimportar não duplica.
- Decisões já tomadas estão em docs/decisions.md. Não contradizer; se discordar, pare e reporte.
- Nenhum número de rentabilidade na interface até a task dedicada (ver docs/backlog.md).

## Segurança
- Segredos só em variáveis de ambiente (.env.local local; Vercel em produção). Nunca commitar .env*, exceto .env.example.
- Nunca commitar extratos reais (.xlsx/.csv/.pdf), exceto fixtures anonimizadas em tests/fixtures/.
- O app inteiro fica atrás de autenticação.

## Colaboração entre agentes
- Toda task vem de docs/tasks/NNN-*.md e lista os arquivos que pode alterar. Fora da lista: pare e reporte.
- Schema do banco, tipos compartilhados e este arquivo só mudam em task dedicada.
- Uma branch e um PR por task: task/NNN-descricao-curta.
- Não refatore nem "melhore" nada fora do escopo.

## Definição de pronto
- pnpm lint, pnpm typecheck e pnpm test passam.
- Critérios de aceite da task atendidos e marcados no PR.
- PR preenchido conforme o template: o que foi feito, o que ficou de fora, suposições.
