# 001k — Ajustes de dados: moeda, posição encerrada e URL do banco

## Objetivo
Corrigir três defeitos achados na revisão final da spec 001: troca de moeda de aplicação com lançamentos, aplicação "Outros" que nunca sai da carteira e senha do banco no log.

## Contexto e decisões relevantes
- docs/decisions.md: "Movimentação com aplicação usa a moeda da aplicação"; "A classe de um ativo com lançamentos não pode ser alterada"; e as decisões de 2026-12-23.
- **Moeda:** `updateAsset` só protege a classe. Hoje dá para comprar 10 cotas por USD 1.000, trocar a aplicação para BRL e ver "Preço médio R$ 100,00", que são dólares.
- **Outros:** depois de vender tudo, a aplicação continua como "Sem avaliação" e o patrimônio fica "parcial" para sempre.
- **URL:** com `DATABASE_URL` malformada (aspas, prefixo `psql`, `#` na senha), o driver lança um erro que contém a URL inteira, e o Next o grava no log, com a senha.

## Guias a ler antes de começar
- docs/agents/dominio.md
- docs/agents/banco.md
- docs/agents/seguranca.md
- docs/agents/convencoes.md

## Arquivos permitidos
- src/lib/connectors/manual.ts (alterar)
- src/lib/domain/valuation.ts (alterar)
- src/lib/db/create.ts (alterar)
- tests/connectors/manual.test.ts (alterar — só acrescentar testes)
- tests/domain/valuation.test.ts (alterar — só acrescentar testes)
- tests/db/client.test.ts (alterar — só acrescentar testes)
- tests/db/queries.test.ts (alterar — só acrescentar testes)

## Contrato

### manual.ts
- `updateAsset` também recusa mudar a `moeda` quando a aplicação tem movimentação, saldo ou preço, de qualquer conector: "Exclua antes os lançamentos desta aplicação para mudar a moeda." A mensagem da classe não muda e vem primeiro se as duas mudarem. Sem lançamentos, as duas continuam editáveis.
- `createTransaction` e `updateTransaction`: com aplicação, a moeda gravada é a da aplicação, qualquer que seja a recebida. Sem aplicação, vale a recebida. Motivo: uma aba aberta antes da troca de moeda enviaria a antiga.

### valuation.ts
- Aplicação que não é de mercado nem de renda fixa (classe `outros`): se a conta tem ao menos uma movimentação dela com quantidade, até a data de referência, e a soma das quantidades é zero, a posição é `zerada` e sai da lista, como nas classes de mercado. Usar `marketQuantity`.
- Nos demais casos continua `sem_avaliacao`: quantidade diferente de zero, só movimentações sem quantidade (ex.: provento) ou só saldo informado.

### create.ts
- `createDb` valida a URL antes de criar o `Pool`: começa com `postgres://` ou `postgresql://` e passa em `URL.canParse`. Senão, lança `new Error("DATABASE_URL inválida")`, sem o valor e sem `cause`. Fica em `createDb`, e não em `getDb`, para valer também no seed.

## Fora de escopo
- Mudar `averageCost`, schema ou migrations.
- Qualquer tela (001l) e os testes de tela (001m).

## Critérios de aceite
- [ ] Aplicação em USD com compra: mudar para BRL é recusado e nada muda no banco; mudar só o nome funciona.
- [ ] Aplicação sem lançamentos troca de moeda normalmente.
- [ ] Movimentação enviada em BRL para aplicação em USD é gravada em USD.
- [ ] "Outros" comprada e vendida por inteiro some na data da venda e deixa de tornar o patrimônio parcial; na véspera, ainda aparece.
- [ ] URL malformada nunca aparece na mensagem, em `cause` nem em outra propriedade do erro.
- [ ] Nenhum teste existente foi alterado.
- [ ] `pnpm lint; pnpm typecheck; pnpm test` passam.

## Testes obrigatórios
- Os cinco primeiros critérios acima. Na URL, usar senha fictícia e testar: aspas simples em volta, `psql '...'`, `#` na senha, `https://` e texto vazio.
- "Outros": venda parcial e aplicação só com provento continuam sem avaliação.
- Saldo futuro (valuation.test.ts): RDB sem movimentação, com o primeiro saldo no dia seguinte. Na véspera, a posição não aparece e `parcial` é `false`. O código já está certo; falta o teste.
- Transação de banco (o código já está certo; falta o teste). Criar um trigger no PGlite que lança erro, conferir que o banco ficou idêntico e remover o trigger no fim:
  - em manual.test.ts, erro na segunda perna ao editar uma transferência (disparar em `NEW.quantidade > 0`, porque a saída é gravada primeiro);
  - em queries.test.ts, erro na inserção de preços ao recriar a carteira demo.
- Para cada um dos três últimos testes, conferir que ele falha quando se retira o corte por data ou o `db.transaction`, e restaurar o código em seguida. Descrever no PR.

## Paralelismo
Pode rodar em paralelo com: 001l e 001m / Sequencial após: 001g, 001h, 001i e 001j (já na main).
Cada sessão trabalha na própria pasta (git worktree a partir de `origin/main`). Não rode migrations nem seed.
