export const dimensionLabels = {
  natureza: "Natureza", classe: "Classe", exposicao: "Exposição", agrupamento: "Instituição", indexador: "Indexador",
};

const labels: Record<string, string> = {
  renda_fixa: "Renda fixa", renda_variavel: "Renda variável", cripto: "Cripto", outros: "Outros",
  nao_classificado: "Não classificado", acao: "Ação", fii: "FII", etf: "ETF", bdr: "BDR", tesouro: "Tesouro Direto",
  cdb: "CDB", rdb: "RDB", lci: "LCI", lca: "LCA", caixa: "Caixa", nacional: "Nacional",
  internacional: "Internacional", desconhecida: "Desconhecida", cdi: "CDI", ipca: "IPCA", selic: "Selic",
  prefixado: "Prefixado", desconhecido: "Desconhecido", nao_aplicavel: "Não aplicável",
  rico: "Rico", tesouro_direto: "Tesouro Direto", nubank: "Nubank", mercado_bitcoin: "Mercado Bitcoin",
};

export function label(key: string) {
  return labels[key] ?? key;
}
