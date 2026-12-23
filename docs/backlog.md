# Backlog

## Importador real B3
- Analisar arquivos oficiais representativos (Movimentação e Posição): layouts, campos, tipos de evento, limites de histórico. Normalização, idempotência e reconciliação; não presumir API direta. Revalidar a regra de posição (movimentações vs snapshots).
- Execução interrompida: se o banco falhar entre o início e o fim de `runConnector`, o registro fica para sempre em `em_processamento`. Marcar essas execuções como interrompidas na task do primeiro conector real.

## Integração Mercado Bitcoin
- Validar documentação oficial e permissões somente leitura; importar posições e movimentações; paginação, limites, erros, duplicidades. Proibir permissões de negociação, transferência e saque.
- Preço unitário abaixo de um centavo aparece como "R$ 0,00" na Carteira, nas Movimentações e na página do ativo (linha da posição, eixo e dica do gráfico; ex.: cripto a R$ 0,00005). Mostrar as casas necessárias, em todas juntas.

## Provedores de mercado
- Fontes para ações, FIIs, ETFs, BDRs, cripto e títulos públicos: cobertura histórica, custo, licenciamento, confiabilidade. Índices do Banco Central (SGS). Câmbio para BRL. Critério de desatualização por classe (ex.: cripto > 1 dia, ações > 3 dias úteis).

## Rentabilidade (adiada por decisão)
- TWR neutralizando fluxos externos; avaliar MWR/TIR; comparar com CDI e IPCA no mesmo período; por carteira, instituição, classe e ativo; fluxos internos vs externos conforme o nível; proventos, taxas, transferências e eventos corporativos.
- Pré-requisitos: histórico confiável de movimentações, avaliações em datas adequadas, fluxos externos identificados, índices históricos, reconciliação consistente.
- Até lá, nenhum número de rentabilidade na interface.

## Precificação de renda fixa
- Curva contratual vs marcação a mercado; metodologias por classe; rendimento automático do RDB pelo CDI.
- Sinalizar quando há venda, resgate, aporte ou transferência de renda fixa mais recente que o último saldo: até o saldo novo, o patrimônio conta o dinheiro em dobro ou a menos. Hoje só o formulário avisa.

## Reconciliação
- Tela de divergências entre posição calculada e informada; duplicidade entre fontes.

## Robustez da avaliação
- `cashEffect` lança erro em aporte ou resgate ligado a ativo que não é renda fixa, e o erro derruba a avaliação da carteira inteira. A 001d impede esse estado nos lançamentos manuais; antes do primeiro conector real, trocar o erro por um alerta que afete só a conta envolvida.
- `pickPrice` percorre todos os preços a cada posição e data. Medido em 2026-12-22 com 5 anos, 30 ativos e 37.500 preços: cerca de 1 s para calcular o período "Tudo" (0,3 s sem preços). Antes de ligar um provedor de preços real, agrupar os preços por ativo.

## Telas
- Saldo em conta em outra moeda: mostrar a moeda e o valor original ("USD 1.500,25"). Hoje a linha tem o mesmo nome da de reais e só diz "Sem conversão para BRL". Tratar junto com o câmbio.
- Página do ativo: distinguir quantidade indisponível de não aplicável, como a Carteira faz. Hoje as duas aparecem como "—".
- Carteira com todas as posições encerradas diz "ainda não tem posições", enquanto a Visão geral mostra R$ 0,00. Diferenciar os dois casos.

## Segurança
- Rate limiting persistente de login; backup e recuperação do banco; auditoria de alterações; revisão periódica de segredos.
- Revogação de sessões: hoje só trocando SESSION_SECRET, o que derruba todas. Avaliar revogação individual (ex.: versão de sessão guardada no servidor) se o risco justificar.
- Cabeçalhos HTTP de segurança: bloquear exibição em iframe (CSP `frame-ancestors 'none'` ou `X-Frame-Options: DENY`), `X-Content-Type-Options: nosniff`, `Referrer-Policy`; avaliar CSP completa.
