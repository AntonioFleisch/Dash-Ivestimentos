# 001e — Telas: layout, seletor de carteira, Visão geral, Carteira, Instituições

## Objetivo
Entregar a casca navegável do app (layout, navegação, tema claro/escuro, seletor de carteira, banner do demo, botão Sair) e as telas Visão geral, Carteira e Instituições, alimentadas pelas funções de domínio sobre os dados do banco.

## Contexto e decisões relevantes
- Spec-mãe: docs/tasks/001-esqueleto-dashboard.md, seções 7, 9 (itens 1–3 e seletor), 10, 12 e 14 (decisão 8: seleção de carteira em cookie).
- docs/decisions.md: rentabilidade adiada — nenhum número de rentabilidade na interface; tesouro exibido como "Tesouro Direto"; carteiras demo e pessoal nunca somadas; avaliações calculadas em src/lib/domain.
- Consome de 001b: `valuePortfolio`, `patrimonySeries`, `allocate`, `patrimonyVariation`, `displayGroup`, `formatBRL`, `formatDate`, `formatPercent`, `formatQuantity`, tipos. Nenhum cálculo financeiro fora de src/lib/domain; o client nunca recalcula patrimônio.
- Consome de 001c: `requireSession()`, `logout` (src/lib/auth/actions.ts).
- Consome de 001d: `getPortfolioDataset`, `listInstitutions`, `getConnectorOverview` (src/lib/db/queries.ts), `getDb`, `parsePortfolioId`, `defaultReferenceDate` (src/lib/portfolio.ts), `CONNECTORS`.
- Datas de referência: demo = `DEMO_ANCHOR_DATE` (2026-11-30); pessoal = hoje em America/Sao_Paulo.
- Os componentes do shadcn (estilo `base-nova`) importam `@base-ui/react`, que não está no projeto e que o CLI não instala. Conferido em 2026-12-22 com o shadcn 4.24.1: com `@base-ui/react` 1.10.0, os componentes gerados compilam e passam no lint.

## Guias a ler antes de começar
- docs/agents/dominio.md
- docs/agents/seguranca.md
- docs/agents/convencoes.md

## Arquivos permitidos
- src/app/layout.tsx (alterar — tema, fonte, `lang="pt-BR"`)
- src/app/globals.css (alterar — tokens de cor claro/escuro)
- src/app/page.tsx (excluir — a rota / passa a ser src/app/(app)/page.tsx)
- src/app/(app)/layout.tsx (criar)
- src/app/(app)/actions.ts (criar — `selectPortfolio`)
- src/app/(app)/page.tsx (criar — Visão geral)
- src/app/(app)/loading.tsx, src/app/(app)/error.tsx (criar)
- src/app/error.tsx (criar — mesma mensagem, para falhas fora da página: layout, seletor de carteira, sessão expirada)
- next.config.ts (alterar — só `agentRules: false` e `experimental: { agentUpgrade: false }`)
- src/app/(app)/carteira/page.tsx (criar)
- src/app/(app)/instituicoes/page.tsx (criar)
- src/lib/portfolio-selection.ts (criar)
- src/lib/domain/filters.ts (criar)
- src/lib/domain/series.ts (criar)
- src/lib/db/queries.ts (alterar — acrescentar `portfolioHasData` e outras funções, se precisar)
- src/components/** (criar — exceto src/components/ui, ver abaixo)
- src/components/ui/** (criar via `pnpm dlx shadcn@latest add <componente>`; não editar à mão além do gerado)
- package.json e pnpm-lock.yaml (alterar: só adicionar `@base-ui/react`)
- tests/app/** (criar)
- tests/domain/filters.test.ts, tests/domain/series.test.ts (criar)

## Contrato

### Rotas
| Rota | Arquivo | Conteúdo |
| --- | --- | --- |
| `/` | src/app/(app)/page.tsx | Visão geral |
| `/carteira` | src/app/(app)/carteira/page.tsx | Carteira |
| `/instituicoes` | src/app/(app)/instituicoes/page.tsx | Instituições |
Links da navegação para `/ativos/[id]`, `/movimentacoes`, `/conexoes` e `/lancamentos` já aparecem; as páginas são criadas em 001g, 001h e 001i (até lá, 404 é aceitável).

### Seleção de carteira — src/lib/portfolio-selection.ts (`import 'server-only'`)
```ts
export const PORTFOLIO_COOKIE = 'carteira';
export async function getSelectedPortfolio(): Promise<PortfolioId>; // cookie válido → ele; ausente ou inválido → 'pessoal' se portfolioHasData(db, 'pessoal'), senão 'demo'
```
`src/app/(app)/actions.ts`:
```ts
export async function selectPortfolio(formData: FormData): Promise<void>; // requireSession(); parsePortfolioId; inválido → erro sem alterar cookie; grava cookie httpOnly, sameSite lax, secure em produção, path '/'; revalidatePath('/', 'layout')
```
Nova query em src/lib/db/queries.ts (começa com `await requireSession()`): `portfolioHasData(db, p): Promise<boolean>` — true se a carteira tiver ao menos uma conta, ativo, movimentação ou snapshot.

Toda página e (em 001g, 001h e 001i) toda action/route lê a carteira com `getSelectedPortfolio()` no servidor; nunca confia em parâmetro do cliente para escolher a carteira.

### Layout — src/app/(app)/layout.tsx
- Chama `requireSession()`.
- Navegação: Visão geral, Carteira, Instituições, Movimentações, Conexões, Lançamentos (este só habilitado na carteira pessoal).
- Seletor Demo | Pessoal sempre visível (form com `selectPortfolio`).
- Banner permanente "Dados de demonstração" quando a carteira é demo (texto + ícone, não só cor).
- Botão "Sair" (form com `logout`).
- Alternância de tema claro (padrão) / escuro com `next-themes`.
- Navegação entre Carteira e Instituições preserva os parâmetros de filtro da URL.

### Funções puras novas
`src/lib/domain/filters.ts`:
```ts
export interface PositionFilters { natureza?: Natureza[]; classe?: Classe[]; exposicao?: Exposicao[]; agrupamento?: InstitutionId[]; indexador?: (Indexador | 'nao_aplicavel')[] }
export function parseFilters(searchParams: Record<string, string | string[] | undefined>): PositionFilters; // ignora valores desconhecidos
export function filtersToSearchParams(f: PositionFilters): URLSearchParams; // valores múltiplos separados por vírgula
export function applyFilters(v: PortfolioValuation, f: PositionFilters): PortfolioValuation; // usa posicao.classificacao (caixa = classe 'caixa'); recalcula patrimonio/parcial/porAgrupamento a partir das posições filtradas, usando as mesmas regras de valuation
```
`src/lib/domain/series.ts`:
```ts
export type SeriesRange = '1M' | '6M' | '12M' | 'TUDO';
export function seriesDates(range: SeriesRange, refDate: IsoDate, firstDataDate: IsoDate | null): IsoDate[]; // 1M: diário; demais: último dia de cada mês + refDate; nunca antes de firstDataDate
export function firstDataDate(ds: PortfolioDataset): IsoDate | null; // menor data entre movimentações e snapshots
export function variationBetween(ds: PortfolioDataset, start: IsoDate, end: IsoDate): ReturnType<typeof patrimonyVariation>; // start < firstDataDate → início desconhecido (null), nunca zero
```
Variação "no mês": de `endOfMonth(mês anterior)` até refDate. "Em 12 meses": de `addMonths(refDate, -12)` até refDate.

### Telas
**Visão geral**
- Patrimônio total (número grande), data de referência e fontes ("Preços: simulado · Renda fixa: saldos informados · Saldo em conta: calculado pelas movimentações"; na Pessoal, a primeira parte é "Preços de mercado: ainda sem fonte"), aviso de patrimônio parcial quando `parcial` (quantas posições sem avaliação).
- Variação patrimonial no mês e em 12 meses (R$ e %), com o rótulo literal "Inclui aportes e resgates. Não representa rentabilidade." Percentual indisponível mostra "Indisponível" com explicação curta. Sinal indicado por texto/ícone (+/−), não só cor.
- Data em que há posições e nenhuma tem valor: patrimônio desconhecido, nunca zero. A variação mostra "Indisponível" com o motivo certo, sem "R$ 0,00", e o gráfico não desenha linha nem marcador nessa data.
- Card "Rentabilidade — em breve", sem número.
- Evolução do patrimônio (Recharts, linha/área) com seletor 1M/6M/12M/Tudo (search param `periodo`), eixo em R$, tooltip formatado em pt-BR, pontos parciais marcados.
- Alocação em rosca com seletor de dimensão (natureza, classe, exposição, agrupamento, indexador; search param `alocacao`), legenda com % e valor; nota "Considera só a parcela avaliada" quando `coberturaParcial`. Fatias e legenda na mesma ordem, da maior para a menor.
- Maiores posições: top 5 por valor (nome, agrupamento, valor, % da carteira), link para /ativos/[id].
- Estado vazio (carteira pessoal sem dados): mensagem e link para Lançamentos.

**Carteira**
- Filtros: natureza, classe, exposição, agrupamento, indexador (search params; combináveis). Agrupar por qualquer uma das dimensões (search param `agrupar`), com subtotal por grupo.
- Posições de caixa aparecem como linhas "Saldo em conta — <conta>" (classe Caixa, sem link, quantidade e preço não aplicáveis); caixa negativo mostra "Sem avaliação" com o alerta "Saldo calculado negativo — faltam movimentações de depósito".
- Ordem fixa, que não depende da ordem do banco: grupos e linhas do maior valor para o menor, sem avaliação no fim; empate entre grupos pela ordem de `filterValues`, entre linhas por nome (pt-BR) e depois por conta.
- O mesmo ativo em mais de uma conta mostra a descrição da conta em texto secundário (aqui e em Maiores posições); sem isso, as linhas ficam idênticas.
- Colunas: Ativo (nome, link), Classe, Instituição (agrupamento de exibição; custodiante em texto secundário quando diferente), Quantidade, Preço médio ("—" quando não calculável, com dica "Não é custo fiscal"; o texto de apoio é "Não calculável" em ativo de mercado e "Não aplicável" em renda fixa e caixa), Preço atual ou valor de referência (com data), Valor da posição, % da carteira (sobre a base avaliada).
- Estados por célula: zero confirmado ("R$ 0,00"); sem avaliação ("Sem avaliação"); não aplicável (vazio discreto); desatualizado (valor + selo "Desatualizado · dd/mm/aaaa" com ícone).
- Alertas da posição (divergência, quantidade negativa) visíveis na linha.

**Instituições**
- Um card por agrupamento (Rico, Tesouro Direto, Nubank, Mercado Bitcoin), sempre os quatro, mesmo vazios: inicial + nome + cor neutra da instituição (sem logos), patrimônio, % da carteira, nº de posições, fontes (conectores que alimentam o agrupamento, via registry), última sincronização bem-sucedida (via `getConnectorOverview`; "Nunca" quando não houver; stubs nunca contam) e alertas (posições sem avaliação ou desatualizadas).
- Clique abre `/carteira?agrupamento=<id>` preservando os demais filtros da URL atual.

### Visual
- Minimalista e orientado a dados: números grandes com `tabular-nums`, hierarquia clara, cor com moderação, gráficos com legenda e unidade, sem cards decorativos.
- Paleta categórica neutra e consistente entre claro e escuro, sem cores de marca; contraste AA.
- Desktop primeiro; funcional em 375 px (tabela com rolagem horizontal).
- Componentes do shadcn: adicionar antes a dependência `@base-ui/react` na versão exata `1.10.0`.
- Gráficos: Recharts direto, na versão que já está no projeto. Não adicionar o componente `chart` do shadcn: ele troca o recharts 3.11.3 pelo 3.8.0.
- `loading.tsx` com esqueletos; `error.tsx` com mensagem genérica, sem detalhes do erro. O botão "Tentar novamente" usa `retry`, que busca os dados de novo; `reset` só redesenha o erro.
- Cores da alocação, nesta ordem (contraste ≥ 3:1 nos dois temas; as 5 primeiras se distinguem entre si também para daltônicos): #27a095, #b35345, #1a74b4, #a38b10, #9781d8, #469266, #8e609c, #5c7b16, #b875be, #9f7014, #278fcb, #b05b77.
- Os seletores de dimensão mostram a escolha na hora, sem esperar a navegação.
- Conversão para `number` só dentro de componentes de gráfico, só para desenho; rótulos e tooltips usam as funções de format.ts sobre a string original.

### Dados e cache
- Páginas são Server Components dinâmicos (usam cookies). Sem `force-static`, sem `unstable_cache`/`use cache` com dados financeiros.
- Client Components recebem só strings já formatadas e strings decimais; nunca o dataset inteiro.

## Fora de escopo
- Páginas Ativo, Movimentações, Conexões, Lançamentos, upload, CSV, exclusão do demo (001g, 001h e 001i).
- Qualquer cálculo financeiro fora de src/lib/domain.
- Rentabilidade, câmbio, preços reais.
- Alterar schema, migrations, conectores, auth ou package.json (exceto adicionar `@base-ui/react`).

## Critérios de aceite
- [ ] Sem sessão, `/`, `/carteira`, `/instituicoes` redirecionam para /login; `selectPortfolio` sem sessão não altera o cookie.
- [ ] Seletor alterna Demo/Pessoal; banner aparece só no Demo; sem cookie (ou inválido): Pessoal se tiver ao menos um registro, senão Demo.
- [ ] Visão geral do demo na âncora: patrimônio = soma das quatro cards de Instituições = total da Carteira sem filtros.
- [ ] Nenhum número de rentabilidade; rótulo da variação presente literalmente.
- [ ] Filtros combináveis; Instituições → Carteira mantém os filtros; Carteira ↔ Instituições pela navegação mantém os filtros.
- [ ] Carteira pessoal vazia mostra estados vazios, sem erro e sem divisão por zero.
- [ ] Tema claro/escuro funciona e persiste; sem erros no console nos fluxos principais (descrever verificação manual no PR).
- [ ] Estados zero / sem avaliação / não aplicável / desatualizado visualmente distintos e com texto, não só cor.
- [ ] Quando o banco volta, "Tentar novamente" recupera a tela sem recarregar a página; falha fora da página mostra a mesma mensagem em português.
- [ ] Carteira só com posições sem avaliação não mostra "R$ 0,00" na variação nem no gráfico.
- [ ] Salvar um registro sem mudar nada não altera a ordem de grupos, linhas e fatias.
- [ ] `pnpm dev` não altera o AGENTS.md.
- [ ] Em package.json, só `@base-ui/react` foi adicionada; o recharts continua em 3.11.3.
- [ ] `pnpm lint; pnpm typecheck; pnpm test; pnpm build` passam.

## Testes obrigatórios
- tests/domain/filters.test.ts: parse/serialize ida e volta; valores desconhecidos ignorados; `applyFilters` mantém soma dos agrupamentos = patrimônio filtrado; Tesouro filtrado por `agrupamento=tesouro_direto`; `classe=caixa` retorna só as posições de saldo em conta; posições em outra ordem na entrada dão os mesmos grupos, linhas e fatias, na mesma ordem.
- tests/domain/series.test.ts: datas de 1M diárias; 6M com fins de mês + refDate; nunca antes da primeira data; `variationBetween` com início antes dos dados → percentual null; data com posições e nenhuma avaliada → diferença e percentual null, e ponto do gráfico sem valor.
- tests/app/select-portfolio.test.ts: sem sessão (mock de requireSession rejeitando) → rejeita e não grava cookie; valor inválido → não grava; válido → grava com atributos corretos.
- tests/app/portfolio-selection.test.ts (PGlite + mocks de cookies e requireSession): cookie válido → ele; cookie ausente/inválido com pessoal vazia → 'demo'; com uma conta na pessoal → 'pessoal'.
- tests/app/consistency.test.ts (PGlite + seed demo via `replaceDemoPortfolio`): patrimônio da Visão geral = soma de `porAgrupamento` = soma das linhas da Carteira, usando as mesmas funções que as páginas usam.

## Paralelismo
Sequencial após: 001d
