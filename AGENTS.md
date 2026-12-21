# Dashboard de Investimentos — regras para agentes

## O que é
Dashboard pessoal, SOMENTE OBSERVAÇÃO, que consolida investimentos de: Rico e Tesouro Direto (via extrato B3), Nubank (RDB, lançamento manual) e Mercado Bitcoin (API read-only).
Nunca envia ordens, nunca movimenta dinheiro, nunca armazena senhas de plataformas.

## Stack (manter simples)
- Next.js (App Router) + TypeScript strict, rodando inteiro na Vercel (sem backend separado, sem Docker).
- Postgres gerenciado (Neon) via Drizzle ORM; migrations versionadas.
- UI: Tailwind + shadcn/ui + Recharts. Formatação pt-BR (R$ 1.234,56; dd/mm/aaaa).
- Testes: Vitest. Gerenciador: pnpm (versão fixada em `packageManager` no package.json). Node 22.
- Ambiente local é Windows: comandos devem funcionar em PowerShell (sem `&&`, `rm -rf`, `export VAR=`; scripts do package.json devem ser multiplataforma).
- Dependência nova só com justificativa no PR (o que resolve, por que não dá com o que já existe).

## Comandos
- pnpm dev | pnpm lint | pnpm typecheck | pnpm test | pnpm db:migrate | pnpm db:seed
- Antes de abrir PR: `pnpm lint; pnpm typecheck; pnpm test` (os três precisam passar).

## Regras de domínio (não negociáveis)
- Dinheiro e quantidades NUNCA em number/float: usar decimal.js no código e NUMERIC no banco.
  - Valores cruzam fronteiras (banco ↔ código, servidor ↔ cliente, JSON) como string decimal, nunca como number. Não fazer `parseFloat`, `Number()` nem `+valor` em dinheiro.
  - Arredondar só na exibição. Quantidade de cripto mantém a precisão de origem (até 8 casas).
- Datas de negócio (pregão, liquidação, vencimento) são datas sem hora (`DATE` no banco, `aaaa-mm-dd` no código). Timestamps em UTC; exibição em America/Sao_Paulo.
- Instituição (onde o ativo está) ≠ Conector (por onde o dado chega). Não misturar.
- Importações idempotentes: hash por linha de origem; reimportar não duplica. Toda linha importada guarda conector e hash de origem.
- Decisões já tomadas estão em docs/decisions.md. Não contradizer; se discordar, pare e reporte.
- Nenhum número de rentabilidade na interface até a task dedicada (ver docs/backlog.md).

## Segurança
- Segredos só em variáveis de ambiente (.env.local local; Vercel em produção). Nunca commitar .env*, exceto .env.example (só nomes, sem valores).
- Segredo nunca em variável `NEXT_PUBLIC_*` nem em código que roda no cliente; módulos que leem segredos importam `server-only`. Variáveis de ambiente validadas na inicialização.
- Nunca commitar extratos reais (.xlsx/.csv/.pdf), exceto fixtures anonimizadas em tests/fixtures/. Fixtures e dados do conector Demo são fictícios.
- O app inteiro fica atrás de autenticação. Middleware não basta: toda Server Action e Route Handler verifica a sessão por conta própria.
- Logs e mensagens de erro não exibem valores, saldos, CPF, tokens nem conteúdo de extratos.

## Banco
- Mudança de schema = gerar migration nova com drizzle-kit. Nunca editar migration já commitada; nunca `drizzle-kit push` contra produção.
- Testes não acessam rede nem o banco de produção.

## Convenções
- Identificadores no código em inglês; textos da interface em pt-BR.
- Commits no padrão Conventional Commits, mensagem em pt-BR (ex.: `feat: importa extrato B3`).
- Lógica de domínio (cálculos, parsers, normalização) em funções puras com teste; componentes só exibem.

## Colaboração entre agentes
- Toda task vem de docs/tasks/NNN-*.md e lista os arquivos que pode alterar. Fora da lista: pare e reporte.
- Schema do banco, tipos compartilhados e este arquivo só mudam em task dedicada.
- Uma branch e um PR por task: task/NNN-descricao-curta.
- Não refatore nem "melhore" nada fora do escopo.
- Pare e reporte (sem improvisar) quando: a spec for ambígua, faltar um contrato, um teste existente precisar mudar, ou a task exigir algo que contradiga este arquivo.

## Definição de pronto
- pnpm lint, pnpm typecheck e pnpm test passam.
- Critérios de aceite da task atendidos e marcados no PR.
- Código novo de domínio tem teste (parsers testados contra fixtures).
- PR preenchido conforme o template: o que foi feito, o que ficou de fora, suposições.
