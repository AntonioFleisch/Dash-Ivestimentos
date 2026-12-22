export type DecimalString = string;
export type IsoDate = string;
export type PortfolioId = "demo" | "pessoal";
export type InstitutionId = string;
export type ConnectorId = "demo" | "manual" | "b3_import" | "mercado_bitcoin";
export type Natureza = "renda_fixa" | "renda_variavel" | "cripto" | "outros" | "nao_classificado";
export type Exposicao = "nacional" | "internacional" | "desconhecida";
export type Classe =
  | "acao" | "fii" | "etf" | "bdr" | "tesouro" | "cdb"
  | "rdb" | "lci" | "lca" | "cripto" | "outros" | "caixa";
export type AssetClasse = Exclude<Classe, "caixa">;
export type Indexador = "cdi" | "ipca" | "selic" | "prefixado" | "outros" | "desconhecido";
export type TipoMovimentacao =
  | "compra" | "venda" | "aporte" | "resgate" | "provento"
  | "taxa" | "transferencia" | "evento_corporativo" | "ajuste_manual";
export type Fluxo = "externo" | "interno" | "nenhum";
export type PriceSource = "simulado";

export interface Institution {
  id: InstitutionId;
  nome: string;
  cor: string;
}

export interface Account {
  id: string;
  portfolioId: PortfolioId;
  institutionId: InstitutionId;
  connectorId: ConnectorId;
  custodiante: string | null;
  descricao: string;
}

export interface Asset {
  id: string;
  portfolioId: PortfolioId;
  connectorId: ConnectorId;
  nome: string;
  ticker: string | null;
  classe: AssetClasse;
  natureza: Natureza;
  exposicao: Exposicao;
  indexador: Indexador | null;
  moeda: string;
  vencimento: IsoDate | null;
  emissor: string | null;
}

export interface Transaction {
  id: string;
  accountId: string;
  assetId: string | null;
  connectorId: ConnectorId;
  data: IsoDate;
  tipo: TipoMovimentacao;
  quantidade: DecimalString | null;
  precoUnitario: DecimalString | null;
  valor: DecimalString | null;
  taxas: DecimalString | null;
  moeda: string;
  fluxo: Fluxo;
  transferRef: string | null;
}

export interface Snapshot {
  id: string;
  accountId: string;
  assetId: string;
  connectorId: ConnectorId;
  data: IsoDate;
  quantidade: DecimalString | null;
  saldoInformado: DecimalString | null;
}

export interface Price {
  assetId: string;
  data: IsoDate;
  valor: DecimalString;
  moeda: string;
  fonte: string;
}

export interface PortfolioDataset {
  portfolioId: PortfolioId;
  institutions: Institution[];
  accounts: Account[];
  assets: Asset[];
  transactions: Transaction[];
  snapshots: Snapshot[];
  prices: Price[];
}
