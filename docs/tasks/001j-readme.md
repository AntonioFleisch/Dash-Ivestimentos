# 001j — README de acordo com o app

## Objetivo
Atualizar o README, que ainda descreve o app vazio da 001a, para a validação final no Windows.

## Contexto e decisões relevantes
- Spec-mãe: docs/tasks/001-esqueleto-dashboard.md, seções 9 e 13 ("README validado no Windows") e "Ambientes e banco".
- O texto atual diz que o app só mostra "Em construção", manda seguir apenas os passos 1, 2 e 6 e trata migrations e seed como futuros. Quem segue isso não abre o app: sem `APP_PASSWORD` e `SESSION_SECRET` válidos, ele encerra ao iniciar.
- docs/decisions.md: migrations e seed sempre manuais; no Neon, `main` = produção e `dev` = local e previews; o seed só roda com `DATABASE_ENV=development`.

## Guias a ler antes de começar
- docs/agents/banco.md
- docs/agents/seguranca.md
- docs/agents/convencoes.md

## Arquivos permitidos
- README.md (alterar)

## Contrato
Manter a numeração, os comandos PowerShell e as seções 1 a 9. Mudar só o que está vencido ou falta:
- **Abertura:** o que o app é (consulta pessoal de investimentos, somente observação: não envia ordens, não movimenta dinheiro e não guarda senhas de instituições); as telas (Visão geral, Carteira, Instituições, Movimentações, Conexões e Lançamentos); e o que ainda não existe (importação da B3, sincronização do Mercado Bitcoin, preços reais e rentabilidade). Para abrir o app, seguir os passos 1 a 6, na ordem. Instalação, lint, tipos, testes e build funcionam sem banco e sem segredos.
- **Passo 4:** sem `APP_PASSWORD` (20 caracteres ou mais) e `SESSION_SECRET` (32 ou mais), o app encerra ao iniciar e diz qual falta.
- **Passo 5:** tirar a referência às tasks 001b e 001d. As migrations criam as tabelas, e o seed carrega a carteira demo. Os dois são manuais.
- **Passo 6:** o app abre na tela de login, com a senha de `APP_PASSWORD`. O seletor troca entre as carteiras Demo e Pessoal, que nunca se misturam. No primeiro acesso, o app abre na Pessoal se ela tiver algum registro; senão, na Demo. Os lançamentos manuais são só na Pessoal. "Excluir dados demo", em Conexões, apaga só a carteira demo, e `pnpm db:seed` a recria.

## Fora de escopo
- Qualquer outro arquivo, inclusive docs/, package.json e .env.example.
- Ferramentas ou passos que o projeto não usa.

## Critérios de aceite
- [ ] Nenhuma menção a "Em construção" nem a tasks por vir.
- [ ] Todo script `pnpm` citado existe em package.json (`pnpm install` e `pnpm --version` são do próprio pnpm), e toda variável de ambiente do app citada existe em .env.example.
- [ ] Na pasta nova, `pnpm install` e `pnpm dev`, com o `.env.local` da pasta principal, abrem a tela de login como o texto diz (verificação manual descrita no PR).
- [ ] Nenhum valor real: strings de conexão, senhas, nomes de projeto ou dados pessoais.
- [ ] `pnpm lint; pnpm typecheck; pnpm test` passam.

## Testes obrigatórios
- Nenhum teste novo: só muda documentação.

## Paralelismo
Pode rodar em paralelo com: 001g, 001h e 001i / Sequencial após: 001e.
Cada sessão trabalha na própria pasta (git worktree a partir de `origin/main`). Copie o `.env.local` da pasta principal, sem abrir nem exibir o conteúdo. Não rode migrations nem seed: as outras sessões usam o mesmo banco de dev.
