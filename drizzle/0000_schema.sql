CREATE TYPE "public"."classe" AS ENUM('acao', 'fii', 'etf', 'bdr', 'tesouro', 'cdb', 'rdb', 'lci', 'lca', 'cripto', 'outros');--> statement-breakpoint
CREATE TYPE "public"."connector_tipo" AS ENUM('demo', 'manual', 'b3_import', 'mercado_bitcoin');--> statement-breakpoint
CREATE TYPE "public"."exposicao" AS ENUM('nacional', 'internacional', 'desconhecida');--> statement-breakpoint
CREATE TYPE "public"."fluxo" AS ENUM('externo', 'interno', 'nenhum');--> statement-breakpoint
CREATE TYPE "public"."indexador" AS ENUM('cdi', 'ipca', 'selic', 'prefixado', 'outros', 'desconhecido');--> statement-breakpoint
CREATE TYPE "public"."natureza" AS ENUM('renda_fixa', 'renda_variavel', 'cripto', 'outros', 'nao_classificado');--> statement-breakpoint
CREATE TYPE "public"."portfolio_tipo" AS ENUM('demo', 'pessoal');--> statement-breakpoint
CREATE TYPE "public"."sync_resultado" AS ENUM('em_processamento', 'sucesso', 'erro', 'nao_implementado');--> statement-breakpoint
CREATE TYPE "public"."tipo_movimentacao" AS ENUM('compra', 'venda', 'aporte', 'resgate', 'provento', 'taxa', 'transferencia', 'evento_corporativo', 'ajuste_manual');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" text NOT NULL,
	"institution_id" text NOT NULL,
	"connector_id" text NOT NULL,
	"custodiante" text,
	"descricao" text NOT NULL,
	CONSTRAINT "accounts_portfolio_id_id_unique" UNIQUE("portfolio_id","id")
);
--> statement-breakpoint
CREATE TABLE "assets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"portfolio_id" text NOT NULL,
	"connector_id" text NOT NULL,
	"nome" text NOT NULL,
	"ticker" text,
	"mercado" text,
	"isin" text,
	"emissor" text,
	"vencimento" date,
	"natureza" "natureza" NOT NULL,
	"exposicao" "exposicao" NOT NULL,
	"classe" "classe" NOT NULL,
	"indexador" "indexador",
	"taxa_contratada" numeric(12, 6),
	"percentual_indexador" numeric(12, 6),
	"spread" numeric(12, 6),
	"moeda" text NOT NULL,
	"source_id" text,
	CONSTRAINT "assets_portfolio_id_id_unique" UNIQUE("portfolio_id","id"),
	CONSTRAINT "assets_indexador_rf" CHECK ("assets"."natureza" = 'renda_fixa' OR "assets"."indexador" IS NULL)
);
--> statement-breakpoint
CREATE TABLE "connectors" (
	"id" text PRIMARY KEY NOT NULL,
	"tipo" "connector_tipo" NOT NULL,
	CONSTRAINT "connectors_tipo_unique" UNIQUE("tipo")
);
--> statement-breakpoint
CREATE TABLE "indices" (
	"codigo" text NOT NULL,
	"data" date NOT NULL,
	"valor" numeric(28, 10) NOT NULL,
	CONSTRAINT "indices_codigo_data_pk" PRIMARY KEY("codigo","data")
);
--> statement-breakpoint
CREATE TABLE "institutions" (
	"id" text PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"cor" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portfolios" (
	"id" text PRIMARY KEY NOT NULL,
	"tipo" "portfolio_tipo" NOT NULL,
	CONSTRAINT "portfolios_tipo_unique" UNIQUE("tipo")
);
--> statement-breakpoint
CREATE TABLE "position_snapshots" (
	"id" uuid PRIMARY KEY NOT NULL,
	"portfolio_id" text NOT NULL,
	"account_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"data" date NOT NULL,
	"quantidade" numeric(38, 18),
	"saldo_informado" numeric(28, 10),
	"connector_id" text NOT NULL,
	CONSTRAINT "position_snapshots_account_id_asset_id_data_connector_id_unique" UNIQUE("account_id","asset_id","data","connector_id"),
	CONSTRAINT "snapshots_conteudo" CHECK ("position_snapshots"."quantidade" IS NOT NULL OR "position_snapshots"."saldo_informado" IS NOT NULL),
	CONSTRAINT "snapshots_quantidade" CHECK ("position_snapshots"."quantidade" >= 0),
	CONSTRAINT "snapshots_saldo" CHECK ("position_snapshots"."saldo_informado" >= 0)
);
--> statement-breakpoint
CREATE TABLE "prices" (
	"asset_id" uuid NOT NULL,
	"data" date NOT NULL,
	"valor" numeric(28, 10) NOT NULL,
	"moeda" text NOT NULL,
	"fonte" text NOT NULL,
	CONSTRAINT "prices_asset_id_data_fonte_pk" PRIMARY KEY("asset_id","data","fonte"),
	CONSTRAINT "prices_valor" CHECK ("prices"."valor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "sync_runs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"connector_id" text NOT NULL,
	"portfolio_id" text NOT NULL,
	"iniciado_em" timestamp with time zone NOT NULL,
	"finalizado_em" timestamp with time zone,
	"resultado" "sync_resultado" NOT NULL,
	"registros_processados" integer,
	"erro" text,
	"arquivo_hash" text,
	"arquivo_nome" text,
	"arquivo_tamanho" integer
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"portfolio_id" text NOT NULL,
	"account_id" uuid NOT NULL,
	"asset_id" uuid,
	"connector_id" text NOT NULL,
	"sync_run_id" uuid,
	"data" date NOT NULL,
	"tipo" "tipo_movimentacao" NOT NULL,
	"quantidade" numeric(38, 18),
	"preco_unitario" numeric(28, 10),
	"valor" numeric(28, 10),
	"taxas" numeric(28, 10),
	"moeda" text NOT NULL,
	"fluxo" "fluxo" NOT NULL,
	"transfer_ref" uuid,
	"source_ref" text NOT NULL,
	"hash" text NOT NULL,
	CONSTRAINT "transactions_hash_unique" UNIQUE("hash"),
	CONSTRAINT "transactions_valor" CHECK ("transactions"."valor" >= 0),
	CONSTRAINT "transactions_taxas" CHECK ("transactions"."taxas" >= 0),
	CONSTRAINT "transactions_preco_unitario" CHECK ("transactions"."preco_unitario" >= 0),
	CONSTRAINT "transactions_transfer_ref" CHECK (("transactions"."tipo" = 'transferencia') = ("transactions"."transfer_ref" IS NOT NULL)),
	CONSTRAINT "transactions_quantidade_sinal" CHECK (CASE
    WHEN "transactions"."tipo" = 'compra' THEN "transactions"."quantidade" IS NULL OR "transactions"."quantidade" > 0
    WHEN "transactions"."tipo" = 'venda' THEN "transactions"."quantidade" IS NULL OR "transactions"."quantidade" < 0
    WHEN "transactions"."tipo" IN ('transferencia', 'evento_corporativo', 'ajuste_manual')
      THEN "transactions"."quantidade" IS NOT NULL AND "transactions"."quantidade" <> 0
    ELSE "transactions"."quantidade" IS NULL END),
	CONSTRAINT "transactions_valor_obrigatorio" CHECK (
    "transactions"."tipo" NOT IN ('compra', 'venda', 'aporte', 'resgate', 'provento', 'taxa')
    OR "transactions"."valor" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_connector_id_connectors_id_fk" FOREIGN KEY ("connector_id") REFERENCES "public"."connectors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_connector_id_connectors_id_fk" FOREIGN KEY ("connector_id") REFERENCES "public"."connectors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "position_snapshots" ADD CONSTRAINT "position_snapshots_connector_id_connectors_id_fk" FOREIGN KEY ("connector_id") REFERENCES "public"."connectors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "position_snapshots" ADD CONSTRAINT "position_snapshots_portfolio_id_account_id_accounts_portfolio_id_id_fk" FOREIGN KEY ("portfolio_id","account_id") REFERENCES "public"."accounts"("portfolio_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "position_snapshots" ADD CONSTRAINT "position_snapshots_portfolio_id_asset_id_assets_portfolio_id_id_fk" FOREIGN KEY ("portfolio_id","asset_id") REFERENCES "public"."assets"("portfolio_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prices" ADD CONSTRAINT "prices_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_connector_id_connectors_id_fk" FOREIGN KEY ("connector_id") REFERENCES "public"."connectors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_connector_id_connectors_id_fk" FOREIGN KEY ("connector_id") REFERENCES "public"."connectors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_sync_run_id_sync_runs_id_fk" FOREIGN KEY ("sync_run_id") REFERENCES "public"."sync_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_portfolio_id_account_id_accounts_portfolio_id_id_fk" FOREIGN KEY ("portfolio_id","account_id") REFERENCES "public"."accounts"("portfolio_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_portfolio_id_asset_id_assets_portfolio_id_id_fk" FOREIGN KEY ("portfolio_id","asset_id") REFERENCES "public"."assets"("portfolio_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "position_snapshots_portfolio_data" ON "position_snapshots" USING btree ("portfolio_id","data");--> statement-breakpoint
CREATE INDEX "prices_asset_data" ON "prices" USING btree ("asset_id","data");--> statement-breakpoint
CREATE INDEX "transactions_portfolio_data" ON "transactions" USING btree ("portfolio_id","data");