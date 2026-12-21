# Domínio

## Dinheiro e quantidades
- decimal.js no código, NUMERIC com precisão/escala explícitas no banco. Proibido parseFloat, Number(), +valor ou JSON number em valores financeiros (há regra de lint para isso).
- Valores cruzam fronteiras (banco ↔ código, servidor ↔ cliente) como string decimal. Conversão para number só para desenhar gráficos.
- Arredondar só na exibição. Quantidades mantêm a precisão da origem (até 18 casas).
- BRL é a moeda de consolidação; nunca somar moedas diferentes sem conversão explícita.

## Datas
- Datas de negócio (pregão, liquidação, vencimento, referência) = DATE, formato aaaa-mm-dd no código.
- Timestamps técnicos em UTC; exibição em America/Sao_Paulo.

## Conceitos
- Instituição (onde o ativo está) ≠ Conector (por onde o dado chega) ≠ Agrupamento de exibição (como aparece na tela). O custodiante original é sempre preservado.
- Ticker não identifica instrumento; nome é obrigatório.
- Ausência de informação nunca é zero: diferenciar zerado, desconhecido e sem avaliação.
- Regras de posição, fluxos (externo/interno/nenhum) e transferências: ver docs/decisions.md e a spec 001.

## Idempotência
- Toda linha importada guarda conector, referência de origem e hash. Reimportar não duplica.
- Hash nunca apenas por ativo + data + valor: operações idênticas podem ser legítimas.

## Onde fica a lógica
- Cálculos, parsers e normalização em src/lib/domain como funções puras, com teste. Componentes só exibem; o client nunca recalcula patrimônio.
