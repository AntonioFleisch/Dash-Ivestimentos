export const personalOnly = "Lançamentos manuais só na carteira pessoal.";
export const CASH = "saldo_em_conta";

export const fieldLabels: Record<string, string> = {
  institutionId: "Instituição", descricao: "Descrição", custodiante: "Custodiante",
  nome: "Nome", ticker: "Ticker", mercado: "Mercado", isin: "ISIN", emissor: "Emissor",
  vencimento: "Vencimento", moeda: "Moeda", classe: "Classe", natureza: "Natureza",
  exposicao: "Exposição", indexador: "Indexador", taxaContratada: "Taxa contratada",
  percentualIndexador: "Percentual do indexador", spread: "Spread", accountId: "Conta",
  assetId: "Aplicação", data: "Data", tipo: "Tipo", quantidade: "Quantidade",
  precoUnitario: "Preço unitário", taxas: "Taxas", direcao: "Entrada ou saída",
  fromAccountId: "Conta de origem", toAccountId: "Conta de destino", saldoInformado: "Saldo",
  valor: "Valor",
};

export function valueLabel(type: string) {
  if (type === "compra" || type === "venda") return "Valor (sem as taxas)";
  return type === "provento" ? "Valor líquido" : "Valor";
}
