# 002 — Dados reais: B3, Mercado Bitcoin e preços

Spec-mãe: decisões, fatos das fontes, regras e ordem. Cada subtarefa (002a, 002b, …) tem arquivo próprio, com o contrato completo.

## 1. Objetivo
Trocar os conectores vazios por dados reais: importar os extratos da B3, sincronizar o Mercado Bitcoin em modo somente leitura e buscar preços de mercado. O app continua só observando: não envia ordens, não movimenta dinheiro e não guarda senha de instituição.

## 2. Decisões do usuário (2026-12-25)
1. **Dinheiro parado na Rico.** Contas importadas da B3 não acompanham saldo em conta, porque os extratos não informam depósitos nem saques. Consequência: ao vender, o patrimônio cai pelo valor da venda até o dinheiro ser reinvestido.
2. **Preço de ações, FIIs, ETFs e BDRs.** O preço do arquivo de Posição da B3, se ele trouxer, mais a cotação do dia pela brapi, no plano gratuito. O gráfico do passado usa as Posições de fim de mês que o usuário importar.
3. **Tesouro Direto.** Quantidade × preço oficial do dia (`PU Base Manha`). O saldo informado vale quando é mais recente que o preço, ou quando falta preço ou quantidade.

As decisões técnicas estão em docs/decisions.md, na mesma data.

## 3. Fatos confirmados nas fontes (de 2026-12-23 a 2026-12-25)

### B3, Área do Investidor
- Posição e Movimentação ficam em Menu → Extratos. O botão Filtrar escolhe datas, e o ícone de download gera Excel. A Posição aceita data passada. Fonte: [material da B3 de 2022](https://b3.com.br/data/files/15/64/1A/AD/CDD8F710C3D7B7F7AC094EA8/Material_IR22_Area_logada_v4.pdf); os nomes podem ter mudado.
- Os dados começam em 01/11/2019 e refletem o fechamento do dia anterior. Renda fixa registrada só aparece se a instituição tiver o selo Cetip Certifica. Fonte: [material da B3 de 2021](https://www.b3.com.br/data/files/99/00/1E/5D/6C39F71026F0F8F7AC094EA8/Material%20Webinar.pdf).
- Nenhum material lido menciona depósitos e saques na corretora, nem documenta colunas ou tipos de movimentação.

### B3, cotações históricas
- A [página das cotações históricas](https://www.b3.com.br/pt_br/market-data-e-indices/servicos-de-dados/market-data/historico/mercado-a-vista/cotacoes-historicas/) proíbe a coleta automatizada, "para quaisquer finalidades". O app não baixa cotações do site da B3.

### brapi.dev
- [Cotação](https://brapi.dev/docs/acoes/cotacao.mdx): `GET https://brapi.dev/api/v2/stocks/quote?symbols=PETR4`, com `Authorization: Bearer <chave>`. Cobre ações, FIIs, BDRs, ETFs, units e índices.
- [Plano gratuito](https://brapi.dev/pricing): 1.000 requisições por mês, um ativo por requisição, uma requisição por vez, atraso de pelo menos 15 minutos, sem cripto.
- Ticker antigo volta trocado pelo atual, com `changed: true`, e a proporção entre os dois pode ser outra.
- Ticker desconhecido fica fora de `results`; se nenhum tem cotação, a resposta é 404. [Erros](https://brapi.dev/docs/troubleshooting.mdx): 401 (chave ausente ou inválida), 403 (plano), 429 (limite), 500 e 503.
- No [histórico](https://brapi.dev/docs/acoes/historico.mdx), o fechamento "pode vir ajustado" por proventos e desdobramentos. Preço ajustado × quantidade da época dá valor errado: usar só a cotação do dia.
- A brapi fica sabendo quais tickers são consultados. Quantidades e valores nunca são enviados.

### Tesouro Transparente
- [Preços e taxas do Tesouro Direto](https://www.tesourotransparente.gov.br/ckan/dataset/taxas-dos-titulos-ofertados-pelo-tesouro-direto): dados abertos (licença ODbL), atualização diária, sem chave, de 31/12/2004 em diante.
- `PU Base Manha` é o preço que "valoriza os títulos para marcar a mercado", segundo os metadados oficiais.
- Arquivo inteiro conferido: 14,8 MB e 180.160 linhas, sempre do mais recente para o mais antigo, sem repetição de título, vencimento e data. São cerca de 4,6 KB por dia e 1,2 MB por ano.
- O servidor não respeita o fim do `Range` e manda o resto do arquivo. Para ler só o começo, o app interrompe o download.
- Em Educa+ e Renda+, o ano do nome não é o ano do vencimento.

### Mercado Bitcoin
- A página da [documentação da API v4](https://api.mercadobitcoin.net/api/v4/docs) recusa leitura por ferramenta (403). Nenhum endpoint, campo ou limite foi confirmado.
- Risco a testar antes de implementar: a API pode recusar também os servidores da Vercel.

## 4. Regras para todas as subtarefas
- Nada de coleta automatizada em site que a proíbe, nem de contornar bloqueio.
- Extratos reais só são lidos na máquina do usuário. Specs, testes e PRs usam dados fictícios com a mesma estrutura.
- O que o conector não reconhece vira aviso na importação. Nada some em silêncio.
- Avisos e erros de conector são textos para a tela: podem citar linha, data, tipo de movimentação e ticker; nunca valor, quantidade, conta, nome ou CPF.
- Reimportar o mesmo arquivo, ou períodos que se cruzam, não duplica nada. Duas movimentações legítimas idênticas são preservadas.
- Testes nunca acessam a rede.

## 5. Subtarefas e ordem

| Rodada | Em paralelo | Começa quando |
| --- | --- | --- |
| 1 | 001k, 001l, 001m e **002a** (contrato: banco e tipos) | esta spec estiver na main |
| 2 | **002b** (avaliação e telas), **002c** (gravação) e **002f** (preços) | as quatro da rodada 1 estiverem na main |
| 2 | **002d** (leitura da B3) e **002e** (Mercado Bitcoin) | idem, e a fonte de cada uma tiver chegado (seção 7) |
| 3 | Revisão final (seção 8), pelo Claude Code | tudo estiver na main |

Tasks da mesma rodada não têm arquivo em comum. Quem é dono do quê na rodada 2:

| Task | Arquivos |
| --- | --- |
| 002b | src/lib/domain (menos dates.ts), src/components, manual.ts e as telas Visão geral, Carteira, Movimentações e Ativo |
| 002c | persist-batch.ts, sync-runs.ts e, em conexoes, actions.ts, forms.tsx e a rota de upload |
| 002d | b3-import.ts, os arquivos novos de leitura, package.json (leitor de .xlsx) e os testes da B3 |
| 002e | mercado-bitcoin.ts, os arquivos novos do cliente e os testes do Mercado Bitcoin |
| 002f | src/lib/market, price-queries.ts, dates.ts, .env.example, README.md e, em conexoes, page.tsx e os arquivos de preços |

A 002d e a 002e só são mescladas depois da 002b e da 002c. Sem elas, a tela diria que a importação deu certo sem gravar nada.

## 6. Fora dos PRs
- **Migration da 002a.** O código novo lê as colunas novas em todas as páginas. Ela precisa estar na branch dev do Neon para o preview funcionar e na branch main **antes do merge**. Como só acrescenta colunas e restrições, o código antigo continua funcionando. Quem aplica é o usuário, ou o Claude Code com autorização para cada branch.
- **Chave da brapi, na 002f.** O usuário cria a chave gratuita e a põe em `BRAPI_TOKEN`, no `.env.local` e na Vercel. Sem ela, só o Tesouro é atualizado.

## 7. Fontes que faltam

### 002d, B3
Falta um arquivo de Posição e um de Movimentação, exportados pelo usuário e guardados fora do projeto. Pontos a resolver com eles na mão:
- planilhas, colunas, formatos e tipos de movimentação;
- se a Posição traz a data de referência. Se não trouxer, o formulário de envio ganha um campo de data, e a 002d passa a esperar a 002c, que é dona do formulário;
- ativo que some de uma Posição completa: encerrar ou avisar;
- compras anteriores a 01/11/2019, que não aparecem na Movimentação;
- transferência de custódia, que o contrato da 002a ainda não aceita;
- RDB do Nubank dentro do arquivo, que não tem ticker e escapa do aviso de duplicidade;
- identificação de cada linha: hash do conteúdo normalizado mais o número de ordem entre linhas idênticas do mesmo dia;
- leitor de .xlsx que dê o texto original das células, com limite de tamanho descompactado.

### 002e, Mercado Bitcoin
Falta a página da documentação da API v4, salva pelo navegador. Pontos a resolver: endpoints de saldo, ordens e extrato; permissões da chave, que deve ser só de leitura; limites; fonte do preço de cripto; e o risco da Vercel, da seção 3.

## 8. Critérios de aceite da 002 (revisão final)
- [ ] O mesmo extrato importado duas vezes não cria movimentação na segunda.
- [ ] As quantidades da Carteira batem com a Posição mais recente da B3, conferidas pelo usuário.
- [ ] Linha não reconhecida aparece como aviso, e o aviso continua na tela depois de recarregar.
- [ ] Falha no meio de uma importação não deixa nada gravado.
- [ ] Cada valor de mercado mostra a fonte e a data do preço.
- [ ] O Mercado Bitcoin sincroniza com uma chave que não permite negociar nem sacar.
- [ ] Nenhum dado real, chave ou extrato no repositório, nos logs ou nos PRs.
- [ ] Nenhum número de rentabilidade na interface.
