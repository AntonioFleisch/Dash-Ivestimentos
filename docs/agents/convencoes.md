# Convenções
- Identificadores no código em inglês; textos da interface em pt-BR.
- Commits: Conventional Commits, mensagem em pt-BR (ex.: `feat: importa extrato B3`).
- Uma branch e um PR por task: task/NNN-descricao-curta. Não refatore nem "melhore" nada fora do escopo.
- Tasks em paralelo: cada sessão na própria pasta (git worktree a partir de origin/main), nunca duas na mesma.
- Componentes de uma tela só ficam na pasta da rota; as queries dela, em src/lib/db/<área>-queries.ts. src/components e src/lib/db/queries.ts recebem o que mais de uma tela usa.
- Mudanças em schema do banco ou tipos compartilhados só acontecem em task própria para isso, nunca de carona em outra task. AGENTS.md e CLAUDE.md só mudam a pedido do usuário.
- Dependência nova só com justificativa no PR (o que resolve, por que não dá com o que já existe).
