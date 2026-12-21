# Backlog

## Importador real B3
- Analisar arquivos oficiais representativos (Movimentação e Posição): layouts, campos, tipos de evento, limites de histórico. Normalização, idempotência e reconciliação; não presumir API direta. Revalidar a regra de posição (movimentações vs snapshots).

## Integração Mercado Bitcoin
- Validar documentação oficial e permissões somente leitura; importar posições e movimentações; paginação, limites, erros, duplicidades. Proibir permissões de negociação, transferência e saque.

## Provedores de mercado
- Fontes para ações, FIIs, ETFs, BDRs, cripto e títulos públicos: cobertura histórica, custo, licenciamento, confiabilidade. Índices do Banco Central (SGS). Câmbio para BRL. Critério de desatualização por classe (ex.: cripto > 1 dia, ações > 3 dias úteis).

## Rentabilidade (adiada por decisão)
- TWR neutralizando fluxos externos; avaliar MWR/TIR; comparar com CDI e IPCA no mesmo período; por carteira, instituição, classe e ativo; fluxos internos vs externos conforme o nível; proventos, taxas, transferências e eventos corporativos.
- Pré-requisitos: histórico confiável de movimentações, avaliações em datas adequadas, fluxos externos identificados, índices históricos, reconciliação consistente.
- Até lá, nenhum número de rentabilidade na interface.

## Precificação de renda fixa
- Curva contratual vs marcação a mercado; metodologias por classe; rendimento automático do RDB pelo CDI.

## Reconciliação
- Tela de divergências entre posição calculada e informada; duplicidade entre fontes.

## Segurança
- Rate limiting persistente de login; backup e recuperação do banco; auditoria de alterações; revisão periódica de segredos.
