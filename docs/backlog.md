# Backlog

A importação da B3, o Mercado Bitcoin e os preços de mercado estão na spec 002 (docs/tasks/002-fontes-reais.md).

## Importações
- Desfazer uma importação pela tela. As movimentações já guardam a execução que as criou; posições e preços, não.
- Dinheiro parado na Rico: hoje as contas da B3 não acompanham saldo em conta. Avaliar depósitos e saques lançados à mão, se a queda do patrimônio entre venda e reinvestimento incomodar.

## Provedores de mercado
- Preço do passado para ações, FIIs, ETFs e BDRs, sem ajuste por proventos. Até lá, o gráfico depende das Posições de fim de mês importadas.
- Índices do Banco Central (SGS). Câmbio para BRL. Critério de desatualização por classe (ex.: cripto > 1 dia, ações > 3 dias úteis).

## Rentabilidade (adiada por decisão)
- TWR neutralizando fluxos externos; avaliar MWR/TIR; comparar com CDI e IPCA no mesmo período; por carteira, instituição, classe e ativo; fluxos internos vs externos conforme o nível; proventos, taxas, transferências e eventos corporativos.
- Pré-requisitos: histórico confiável de movimentações, avaliações em datas adequadas, fluxos externos identificados, índices históricos, reconciliação consistente.
- Até lá, nenhum número de rentabilidade na interface.

## Precificação de renda fixa
- Curva contratual vs marcação a mercado; metodologias por classe; rendimento automático do RDB pelo CDI.

## Reconciliação
- Tela de divergências entre posição calculada e informada; duplicidade entre fontes.

## Telas
- Saldo em conta em outra moeda: mostrar a moeda e o valor original ("USD 1.500,25"). Hoje a linha tem o mesmo nome da de reais e só diz "Sem conversão para BRL". Tratar junto com o câmbio.
- Carteira com todas as posições encerradas diz "ainda não tem posições", enquanto a Visão geral mostra R$ 0,00. Diferenciar os dois casos.

## Segurança
- Rate limiting persistente de login; backup e recuperação do banco; auditoria de alterações; revisão periódica de segredos.
- Revogação de sessões: hoje só trocando SESSION_SECRET, o que derruba todas. Avaliar revogação individual (ex.: versão de sessão guardada no servidor) se o risco justificar.
- Cabeçalhos HTTP de segurança: bloquear exibição em iframe (CSP `frame-ancestors 'none'` ou `X-Frame-Options: DENY`), `X-Content-Type-Options: nosniff`, `Referrer-Policy`; avaliar CSP completa.
