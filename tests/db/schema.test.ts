import { randomUUID } from "node:crypto";
import { beforeAll, expect, it } from "vitest";
import { getTableColumns } from "drizzle-orm";
import type { Db } from "@/lib/db/create";
import {
  accounts, assets, connectors, institutions, portfolios, positionSnapshots, transactions,
  type NewAsset, type NewTransaction,
} from "@/lib/db/schema";
import { transactionHash } from "@/lib/domain/identity";
import { createTestDb } from "../helpers/db";

let db: Db;
const origin = { portfolioId: "demo", connectorId: "demo" } as const;
const account = { ...origin, id: randomUUID(), institutionId: "rico", descricao: "Conta" };
const asset = {
  ...origin, id: randomUUID(), nome: "Ação", natureza: "renda_variavel",
  classe: "acao", exposicao: "nacional", moeda: "BRL", ticker: "TEST3",
} satisfies NewAsset;
const otherAccount = { ...account, id: randomUUID(), portfolioId: "pessoal", connectorId: "manual" };
const otherAsset = { ...asset, id: randomUUID(), portfolioId: "pessoal", connectorId: "manual" };
const pair = { ...origin, data: "2026-01-01", accountId: account.id, assetId: asset.id };

beforeAll(async () => {
  db = await createTestDb();
  await db.insert(accounts).values([account, otherAccount]);
  await db.insert(assets).values([asset, otherAsset]);
}, 30000);

function movement(overrides: Partial<NewTransaction> = {}): NewTransaction {
  const sourceRef = randomUUID();
  return {
    ...pair, id: randomUUID(), tipo: "compra", quantidade: "1", valor: "10", moeda: "BRL",
    fluxo: "nenhum", sourceRef, hash: transactionHash({ ...pair, sourceRef }), ...overrides,
  };
}

function insert(overrides: Partial<NewTransaction>) {
  return db.insert(transactions).values(movement(overrides));
}

function rejected(query: PromiseLike<unknown>, code: string, constraint?: string) {
  return expect(query).rejects.toMatchObject({ cause: constraint ? { code, constraint } : { code } });
}

it("aplica as migrations e cria os dados de referência", async () => {
  const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort();
  expect(ids(await db.select().from(portfolios))).toEqual(["demo", "pessoal"]);
  expect(ids(await db.select().from(connectors))).toEqual(["b3_import", "demo", "manual", "mercado_bitcoin"]);
  expect(Object.keys(getTableColumns(connectors))).toEqual(["id", "tipo"]);
  const rows = await db.select().from(institutions);
  expect(ids(rows)).toEqual(["mercado_bitcoin", "nubank", "rico", "tesouro_direto"]);
  expect(new Set(rows.map((r) => r.cor)).size).toBe(4);
});

it.each([{ accountId: otherAccount.id }, { assetId: otherAsset.id }])(
  "impede cruzar carteiras em transações e snapshots (%o)", async (foreign) => {
    await rejected(insert(foreign), "23503");
    await rejected(db.insert(positionSnapshots).values({
      ...pair, ...foreign, id: randomUUID(), quantidade: "1",
    }), "23503");
  },
);

it("permite operações iguais de origens distintas e recusa hash repetido", async () => {
  const first = movement();
  const second = movement();
  expect(first.sourceRef).not.toBe(second.sourceRef);
  await db.insert(transactions).values([first, second]);
  await rejected(insert({ hash: first.hash }), "23505", "transactions_hash_unique");
});

it("valida transferência, conteúdo de snapshot e indexador de RF", async () => {
  await rejected(insert({ tipo: "transferencia", fluxo: "interno" }), "23514", "transactions_transfer_ref");
  await rejected(insert({ transferRef: randomUUID() }), "23514", "transactions_transfer_ref");
  await rejected(db.insert(positionSnapshots).values({ ...pair, id: randomUUID() }), "23514", "snapshots_conteudo");
  await rejected(db.insert(assets).values({ ...asset, id: randomUUID(), indexador: "cdi" }), "23514", "assets_indexador_rf");
});

it.each(["compra", "venda"] as const)("valida o sinal e aceita quantidade nula em %s", async (tipo) => {
  const [valid, invalid] = tipo === "compra" ? ["1", "-1"] : ["-1", "1"];
  await insert({ tipo, quantidade: valid });
  await insert({ tipo, quantidade: null });
  for (const quantidade of [invalid, "0"]) {
    await rejected(insert({ tipo, quantidade }), "23514", "transactions_quantidade_sinal");
  }
});

it.each(["transferencia", "evento_corporativo", "ajuste_manual"] as const)(
  "exige quantidade não nula e diferente de zero em %s", async (tipo) => {
    const transferRef = tipo === "transferencia" ? randomUUID() : null;
    for (const quantidade of [null, "0"]) {
      await rejected(insert({ tipo, transferRef, quantidade }), "23514", "transactions_quantidade_sinal");
    }
    await insert({ tipo, transferRef, quantidade: "-1", valor: null });
  },
);

it.each(["aporte", "resgate", "provento", "taxa"] as const)("proíbe quantidade em %s", async (tipo) => {
  await rejected(insert({ tipo }), "23514", "transactions_quantidade_sinal");
});

it.each(["compra", "venda", "aporte", "resgate", "provento", "taxa"] as const)(
  "exige valor em %s", async (tipo) => {
    await rejected(insert({ tipo, quantidade: null, valor: null }), "23514", "transactions_valor_obrigatorio");
  },
);

it.each(["valor", "taxas", "precoUnitario"])("recusa %s negativo", async (field) => {
  await rejected(insert({ [field]: "-0.01" }), "23514");
});

it("exige um conector existente nas contas e nos ativos", async () => {
  await rejected(db.insert(accounts).values({ ...account, id: randomUUID(), connectorId: "invalido" }), "23503");
  await rejected(db.insert(assets).values({ ...asset, id: randomUUID(), connectorId: "invalido" }), "23503");
  await rejected(db.execute("INSERT INTO accounts (portfolio_id, institution_id, descricao) VALUES ('demo','rico','Teste')"), "23502");
  await rejected(db.execute(`INSERT INTO assets (id, portfolio_id, nome, natureza, exposicao, classe, moeda)
    VALUES (gen_random_uuid(),'demo','Teste','outros','nacional','outros','BRL')`), "23502");
});

it.each(["0.000000000000000001", "12345678901234567890.123456789012345678"])(
  "preserva a quantidade %s como string", async (quantidade) => {
    const [row] = await insert({ quantidade }).returning();
    expect(row?.quantidade).toBe(quantidade);
    expect(row?.data).toBe(pair.data);
  },
);
