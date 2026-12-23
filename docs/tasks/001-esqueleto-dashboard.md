# 001 — Esqueleto do dashboard + arquitetura de conectores

> Spec-mãe. O Codex implementa as subtarefas 001a–001j (arquivos próprios em docs/tasks/), uma por sessão; a seção 12 diz a ordem e o que roda em paralelo; esta spec é a referência de negócio e os critérios de aceite finais.
> Subtarefas: [001a](001a-scaffold.md) · [001b](001b-banco-dominio.md) · [001c](001c-autenticacao.md) · [001d](001d-conectores-dados.md) · [001e](001e-telas-visao-carteira-instituicoes.md) · [001f](001f-base-telas-restantes.md) · [001g](001g-telas-ativo-movimentacoes.md) · [001h](001h-tela-conexoes.md) · [001i](001i-telas-lancamentos.md) · [001j](001j-readme.md)

## 1. Objetivo
Primeira versão navegável, publicada na Vercel e protegida por senha, de um dashboard pessoal que consolida ativos, movimentações, posições e evolução patrimonial de várias fontes.
Nesta etapa: dados DEMO fictícios + lançamentos manuais.
A arquitetura deve permitir novas instituições e conectores sem alterar a lógica central de consolidação.
Somente acompanhamento: nunca enviar ordens, movimentar recursos, executar compras/vendas/transferências/saques externos, nem solicitar ou armazenar senhas de instituições. Lançamentos manuais são registros internos.
Princípio: a solução mais simples que atenda aos requisitos atuais sem comprometer integridade financeira, segurança ou a adição dos conectores previstos. Não criar abstrações, serviços, tabelas ou dependências só para funcionalidades futuras.

## 2. Estrutura
- Um único app Next.js (App Router) + TypeScript estrito, inteiro na Vercel. Sem Docker, sem backend separado, sem microserviços.
- Postgres gerenciado (Neon) via Drizzle ORM (driver serverless); migrations versionadas em drizzle/.
- Leitura em Server Components; escrita via Server Actions; Route Handlers apenas para upload e exportação CSV.
- Pastas:
  - src/app/ — páginas e rotas
  - src/components/ — UI
  - src/lib/db/ — schema.ts, client.ts, queries (server-only)
  - src/lib/auth/ — sessão e requireSession() (server-only)
  - src/lib/domain/ — FUNÇÕES PURAS: classificação, posição, avaliação, consolidação, agrupamento de exibição, alocação, variação patrimonial, prioridade de preços, formatação pt-BR. Única metodologia de cálculo, usada por todas as telas. O client nunca recalcula patrimônio.
  - src/lib/connectors/ — base.ts, registry.ts, demo.ts, manual.ts, b3-import.ts (stub), mercado-bitcoin.ts (stub)
  - src/lib/market/ — interface MarketDataProvider + provedor simulado para o demo
  - scripts/ — seed do demo
  - tests/ — Vitest
- Variáveis (.env.example versionado): DATABASE_URL, APP_PASSWORD, SESSION_SECRET, MB_API_KEY, MB_API_SECRET. MB vazias; o app roda sem elas.
- Nenhuma credencial ou parâmetro de autenticação em variáveis públicas (NEXT_PUBLIC_*). Módulos com banco e segredos são server-only.

### Ambientes e banco
- Produção = branch main do Neon. Desenvolvimento local e Previews da Vercel = branch "dev" do Neon.
- README explica como criar o branch e configurar DATABASE_URL em .env.local e nas variáveis da Vercel por ambiente (Production vs Preview).
- Migrations e seed NUNCA rodam automaticamente na inicialização ou no deploy. Migrations rodam manualmente (pnpm db:migrate) antes do merge.
- db:seed recusa rodar contra o banco de produção, salvo flag explícita --allow-production.

### Lint de dinheiro (regra determinística)
- ESLint com no-restricted-syntax/no-restricted-globals proibindo parseFloat, Number() e o operador unário + em src/lib/domain, src/lib/db, src/lib/connectors e src/lib/market. Componentes de gráfico em src/components ficam liberados para converter valores apenas para desenho.

## 3. Autenticação (mínima, obrigatória)
- Usuário único. /login com senha comparada a APP_PASSWORD em tempo constante.
- Cookie de sessão httpOnly, sameSite=lax, assinado com SESSION_SECRET, 30 dias; secure obrigatório em produção (local permitido em http). Assinatura e expiração verificadas no servidor. Botão "Sair".
- Proteção em duas camadas:
  1. middleware.ts ou proxy.ts, conforme a convenção oficial da versão do Next.js instalada, bloqueando tudo exceto /login e assets estáticos;
  2. função central requireSession(), chamada antes de qualquer acesso a dados financeiros: queries protegidas, toda Server Action e todo Route Handler.
- O app recusa iniciar se APP_PASSWORD tiver menos de 20 caracteres ou SESSION_SECRET menos de 32. Sem valores padrão.
- Cada tentativa de login errada tem atraso fixo de ~1s. Contador em memória NÃO é considerado proteção persistente; rate limiting persistente fica no backlog.
- Páginas e respostas com dados pessoais nunca em cache público (renderização dinâmica, sem cache compartilhado).
- Não registrar dados financeiros nem credenciais em logs; erros não expõem segredos, strings de conexão ou valores financeiros.
Referências: https://nextjs.org/docs/app/guides/authentication e https://nextjs.org/docs/app/guides/data-security

## 4. Conceitos de domínio (não confundir)
- Instituição: Rico, Tesouro Direto, Nubank, Mercado Bitcoin (cadastro compartilhado entre carteiras).
- Conta: relacionamento específico numa instituição, dentro de uma carteira; guarda o custodiante quando conhecido.
- Agrupamento de exibição: como a posição aparece na interface, determinado por UMA função de domínio usada em todas as telas e filtros.
- Conector: por onde o dado chega (b3_import, mercado_bitcoin, manual, demo). Um conector alimenta várias instituições; uma instituição pode receber de vários conectores.
- Instrumento, Movimentação (evento datado), Posição (quantidade/saldo numa data), Avaliação (valor monetário numa data).
Regra Tesouro: títulos públicos aparecem no agrupamento "Tesouro Direto" independentemente do custodiante. Preservar o custodiante original (ex.: Rico); nunca alterá-lo para atender à interface. Cada posição entra em exatamente um agrupamento.

## 5. Classificação (dimensões independentes, filtráveis e combináveis)
- natureza: renda_fixa | renda_variavel | cripto | outros | nao_classificado
- exposicao: nacional | internacional | desconhecida (BDR = internacional, pela exposição do subjacente)
- classe: acao | fii | etf | bdr | tesouro | cdb | rdb | lci | lca | cripto | outros | caixa
  - caixa existe só como posição derivada "Saldo em conta" (seção 7); nunca é cadastrada como ativo nem existe no enum do banco. Classificação fixa: natureza outros, exposição nacional, indexador nulo.
- indexador (só renda fixa; nulo nas demais): cdi | ipca | selic | prefixado | outros | desconhecido
- Campos opcionais de renda fixa: taxa contratada, % do indexador, spread, emissor, vencimento. Sem precificação automática.
- Não forçar classificação sem informação suficiente.

## 6. Modelo de dados (Drizzle)
- portfolios(id, tipo[demo|pessoal]) — carteiras isoladas; nunca somar demo e pessoal.
- institutions(id, nome, cor) — compartilhado.
- accounts(id, portfolio_id, institution_id, connector_id, custodiante, descricao) — connector_id = conector de origem.
- connectors(id, tipo) — existe para as FKs. A capacidade (nao_implementado | nao_configurado | disponivel) é calculada pelo registry em código, porque depende de variáveis de ambiente; não é armazenada.
- sync_runs(id, connector_id, portfolio_id, iniciado_em, finalizado_em, resultado[em_processamento|sucesso|erro|nao_implementado], registros_processados, erro, arquivo_hash, arquivo_nome, arquivo_tamanho) — histórico de sincronizações e importações; nunca guarda o conteúdo do arquivo. Execuções de stubs registram nao_implementado e NUNCA atualizam a "última sincronização bem-sucedida".
- assets(id, portfolio_id, connector_id, nome, ticker NULL, mercado, isin, emissor, vencimento, natureza, exposicao, classe, indexador, campos opcionais de RF, moeda, source_id) — connector_id = conector de origem.
  - O conector manual só edita ou exclui contas e ativos com connector_id = manual.
  - Vinculado à carteira: preços fictícios nunca alcançam a carteira pessoal, mesmo com o mesmo ticker.
  - nome é obrigatório (ex.: "Tesouro IPCA+ 2035", "RDB Nubank — Reserva"); ticker é opcional.
  - Ticker NÃO é chave nem identificador universal; aplicações não fungíveis (ex.: RDBs com condições distintas) são instrumentos distintos.
- transactions(id, portfolio_id, account_id, asset_id, connector_id, sync_run_id, data, tipo, quantidade, preco_unitario, valor, taxas, moeda, fluxo[externo|interno|nenhum], transfer_ref NULL, source_ref, hash UNIQUE)
  - tipo: compra | venda | aporte | resgate | provento | taxa | transferencia | evento_corporativo | ajuste_manual
  - Transferência = duas movimentações (saída e entrada) com o mesmo transfer_ref: reduz uma posição, aumenta a outra, não altera patrimônio nem fluxos externos. Sem ativo, é transferência de caixa entre contas.
  - quantidade tem sinal em todas as movimentações: positivo entra na posição, negativo sai. CHECK no banco amarra o sinal ao tipo (seção 14, decisão 1).
- position_snapshots(id, portfolio_id, account_id, asset_id, data, quantidade NULL, saldo_informado NULL, connector_id) — posições/saldos observados ou informados manualmente.
- prices(asset_id, data, valor, moeda, fonte) PK(asset_id, data, fonte) — não sobrescrever preços de fontes diferentes.
- indices(codigo, data, valor) — uso futuro.
Avaliações são CALCULADAS em src/lib/domain, não armazenadas.

### Integridade
- Foreign keys e unicidades apropriadas; movimentação ou snapshot não pode usar conta ou ativo de outra carteira.
- Transações de banco em operações que envolvem múltiplas entidades.
- Validação de entrada no servidor; IDs vindos do cliente verificados quanto à existência e ao vínculo com a carteira.
- Campos não aplicáveis ficam nulos, nunca zeros artificiais.

### Precisão e datas
- NUMERIC no banco com precisão e escala explícitas (quantidades até 18 casas, precisão de origem preservada) e decimal.js no código, com precisão configurada de forma única; proibido number/float em cálculo financeiro.
- Decimais trafegam como string até a exibição; conversão para number só para gráficos. Arredondar só na apresentação.
- BRL como moeda de consolidação; preservar moeda original; não somar moedas diferentes sem conversão (sem conversão = "não avaliada em BRL").
- Datas financeiras = data civil; timestamps técnicos em UTC, exibidos em America/Sao_Paulo.

### Idempotência
- Hash da movimentação inclui identidade da fonte, conta e identificador original do evento quando existir; nunca apenas ativo + data + quantidade + valor.
- Lançamentos manuais têm identidade própria e estável; dados demo têm identidades determinísticas.
- Operações economicamente idênticas podem ser legítimas e distintas.
- Reimportação futura de arquivos sobrepostos não pode duplicar só porque o hash do arquivo mudou.
- Sem identificação suficiente na fonte: pendência de reconciliação, sem inventar identificadores nem descartar registros.

### Semântica das movimentações (documentar em src/lib/domain)
- Compra/venda: negociação interna (fluxo nenhum).
- Aporte: fluxo externo de entrada. Resgate para fora da carteira: fluxo externo de saída.
- Transferência entre contas da carteira: fluxo interno.
- Provento: rendimento, não aporte.
- Compra de título público ou RDB não é automaticamente aporte externo.
- Documentar quais tipos alteram quantidade, saldo, valor e fluxos externos.

## 7. Consolidação (única metodologia)
### Posição numa data de referência (regra explícita)
- Ativos de mercado (acao, fii, etf, bdr, cripto): quantidade = movimentações até a data. Avaliação = quantidade × preço da fonte de maior prioridade, mais recente até a data. Snapshots desses ativos servem apenas para sinalizar divergência.
- Renda fixa (tesouro, cdb, rdb, lci, lca): valor = saldo_informado do snapshot mais recente até a data. Antes do primeiro snapshot = "sem avaliação", nunca zero. Movimentações de RF registram fluxos, mas não recalculam saldo nesta fase.
- Saldo em conta (classe caixa): posição derivada por conta, calculada pelo efeito financeiro das movimentações até a data (aportes − compras + vendas + proventos − taxas − resgates; transferências de caixa entre contas são fluxo interno). Sem tabela nova. Saldo calculado negativo = "sem avaliação" e sinalizado (esperado quando a fonte não traz depósitos, como a B3). Regras de efeito por tipo na seção 14, decisão 2.
- A mesma quantidade nunca é contada pela movimentação e pelo snapshot ao mesmo tempo.
- Diferenciar posição zerada, desconhecida e sem avaliação. Ausência de informação NUNCA vira zero.
- Não criar movimentações fictícias para justificar posições; não reconstruir saldos históricos a partir do saldo atual; não preencher lacunas com valores inventados.
- Divergências são sinalizadas; reconciliação completa fica no backlog. Regra a revalidar após análise dos arquivos reais da B3.

### Regras temporais e preços
- Avaliação histórica nunca usa movimentações, snapshots ou preços posteriores à data de referência.
- Prioridade de fontes de preço definida numa única regra em src/lib/domain; fontes diferentes nunca se misturam no mesmo cálculo. Nesta fase só existe "simulado".
- Desatualizado: preço de mercado com mais de 7 dias corridos antes da data de referência; saldo de renda fixa com mais de 45 dias. Sinalizado na interface, nunca apresentado como atual.
- Data de referência padrão: carteira pessoal = hoje (America/Sao_Paulo); carteira demo = data âncora fixa do demo.
- Todo valor exibe data de referência e fonte; patrimônio parcial é indicado.
- Saldo em conta entra no patrimônio como posição derivada das movimentações (o histórico de movimentações é a informação explícita). Substitui a regra anterior "saldo livre em conta não entra no patrimônio sem informação explícita".

### Variação patrimonial
- Em reais: patrimônio final − inicial do período. Percentual: diferença ÷ inicial, só quando o inicial for conhecido e > 0; senão, "indisponível".
- Parcialidade de avaliação nas pontas do período é sinalizada.
- Nunca apresentada como rentabilidade.

### Alocação
- Denominador = patrimônio efetivamente avaliado em BRL; posições sem avaliação ficam fora, sem virar zero, e a interface indica que a alocação cobre só a parcela avaliada.
- Soma = 100% com tolerância documentada de 0,0001 ponto percentual para divisões não exatas; nunca alterar valores para forçar a soma.
- Carteira vazia: estado vazio, sem divisão por zero.

## 8. Conectores
- Interface: validateConfig(), getCapabilities(), sync() e importFile() quando aplicável. Resultado: movimentações normalizadas, posições observadas, referências de origem, avisos, erros, metadados. Conector NÃO calcula patrimônio. Registry central.

### Demo — FUNCIONAL, determinístico, no portfolio demo
- Rico (ações, FIIs, ETFs, BDRs); Tesouro (Selic, IPCA+, prefixado, custodiado na Rico); Nubank (RDBs); Mercado Bitcoin (cripto).
- 24 meses terminando numa data âncora FIXA definida no código (nunca "hoje"), gerados com semente fixa, com compras, vendas, aportes, resgates, proventos, ao menos uma transferência interna, preços diários dos ativos de mercado e snapshots mensais de saldo da renda fixa. Tudo financeiramente coerente: o saldo em conta de cada conta nunca fica negativo, e há snapshot de renda fixa também nas datas de movimentação de RF, para o gráfico não ter quedas falsas.
- Idempotência por construção: o seed apaga e recria todo o portfolio demo numa única transação, sem tocar no pessoal.
- As telas usam as funções de domínio sobre os dados do banco; nada de respostas financeiras mockadas para alimentar gráficos.

### Manual — FUNCIONAL, no portfolio pessoal
- Criar, editar e excluir contas, aplicações e movimentações.
- Fluxo de saldo para renda fixa (uso inicial: RDB Nubank):
  1. cadastrar a aplicação e registrar o aporte inicial;
  2. informar saldo atualizado + data de referência, gravado como snapshot manual;
  3. novas atualizações criam novos snapshots, preservando o histórico;
  4. aportes e resgates reais são registrados como movimentações.
- Atualizar saldo nunca cria aporte, resgate ou provento fictício. Snapshots manuais podem ser corrigidos ou excluídos. Não inventar histórico anterior ao primeiro saldo.
- Não edita dados de outras fontes; não sobrescreve silenciosamente dados de outro conector.

### B3 Import — STUB
- Exibido como "Importação de arquivos B3", nunca como conexão automática.
- Valida extensão .xlsx e tamanho no servidor (limite de 4 MB, abaixo do limite de corpo das Functions da Vercel; mensagem clara se exceder) e lê em memória apenas durante a requisição.
- Registra sync_run com resultado nao_implementado, hash, nome e tamanho.
- NÃO grava o arquivo, NÃO envia a serviços externos, NÃO usa o nome do arquivo em caminhos, NÃO faz parse do Excel, NÃO cria posições nem movimentações.
- Sem Vercel Blob, armazenamento externo ou processamento assíncrono. Limite confirmado em 2026-12-21: https://vercel.com/docs/functions/limitations informa corpo de requisição de até 4,5 MB por padrão; 4 MB fica abaixo.

### Mercado Bitcoin — STUB
Só estrutura e configuração futura; nenhuma requisição externa; não exige credenciais; integração futura somente leitura.

### Nubank
RDB via conector manual; não presumir API.

### Duplicidade
Duplicidade entre fontes diferentes é sinalizada, nunca removida por heurística.

## 9. Telas
- Seletor de carteira (Demo | Pessoal) sempre visível e validado no servidor; banner permanente "Dados de demonstração" quando Demo estiver selecionada. Consultas, ações e exportações respeitam a carteira; escrita manual só na carteira pessoal.
1. Visão geral: patrimônio total; variação patrimonial no mês e em 12 meses, com rótulo "Inclui aportes e resgates. Não representa rentabilidade."; card "Rentabilidade — em breve" sem número; evolução do patrimônio (1M/6M/12M/Tudo); alocação em rosca com dimensão selecionável; maiores posições; data de referência; aviso de patrimônio parcial.
2. Carteira: tabela agrupável e filtrável por natureza, classe, exposição, agrupamento e indexador. Colunas: ativo (nome), classe, instituição, quantidade, preço médio (só quando calculável; não é custo fiscal), preço atual ou valor de referência, valor da posição, % da carteira.
3. Instituições: um card por agrupamento (Rico, Tesouro Direto, Nubank, Mercado Bitcoin), com patrimônio, % da carteira, nº de posições, fontes, última sincronização bem-sucedida e alertas; clique abre a Carteira filtrada, preservando os filtros.
4. Ativo: identificação e classificação, posições por conta/instituição, valor total, gráfico de preço ou saldo histórico, movimentações, fonte e data.
5. Movimentações: extrato unificado com paginação, ordenação, filtros (período, tipo, instituição, ativo) e origem de cada registro. Exportação CSV:
   - todos os registros dos filtros, não só a página;
   - separador ";", vírgula decimal, datas dd/mm/aaaa, UTF-8 com BOM;
   - escape correto de aspas, separadores e quebras de linha;
   - neutralização de fórmulas (=, +, -, @) em campos textuais, sem alterar números legítimos.
6. Conexões: conectores com capacidade, instituições atendidas, último resultado, última tentativa, último sucesso, erro recente, registros processados; ações (importar arquivo, sincronizar, lançar manual) e histórico básico. O que não está implementado é dito claramente; nunca simular sucesso.
- Ação "Excluir dados demo" com confirmação e validação no servidor; nunca afeta o portfolio pessoal.

## 10. Visual
Profissional, original e minimalista, orientado à leitura de dados: hierarquia clara, números grandes e legíveis, cor com moderação, gráficos com legenda e unidade, sem cards redundantes nem decoração sem função. Tema claro (padrão) e escuro. Prioridade desktop, funcional no celular. Estados de carregamento, erro e vazio. Acessibilidade básica. Não usar só verde/vermelho para informação importante. Sem logos oficiais: nome, inicial e cor neutra. Formatação pt-BR (R$ 1.234,56; dd/mm/aaaa).
Diferenciar visualmente: zero confirmado, informação indisponível, não aplicável e desatualizado. Não aplicável pode ser ocultado; ausência que afeta a interpretação financeira é sinalizada.

## 11. Fora de escopo
Importador real da B3, integração real com Mercado Bitcoin, integração com Nubank, preços reais, câmbio real, TWR/MWR, impostos e IR, recomendações, envio de ordens, multiusuário, app nativo, jobs agendados, filas, microserviços, cache distribuído, permissões complexas, precificação automática de renda fixa, reconciliação automática entre fontes, rate limiting persistente. Não antecipar nada do backlog.

## 12. Subtarefas
| Task | Escopo | Ordem |
| --- | --- | --- |
| [001a](001a-scaffold.md) | Scaffold, dependências, lint de dinheiro, scripts, .env.example, README | Primeira, sequencial |
| [001b](001b-banco-dominio.md) | Schema + migrations, domínio puro, helper PGlite | Após 001a; paralela com 001c |
| [001c](001c-autenticacao.md) | Login, sessão, proxy, requireSession, logout, validação de segredos | Após 001a; paralela com 001b |
| [001d](001d-conectores-dados.md) | Conectores, registry, sync_runs, demo + seed, manual, stubs, provedor simulado, queries | Após 001b e 001c |
| [001e](001e-telas-visao-carteira-instituicoes.md) | Layout, navegação, tema, seletor de carteira, Visão geral, Carteira, Instituições | Após 001d |
| [001f](001f-base-telas-restantes.md) | Base das telas restantes, sem telas: decimal sem milhar, rótulos de movimentação, erros de operação, direção do ajuste | Após 001d; paralela com 001e |
| [001g](001g-telas-ativo-movimentacoes.md) | Ativo, Movimentações + CSV | Após 001e e 001f; paralela com 001h, 001i e 001j |
| [001h](001h-tela-conexoes.md) | Conexões + upload B3, sincronização, excluir demo | Após 001e e 001f; paralela com 001g, 001i e 001j |
| [001i](001i-telas-lancamentos.md) | Lançamentos manuais | Após 001e e 001f; paralela com 001g, 001h e 001j |
| [001j](001j-readme.md) | README de acordo com o app | Após 001e; paralela com 001g, 001h e 001i |
| Revisão final | O Claude Code confere a seção 13 inteira na `main` e marca cada critério com a evidência; deploy e README no Windows ficam a validar pelo usuário | Após 001g, 001h, 001i e 001j |

Onde fica o quê (contrato entre subtarefas):
- Funções de cálculo: src/lib/domain/ (001b). Nenhuma outra task recalcula patrimônio.
- Leitura do banco: src/lib/db/queries.ts para o que mais de uma tela usa (001d cria; 001e acrescenta). A partir da 001g, um arquivo por área: src/lib/db/transaction-queries.ts (001g) e src/lib/db/entry-queries.ts (001i). Toda função exportada chama requireSession().
- Escrita no banco: funções em src/lib/connectors/ (001d), recebem `db` e entrada já validada, sem conhecer a sessão.
- Server Actions: em `actions.ts` ao lado da rota que as usa, em src/app/(app)/**/actions.ts (001e, 001h e 001i). Cada uma chama requireSession(), valida a entrada com zod e chama as funções de 001d.
- Telas de lançamento manual: src/app/(app)/lancamentos/** (001i).
- Componentes de uma tela só: na pasta da rota. src/components recebe o que mais de uma tela usa.
- Route Handlers: upload B3 em src/app/(app)/conexoes/b3/upload/route.ts (001h); exportação CSV em src/app/(app)/movimentacoes/exportar/route.ts (001g).

## 13. Critérios de aceite
Revisão final em 2026-12-23, no commit cae8d2b da main. Marcado = conferido.

### Funcionais
- [ ] Deploy na Vercel; sem login, qualquer rota, action ou route handler é bloqueado. _(Pendente: deploy a confirmar pelo usuário; bloqueio sem login conferido.)_
- [x] Seis telas navegáveis; Demo cobre as quatro instituições; Pessoal começa vazia e aceita lançamentos manuais (criar/editar/excluir), incluindo atualização de saldo de RDB.
- [x] Filtros, agrupamentos, tema claro/escuro e exportação CSV funcionando; CSV abre corretamente no Excel pt-BR.
- [x] Estados de conectores corretos; stubs registram nao_implementado e nunca aparecem como sucesso.
- [ ] Navegação Instituições → Carteira preserva os filtros; seletor de carteira respeitado em consultas, ações e exportações. _(Pendente: duas abas abertas: 001l.)_
- [x] Logout retorna à tela de login.
### Financeiros (testes de domínio)
- [x] Soma dos agrupamentos = patrimônio consolidado.
- [x] Alocação soma 100% (tolerância 0,0001 p.p.) quando o universo avaliado é completo e > 0; carteira vazia sem divisão por zero; posições sem avaliação fora do denominador.
- [x] Tesouro em "Tesouro Direto", contado uma única vez, custodiante original preservado.
- [x] Transferência (par com transfer_ref) não altera patrimônio nem fluxos externos.
- [ ] Ausência de dado não vira zero; renda fixa antes do primeiro snapshot = sem avaliação; preço desatualizado sinalizado; patrimônio parcial indicado. _(Pendente: saldo desatualizado na Visão geral: 001l.)_
- [x] Avaliação histórica nunca usa dados posteriores à data de referência.
- [x] Variação percentual indisponível quando o patrimônio inicial é desconhecido ou zero.
- [x] Compras, vendas e transferências produzem quantidades coerentes.
- [x] Atualização de saldo de RDB não gera movimentação.
- [x] Nenhum cálculo financeiro com number/float; nenhum número de rentabilidade na interface.
### Integridade (testes de integração com PGlite)
- [x] Seed 2x não duplica; demo e pessoal isolados; excluir demo preserva o pessoal.
- [x] Preços e ativos do demo nunca afetam a carteira pessoal.
- [x] Duas movimentações legítimas idênticas (mesmo dia, ativo e valor) não são descartadas.
- [x] Impossível criar movimentação ou snapshot com conta/ativo de outra carteira.
- [ ] Edição e exclusão manuais não deixam dados inconsistentes. _(Pendente: troca de moeda da aplicação: 001k.)_
- [x] Upload B3 não grava o arquivo nem cria posições/movimentações.
- [x] db:seed recusa rodar em produção sem --allow-production.
### Segurança
- [x] Sessões ausentes, expiradas ou adulteradas são rejeitadas, inclusive em Server Actions, upload e exportação (teste chamando sem sessão).
- [x] App não inicia com APP_PASSWORD < 20 ou SESSION_SECRET < 32 caracteres.
- [ ] Nenhum segredo enviado ao cliente; páginas privadas sem cache público; erros sem dados sensíveis. _(Pendente: URL do banco malformada no log: 001k.)_
- [x] Exclusão do demo exige confirmação e validação no servidor.
### Engenharia
- [x] CI verde (lint, typecheck, test) sem banco externo: testes de domínio puros + integração em PGlite.
- [x] Lint falha se parseFloat, Number() ou + unário aparecerem em src/lib/domain, src/lib/db, src/lib/connectors ou src/lib/market.
- [x] Sem erros de console nos fluxos principais.
- [x] README validado no Windows.
- [x] Nenhuma credencial ou dado pessoal versionado.
### Acrescentados pelas decisões de 2026-12-21
- [x] Venda não altera o patrimônio no dia (quantidade sai, saldo em conta entra pelo mesmo valor, sem taxas).
- [x] Resgate externo reduz o patrimônio e é fluxo externo; aporte externo aumenta e é fluxo externo.
- [x] Saldo em conta negativo = sem avaliação, sinalizado, patrimônio parcial.
- [x] Saldo em conta do demo nunca negativo em nenhuma data.
- [x] CHECK do banco recusa quantidade com sinal incompatível com o tipo.
- [x] Manual não edita nem exclui conta ou ativo de outra origem.
- [x] create.ts nunca importado por código de cliente (teste).

## 14. Decisões técnicas (aprovadas em 2026-12-21; registradas em docs/decisions.md)
1. **Quantidade com sinal em todas as movimentações**: positivo entra na posição, negativo sai. `valor`, `taxas` e `preco_unitario` são sempre ≥ 0. CHECK no banco:
   - compra: quantidade nula ou > 0 (nula só em renda fixa, validado no domínio);
   - venda: quantidade nula ou < 0 (idem);
   - transferencia, evento_corporativo, ajuste_manual: quantidade não nula e ≠ 0;
   - aporte, resgate, provento, taxa: quantidade nula;
   - compra, venda, aporte, resgate, provento, taxa: valor não nulo.
   Transferência de ativo: par com mesmo ativo, saída < 0 e entrada > 0, somando zero. Transferência de caixa (sem ativo): quantidade é o valor em moeda com sinal; o par soma zero.
2. **Saldo em conta (classe caixa)**: posição derivada por (conta, moeda), sem tabela. Efeito de cada movimentação no caixa da conta:

   | tipo | efeito no caixa | fluxo |
   | --- | --- | --- |
   | aporte sem ativo | + valor | externo |
   | aporte com ativo de renda fixa | 0 (entra direto na aplicação) | externo |
   | resgate sem ativo | − valor | externo |
   | resgate com ativo de renda fixa | 0 (sai direto da aplicação) | externo |
   | compra | − (valor + taxas) | nenhum |
   | venda | + (valor − taxas) | nenhum |
   | provento | + valor | nenhum |
   | taxa | − valor | nenhum |
   | transferencia sem ativo | + quantidade (com sinal) | interno |
   | transferencia com ativo, evento_corporativo, ajuste_manual | 0 | interno / nenhum / nenhum |

   Aporte e resgate só aceitam ativo de renda fixa. Saldo negativo → sem avaliação + alerta `caixa_negativo`. Moeda ≠ BRL → não avaliada em BRL. Agrupamento = instituição da conta. Substitui a regra "saldo livre em conta não entra no patrimônio sem informação explícita".
3. **Precisão**: quantidade NUMERIC(38,18); valores monetários e preços NUMERIC(28,10); taxas contratadas, % do indexador e spread NUMERIC(12,6). decimal.js com precisão 50 configurada uma única vez em src/lib/domain/decimal.ts; exibição arredonda com ROUND_HALF_UP.
4. **Isolamento por FK composta**: accounts e assets têm UNIQUE(portfolio_id, id); transactions e position_snapshots referenciam (portfolio_id, account_id) e (portfolio_id, asset_id). O banco recusa conta/ativo de outra carteira.
5. **Dados de referência por migration SQL**: portfolios (demo, pessoal), institutions (4) e connectors (4: id e tipo) — a produção precisa deles e o seed não roda em produção. IDs dessas tabelas são texto estável (`rico`, `tesouro_direto`, `nubank`, `mercado_bitcoin`, `demo`, `manual`, `b3_import`, `pessoal`).
6. **Agrupamento de exibição** = `classe === 'tesouro' ? 'tesouro_direto' : account.institution_id` (caixa usa a instituição da conta). Contas do Tesouro custodiadas na Rico têm institution_id `rico` e custodiante "Rico".
7. **Neon**: transações pelo driver serverless com Pool/WebSocket; driver HTTP opcional, só para leituras. O Codex confere o ciclo de vida do Pool na Vercel na documentação oficial durante a 001b; se divergir disto, para e reporta.
8. **Seleção de carteira** em cookie httpOnly `carteira` (demo | pessoal), validado no servidor. Sem cookie ou inválido: Pessoal se tiver ao menos um registro (conta, ativo, movimentação ou snapshot); senão, Demo.
9. **Proteção do seed**: só roda com `DATABASE_ENV=development` (definido no .env.local, branch dev do Neon) ou com `--allow-production`. Sem a variável, recusa.
10. **Dependências de 001** instaladas todas em 001a (inclui zod e next-themes), para que tasks paralelas não disputem package.json.
11. **Lint de dinheiro** com `no-restricted-globals` (parseFloat, parseInt) + `no-restricted-syntax` (`Number(x)`, `new Number(x)`, `Number.parseFloat/parseInt`, `+x`); `Number.isInteger` e similares continuam permitidos.
12. **create.ts sem server-only** (usado pelo seed) e **client.ts com server-only**. Código de cliente nunca importa src/lib/db/**, src/lib/connectors/** (exceto limits.ts), src/lib/auth/session.ts nem src/lib/auth/env.ts: garantido por teste que varre os arquivos `'use client'` e por `no-restricted-imports` em src/components/**.
13. **Origem de contas e ativos**: accounts.connector_id e assets.connector_id (NOT NULL → connectors). O manual só edita/exclui registros com connector_id = manual.
14. **Capacidade dos conectores** calculada pelo registry em código (depende de env); a tabela connectors guarda só id e tipo.
15. **001b junta schema, tipos e domínio**: exceção à regra de contratos em task própria, justificada porque nenhuma task paralela consome o schema (001c não toca banco).

## 15. Pendências
Nenhuma aberta. Resolvidas em 2026-12-21: proteção do seed (14.9), caixa (14.2), origem de contas/ativos (14.13), capacidade dos conectores (14.14), carteira padrão (14.8), Neon (14.7 — conferência do Pool na 001b).
Confirmado em 2026-12-21: Vercel aceita corpo de até 4,5 MB (limite de 4 MB ok); Next.js 16 usa `proxy.ts` (Node.js, em src/); Server Actions têm limite padrão de 1 MB, por isso upload é Route Handler.

