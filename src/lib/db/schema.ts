import { sql } from "drizzle-orm";
import {
  check, date, foreignKey, index, integer, numeric, pgEnum, pgTable,
  primaryKey, text, timestamp, unique, uuid,
} from "drizzle-orm/pg-core";

export const portfolioTipo = pgEnum("portfolio_tipo", ["demo", "pessoal"]);
export const connectorTipo = pgEnum("connector_tipo", ["demo", "manual", "b3_import", "mercado_bitcoin"]);
export const syncResultado = pgEnum("sync_resultado", [
  "em_processamento", "sucesso", "erro", "nao_implementado",
]);
export const natureza = pgEnum("natureza", [
  "renda_fixa", "renda_variavel", "cripto", "outros", "nao_classificado",
]);
export const exposicao = pgEnum("exposicao", ["nacional", "internacional", "desconhecida"]);
export const classe = pgEnum("classe", [
  "acao", "fii", "etf", "bdr", "tesouro", "cdb", "rdb", "lci", "lca", "cripto", "outros",
]);
export const indexador = pgEnum("indexador", [
  "cdi", "ipca", "selic", "prefixado", "outros", "desconhecido",
]);
export const tipoMovimentacao = pgEnum("tipo_movimentacao", [
  "compra", "venda", "aporte", "resgate", "provento", "taxa", "transferencia",
  "evento_corporativo", "ajuste_manual",
]);
export const fluxo = pgEnum("fluxo", ["externo", "interno", "nenhum"]);

const money = (name: string) => numeric(name, { precision: 28, scale: 10 });
const quantity = () => numeric("quantidade", { precision: 38, scale: 18 });
const rate = (name: string) => numeric(name, { precision: 12, scale: 6 });
const businessDate = () => date("data", { mode: "string" }).notNull();

export const portfolios = pgTable("portfolios", {
  id: text("id").primaryKey(),
  tipo: portfolioTipo("tipo").notNull().unique(),
});

export const institutions = pgTable("institutions", {
  id: text("id").primaryKey(),
  nome: text("nome").notNull(),
  cor: text("cor").notNull(),
});

export const connectors = pgTable("connectors", {
  id: text("id").primaryKey(),
  tipo: connectorTipo("tipo").notNull().unique(),
});

const portfolioId = () => text("portfolio_id").notNull().references(() => portfolios.id);
const connectorId = () => text("connector_id").notNull().references(() => connectors.id);

export const accounts = pgTable("accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: portfolioId(),
  institutionId: text("institution_id").notNull().references(() => institutions.id),
  connectorId: connectorId(),
  custodiante: text("custodiante"),
  descricao: text("descricao").notNull(),
}, (t) => [unique().on(t.portfolioId, t.id)]);

export const syncRuns = pgTable("sync_runs", {
  id: uuid("id").primaryKey(),
  connectorId: connectorId(),
  portfolioId: portfolioId(),
  iniciadoEm: timestamp("iniciado_em", { withTimezone: true }).notNull(),
  finalizadoEm: timestamp("finalizado_em", { withTimezone: true }),
  resultado: syncResultado("resultado").notNull(),
  registrosProcessados: integer("registros_processados"),
  erro: text("erro"),
  arquivoHash: text("arquivo_hash"),
  arquivoNome: text("arquivo_nome"),
  arquivoTamanho: integer("arquivo_tamanho"),
});

export const assets = pgTable("assets", {
  id: uuid("id").primaryKey(),
  portfolioId: portfolioId(),
  connectorId: connectorId(),
  nome: text("nome").notNull(),
  ticker: text("ticker"),
  mercado: text("mercado"),
  isin: text("isin"),
  emissor: text("emissor"),
  vencimento: date("vencimento", { mode: "string" }),
  natureza: natureza("natureza").notNull(),
  exposicao: exposicao("exposicao").notNull(),
  classe: classe("classe").notNull(),
  indexador: indexador("indexador"),
  taxaContratada: rate("taxa_contratada"),
  percentualIndexador: rate("percentual_indexador"),
  spread: rate("spread"),
  moeda: text("moeda").notNull(),
  sourceId: text("source_id"),
}, (t) => [
  unique().on(t.portfolioId, t.id),
  check("assets_indexador_rf", sql`${t.natureza} = 'renda_fixa' OR ${t.indexador} IS NULL`),
]);

export const transactions = pgTable("transactions", {
  id: uuid("id").primaryKey(),
  portfolioId: text("portfolio_id").notNull(),
  accountId: uuid("account_id").notNull(),
  assetId: uuid("asset_id"),
  connectorId: connectorId(),
  syncRunId: uuid("sync_run_id").references(() => syncRuns.id),
  data: businessDate(),
  tipo: tipoMovimentacao("tipo").notNull(),
  quantidade: quantity(),
  precoUnitario: money("preco_unitario"),
  valor: money("valor"),
  taxas: money("taxas"),
  moeda: text("moeda").notNull(),
  fluxo: fluxo("fluxo").notNull(),
  transferRef: uuid("transfer_ref"),
  sourceRef: text("source_ref").notNull(),
  hash: text("hash").notNull().unique(),
}, (t) => [
  foreignKey({ columns: [t.portfolioId, t.accountId], foreignColumns: [accounts.portfolioId, accounts.id] }),
  foreignKey({ columns: [t.portfolioId, t.assetId], foreignColumns: [assets.portfolioId, assets.id] }),
  index("transactions_portfolio_data").on(t.portfolioId, t.data),
  check("transactions_valor", sql`${t.valor} >= 0`),
  check("transactions_taxas", sql`${t.taxas} >= 0`),
  check("transactions_preco_unitario", sql`${t.precoUnitario} >= 0`),
  check("transactions_transfer_ref", sql`(${t.tipo} = 'transferencia') = (${t.transferRef} IS NOT NULL)`),
  check("transactions_quantidade_sinal", sql`CASE
    WHEN ${t.tipo} = 'compra' THEN ${t.quantidade} IS NULL OR ${t.quantidade} > 0
    WHEN ${t.tipo} = 'venda' THEN ${t.quantidade} IS NULL OR ${t.quantidade} < 0
    WHEN ${t.tipo} IN ('transferencia', 'evento_corporativo', 'ajuste_manual')
      THEN ${t.quantidade} IS NOT NULL AND ${t.quantidade} <> 0
    ELSE ${t.quantidade} IS NULL END`),
  check("transactions_valor_obrigatorio", sql`
    ${t.tipo} NOT IN ('compra', 'venda', 'aporte', 'resgate', 'provento', 'taxa')
    OR ${t.valor} IS NOT NULL`),
]);

export const positionSnapshots = pgTable("position_snapshots", {
  id: uuid("id").primaryKey(),
  portfolioId: text("portfolio_id").notNull(),
  accountId: uuid("account_id").notNull(),
  assetId: uuid("asset_id").notNull(),
  data: businessDate(),
  quantidade: quantity(),
  saldoInformado: money("saldo_informado"),
  connectorId: connectorId(),
}, (t) => [
  foreignKey({ columns: [t.portfolioId, t.accountId], foreignColumns: [accounts.portfolioId, accounts.id] }),
  foreignKey({ columns: [t.portfolioId, t.assetId], foreignColumns: [assets.portfolioId, assets.id] }),
  unique().on(t.accountId, t.assetId, t.data, t.connectorId),
  index("position_snapshots_portfolio_data").on(t.portfolioId, t.data),
  check("snapshots_conteudo", sql`${t.quantidade} IS NOT NULL OR ${t.saldoInformado} IS NOT NULL`),
  check("snapshots_quantidade", sql`${t.quantidade} >= 0`),
  check("snapshots_saldo", sql`${t.saldoInformado} >= 0`),
]);

export const prices = pgTable("prices", {
  assetId: uuid("asset_id").notNull().references(() => assets.id),
  data: businessDate(),
  valor: money("valor").notNull(),
  moeda: text("moeda").notNull(),
  fonte: text("fonte").notNull(),
}, (t) => [
  primaryKey({ columns: [t.assetId, t.data, t.fonte] }),
  check("prices_valor", sql`${t.valor} >= 0`),
  index("prices_asset_data").on(t.assetId, t.data),
]);

export const indices = pgTable("indices", {
  codigo: text("codigo").notNull(),
  data: businessDate(),
  valor: money("valor").notNull(),
}, (t) => [primaryKey({ columns: [t.codigo, t.data] })]);

export type PortfolioRow = typeof portfolios.$inferSelect;
export type NewPortfolio = typeof portfolios.$inferInsert;
export type InstitutionRow = typeof institutions.$inferSelect;
export type NewInstitution = typeof institutions.$inferInsert;
export type AccountRow = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;
export type ConnectorRow = typeof connectors.$inferSelect;
export type NewConnector = typeof connectors.$inferInsert;
export type SyncRunRow = typeof syncRuns.$inferSelect;
export type NewSyncRun = typeof syncRuns.$inferInsert;
export type AssetRow = typeof assets.$inferSelect;
export type NewAsset = typeof assets.$inferInsert;
export type TransactionRow = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type PositionSnapshotRow = typeof positionSnapshots.$inferSelect;
export type NewPositionSnapshot = typeof positionSnapshots.$inferInsert;
export type PriceRow = typeof prices.$inferSelect;
export type NewPrice = typeof prices.$inferInsert;
export type IndexRow = typeof indices.$inferSelect;
export type NewIndex = typeof indices.$inferInsert;
