# Registro de decisões

Formato: data — decisão — motivo.

- 2026-12-21 — Instituições: Rico, Tesouro Direto, Nubank, Mercado Bitcoin. Banco Inter fora (só conta corrente).
- 2026-12-21 — Conectores: B3 (import Excel), Mercado Bitcoin (API read-only), Manual, Demo. B3 cobre Rico e Tesouro.
- 2026-12-21 — Ativos da classe tesouro aparecem no agrupamento de exibição "Tesouro Direto", mesmo custodiados na Rico (o custodiante é preservado).
- 2026-12-21 — BDR classificado como exposição internacional.
- 2026-12-21 — Cripto é natureza própria (não é renda variável).
- 2026-12-21 — Rentabilidade adiada; até lá, nenhum número de rentabilidade na interface.
- 2026-12-21 — Estrutura mínima: Next.js na Vercel + Postgres gerenciado; sem Docker e sem backend separado.
- 2026-12-21 — App protegido por autenticação desde a primeira versão (URL pública na Vercel).
- 2026-12-21 — Papéis: Claude Code planeja e revisa; Codex implementa; usuário decide e faz o merge. Quem implementou não revisa o próprio código.
- 2026-12-21 — Quantidades em NUMERIC com até 18 casas decimais, preservando a precisão da origem.
- 2026-12-21 — Carteiras demo e pessoal isoladas por portfolio_id; ativos (e seus preços) pertencem a uma carteira; nunca somadas.
- 2026-12-21 — Custodiante original sempre preservado; agrupamento de exibição separado do custodiante.
- 2026-12-21 — Ticker não é identificador de instrumento; nome obrigatório, ticker opcional; aplicações não fungíveis são instrumentos distintos.
- 2026-12-21 — Movimentações marcam fluxo externo/interno/nenhum (pré-requisito do TWR); transferência = par de movimentações com transfer_ref.
- 2026-12-21 — Posição: ativos de mercado por movimentações; renda fixa pelo saldo do snapshot mais recente; ausência de informação nunca é zero.
- 2026-12-21 — Saldo de renda fixa manual registrado como snapshot, sem gerar movimentações.
- 2026-12-21 — Upload de extratos lido em memória (limite 4 MB); arquivo nunca armazenado, só hash e metadados.
- 2026-12-21 — Avaliações calculadas em src/lib/domain, não materializadas.
- 2026-12-21 — Testes de integração com PGlite; CI sem banco externo.
- 2026-12-21 — Neon: branch main = produção, branch dev = local/previews; migrations e seed sempre manuais.
- 2026-12-21 — Autenticação em duas camadas (middleware/proxy + requireSession); senha ≥ 20 caracteres; rate limiting persistente adiado.
- 2026-12-21 — Demo com data âncora fixa e seed que recria a carteira demo inteira.
- 2026-12-21 — Regra "sem number em dinheiro" garantida por lint, não só por instrução.

## Decisões técnicas da spec 001 (detalhes em docs/tasks/001-esqueleto-dashboard.md §14)
- 2026-12-21 — Quantidade com sinal em todas as movimentações (positivo entra, negativo sai); valor, taxas e preço unitário ≥ 0; CHECK no banco amarra sinal ao tipo (compra > 0, venda < 0, transferência/evento corporativo/ajuste ≠ 0, aporte/resgate/provento/taxa sem quantidade) — evita coluna de direção e torna a posição uma soma simples.
- 2026-12-21 — Fluxo por tipo: compra, venda, provento, taxa, evento corporativo, ajuste → nenhum; aporte, resgate → externo; transferência → interno.
- 2026-12-21 — Saldo em conta (classe caixa) é posição derivada por conta, calculada pelo efeito financeiro das movimentações (aportes − compras + vendas + proventos − taxas − resgates; transferências de caixa = fluxo interno), sem tabela nova; saldo negativo = sem avaliação e sinalizado. Substitui "saldo livre em conta não entra no patrimônio sem informação explícita": o histórico de movimentações é a informação explícita — sem isso, vendas tirariam valor do patrimônio sem fluxo de saída e gerariam quedas falsas.
- 2026-12-21 — Aporte e resgate com ativo só para renda fixa (dinheiro entra/sai direto da aplicação, sem passar pelo caixa).
- 2026-12-21 — Precisão: quantidade NUMERIC(38,18); dinheiro e preços NUMERIC(28,10); taxas e percentuais de RF NUMERIC(12,6); decimal.js com precisão 50 configurada num único módulo; arredondamento só na exibição (ROUND_HALF_UP).
- 2026-12-21 — Isolamento entre carteiras por FK composta (portfolio_id, account_id) e (portfolio_id, asset_id) — o próprio banco recusa cruzar carteiras.
- 2026-12-21 — Dados de referência (portfolios, institutions, connectors) inseridos por migration SQL, com IDs de texto estáveis — a produção precisa deles e o seed não roda lá.
- 2026-12-21 — Agrupamento de exibição = tesouro → "Tesouro Direto"; demais (inclusive caixa) → instituição da conta.
- 2026-12-21 — Neon: transações pelo driver serverless com Pool/WebSocket; driver HTTP só para leituras, opcional.
- 2026-12-21 — Carteira selecionada em cookie httpOnly validado no servidor; sem cookie: Pessoal se tiver ao menos um registro, senão Demo.
- 2026-12-21 — Seed só roda com DATABASE_ENV=development (.env.local, branch dev) ou com --allow-production; sem a variável, recusa.
- 2026-12-21 — Todas as dependências da task 001 instaladas na 001a — tasks paralelas não disputam package.json.
- 2026-12-21 — Node fixado em `"engines": { "node": "22.x" }` — a Vercel segue o campo engines; com `>=22` usava Node 26, diferente do CI e do AGENTS.md.
- 2026-12-21 — Lint de dinheiro bloqueia parseFloat e parseInt globais, Number(x), new Number(x), Number.parseFloat/parseInt e + unário; Number.isInteger e similares permitidos.
- 2026-12-21 — Cliente do banco dividido: create.ts sem server-only (usado pelo seed, fora do Next) e client.ts com server-only; código de cliente nunca importa banco, conectores ou sessão (teste + lint).
- 2026-12-21 — accounts e assets guardam connector_id de origem; o manual só edita/exclui registros de origem manual.
- 2026-12-21 — Capacidade dos conectores calculada pelo registry em código (depende de env); tabela connectors só com id e tipo, para FKs.
- 2026-12-21 — Exceção justificada: a 001b junta schema, tipos e domínio numa task, porque nenhuma task paralela consome o schema.
- 2026-12-22 — Custo médio é diário e não tem finalidade fiscal: em cada data, compras, depois transferências, depois vendas, com desempate por id crescente; cada par de transferência é processado junto, pelo menor id — a data não tem hora, então o resultado não pode depender da ordem de leitura do banco. Limite aceito: em cadeias de transferências no mesmo dia (a→b→c), o resultado é sempre o mesmo para os mesmos dados, mas pode não refletir a ordem real ou ser nulo.
- 2026-12-22 — Snapshots do mesmo ativo e conta na mesma data: vale o de menor connector_id e, em novo empate, o de menor id — resultado independente da ordem de leitura.
- 2026-12-22 — Ativo de mercado com snapshot e sem movimentações aparece como "sem avaliação" — a posição de mercado vem das movimentações; revalidar no importador real da B3.
- 2026-12-22 — A classe de um ativo com lançamentos não pode ser alterada — aportes e resgates ligados a ele dependem de a classe ser renda fixa.
- 2026-12-22 — Pool do Neon registrado com attachDatabasePool (@vercel/functions) — fecha conexões ociosas antes de a Vercel suspender a função.
- 2026-12-22 — Número digitado em formato ambíguo é recusado: sem vírgula, com um único ponto, 1 a 3 dígitos antes (o primeiro diferente de zero) e exatamente 3 depois ("1.234", "10.000") — pode ser milhar ou decimal, e aceitar gravaria um valor mil vezes menor sem aviso. "0.125", "1234.56", "1.234,56" e "10000" continuam aceitos.
- 2026-12-22 — `@base-ui/react` entra na 001e, como exceção à regra de instalar todas as dependências na 001a — os componentes do shadcn (estilo base-nova) o importam e o CLI não o instala; a 001e roda sozinha, então não disputa package.json.
- 2026-12-22 — Gráficos usam o Recharts direto, sem o componente `chart` do shadcn — ele troca o recharts 3.11.3 pelo 3.8.0.
- 2026-12-22 — Patrimônio de uma data em que há posições e nenhuma tem valor é desconhecido, nunca zero — vale para o total, a variação e o gráfico.
- 2026-12-22 — Grupos, linhas e fatias em ordem fixa (maior valor primeiro, sem avaliação no fim, empate por nome e conta) — as consultas não têm ordenação, e salvar um registro sem mudar nada embaralhava a tela.
- 2026-12-22 — O mesmo ativo em mais de uma conta mostra a conta na linha — sem isso, as linhas ficam idênticas.
- 2026-12-22 — `agentRules: false` e `experimental.agentUpgrade: false` no next.config.ts — por padrão, o `next dev` do Next 16.5 acrescenta instruções próprias ao AGENTS.md a cada início, e esse arquivo só muda a pedido do usuário.
- 2026-12-22 — Formulários com campos digitados enviam por `onSubmit` + `startTransition`, não por `<form action>` — o React 19 limpa os campos quando a action termina, mesmo com erro.
