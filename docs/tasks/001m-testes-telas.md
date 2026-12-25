# 001m — Testes das telas

## Objetivo
Cobrir com testes os erros de tela que hoje passariam sem ninguém notar, antes de a spec 002 mexer nessas telas.

## Contexto e decisões relevantes
- Na revisão das tasks 001g, 001h e 001i, 14 erros colocados de propósito no código passaram pela suíte. O código da main está certo; faltam os testes.
- Specs das telas: 001g, 001h e 001i.
- Depois desta task, a 002d (B3) e a 002e (Mercado Bitcoin) mudam ao mesmo tempo os testes do próprio conector, que hoje estão juntos em tests/connectors/stubs.test.ts. A divisão desse arquivo é feita aqui.

## Guias a ler antes de começar
- docs/agents/dominio.md
- docs/agents/seguranca.md
- docs/agents/convencoes.md

## Arquivos permitidos
- tests/app/asset-transactions-screens.test.ts (criar)
- tests/app/connections-screens.test.ts (criar)
- tests/app/entries-screens.test.ts (criar)
- tests/app/upload-route.test.ts (alterar — só os testes de disco e de log)
- tests/connectors/stubs.test.ts (remover — dividido nos três abaixo)
- tests/connectors/b3-import.test.ts, mercado-bitcoin.test.ts e sync-runs.test.ts (criar)

Nenhum arquivo de src/ muda no PR.

## Contrato
Cada linha é um erro que algum teste precisa acusar. "Como provocar" serve para conferir o teste, e o código é restaurado em seguida.

| # | Erro | Como provocar |
| --- | --- | --- |
| 1 | Gráfico de ativo em USD com eixo ou dica em "R$" | formatar sempre em BRL em ativos/[id]/history-chart.tsx |
| 2 | Quantidade de transferência de ativo mostrada como dinheiro em Movimentações | tratar toda transferência como caixa |
| 3 | `?pagina=abc` derruba a página | retirar a checagem de número inteiro |
| 4 | Página de ativo da demo usa a data de hoje, e não "Referência em 30/11/2026" | trocar `defaultReferenceDate` pela data atual |
| 5 | Dois saldos de conectores diferentes na mesma data: gráfico difere da avaliação | usar o primeiro saldo lido do dia |
| 6 | Upload registra o nome do arquivo com `console.info` (ou `debug`) | acrescentar a chamada na rota |
| 7 | Upload grava em disco por `node:fs/promises` | gravar com `writeFile` importado de `node:fs/promises` em b3-import.ts, numa pasta temporária |
| 8 | Bloco Demo de Conexões mostra o estado da carteira selecionada | trocar a carteira usada no bloco |
| 9 | Bloco Manual de Conexões mostra resultado ou "Nunca" | exibir as datas no bloco |
| 10 | Envio de arquivo sem `redirect: "manual"` | retirar a opção do `fetch` |
| 11 | Saldo de aplicação em USD aparece em reais na lista | trocar a moeda por BRL em entry-lists.tsx |
| 12 | Campo oculto `moeda` do formulário sempre BRL | fixar o valor em movement-forms.tsx |
| 13 | Preço unitário e taxas oferecidos em provento | exibir os campos em todos os tipos |
| 14 | Lançamentos mostra dados pessoais com a Demo selecionada | retirar a checagem em entries.tsx |

Como testar sem navegador:
- Páginas: `prerender` com PGlite, no padrão de tests/app/transaction-pages.test.ts. Componentes que usam `next/navigation` precisam de mock.
- Gráfico (1): o Recharts não desenha no servidor. Chamar o componente como função e conferir os formatadores do eixo e da dica.
- Formulário de movimentação (12 e 13): `prerender` com valores iniciais de edição, que definem tipo e aplicação.
- Envio (10): se não houver como disparar o `submit` sem dependência nova, conferir pelo código-fonte de conexoes/forms.tsx, como tests/lint faz com imports.
- Disco (7): `vi.spyOn` no objeto `fs` não alcança o import nomeado. Chamar `syncBuiltinESMExports()` de `node:module` depois de criar e depois de restaurar os espiões, incluindo os de `fs.promises`.

### Divisão de stubs.test.ts
| Arquivo | Testes que recebe |
| --- | --- |
| b3-import.test.ts | capacidade e instituições da B3; recusa por extensão; limite pelos bytes reais; metadados e disco (erro 7) |
| mercado-bitcoin.test.ts | `validateConfig`; capacidade igual com e sem credenciais; nenhuma consulta à rede |
| sync-runs.test.ts | registry alinhado às FKs; capacidades de Demo e Manual; estados e falhas das execuções |

Os testes só mudam de arquivo; o de disco é o único que muda de conteúdo. Em sync-runs.test.ts, simular todas as execuções com `vi.spyOn` no conector (`emptyResult()` na que hoje usa o stub), para o teste não depender do que o Mercado Bitcoin faz.

## Fora de escopo
- Corrigir código de produção. Se um teste revelar defeito na main, pare e reporte.
- Dependências novas (jsdom, Testing Library).
- Os testes da Visão geral, de Instituições e dos formulários desabilitados, que são da 001l.
- Conferir atributos `disabled` dos formulários ou o texto exato da janela de exclusão, que a 001l altera.

## Critérios de aceite
- [ ] Os 14 erros provocados fazem ao menos um teste falhar. O PR traz a tabela com o nome do teste de cada um.
- [ ] Todos os testes passam no código sem alterações.
- [ ] Toda verificação de stubs.test.ts está em um dos três arquivos novos. O PR diz onde ficou cada teste.
- [ ] `git diff --stat origin/main` só lista arquivos de tests/.
- [ ] Nenhum dado real; nomes e valores fictícios.
- [ ] `pnpm lint; pnpm typecheck; pnpm test` passam.

## Testes obrigatórios
- Os da tabela.

## Paralelismo
Pode rodar em paralelo com: 001k, 001l e 002a / Sequencial após: 001g, 001h, 001i e 001j (já na main).
Cada sessão trabalha na própria pasta (git worktree a partir de `origin/main`). Não precisa de `.env.local`, banco, migrations nem seed.
