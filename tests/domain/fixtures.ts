import type { Account, Asset, PortfolioDataset, Price, Snapshot, Transaction } from "@/lib/domain/types";

export const day = "2026-01-01";
export const account: Account = {
  id: "a", portfolioId: "demo", institutionId: "rico", connectorId: "demo",
  custodiante: "Rico", descricao: "Principal",
};
export const second: Account = { ...account, id: "b", institutionId: "nubank", descricao: "Reserva" };

export const stock: Asset = {
  id: "stock", portfolioId: "demo", connectorId: "demo", nome: "Ação", ticker: "TEST3",
  classe: "acao", natureza: "renda_variavel", exposicao: "nacional", indexador: null,
  moeda: "BRL", vencimento: null, emissor: null,
};
export const rdb: Asset = {
  ...stock, id: "rdb", nome: "RDB", ticker: null, classe: "rdb", natureza: "renda_fixa", indexador: "cdi",
};
export const bond: Asset = { ...rdb, id: "bond", nome: "Tesouro", classe: "tesouro", indexador: "selic" };

export const deposit: Transaction = {
  id: "deposit", accountId: account.id, assetId: null, connectorId: "demo", data: day,
  tipo: "aporte", quantidade: null, precoUnitario: null, valor: "100", taxas: null,
  moeda: "BRL", fluxo: "externo", transferRef: null,
};
export const buy: Transaction = {
  ...deposit, id: "buy", tipo: "compra", fluxo: "nenhum", assetId: stock.id,
  quantidade: "10", precoUnitario: "10",
};
export const sale: Transaction = {
  ...buy, id: "sale", tipo: "venda", quantidade: "-4", valor: "40",
};
export const outgoing: Transaction = {
  ...deposit, id: "out", tipo: "transferencia", fluxo: "interno", quantidade: "-3",
  valor: null, assetId: stock.id, transferRef: "pair",
};
export const incoming: Transaction = {
  ...outgoing, id: "in", accountId: second.id, quantidade: "3",
};
export const snapshot: Snapshot = {
  id: "snapshot", accountId: account.id, assetId: rdb.id, connectorId: "demo",
  data: day, quantidade: null, saldoInformado: "100",
};
export const price: Price = { assetId: stock.id, data: day, valor: "10", moeda: "BRL", fonte: "simulado" };

export function dataset(transactions: Transaction[] = [], snapshots: Snapshot[] = []): PortfolioDataset {
  return {
    portfolioId: "demo", institutions: [], accounts: [account, second], assets: [stock, rdb, bond],
    transactions, snapshots, prices: [price],
  };
}
