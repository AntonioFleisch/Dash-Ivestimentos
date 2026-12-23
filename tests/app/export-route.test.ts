import { expect, it, vi } from "vitest";
import { GET } from "@/app/(app)/movimentacoes/exportar/route";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { accounts, transactions, type NewTransaction } from "@/lib/db/schema";
import { todayInSaoPaulo } from "@/lib/domain/dates";
import { createTestDb } from "../helpers/db";

vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ getDb: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "pessoal" }) }) }));

const request = new Request("http://localhost/movimentacoes/exportar?tipo=aporte&pagina=2&de=0000-01-01&ate=2026-02-31&ativo=x&ordem=valor_asc");

it("interrompe a exportação com redirect para login antes de acessar o banco ou gerar CSV", async () => {
  const { redirect } = await import("next/navigation");
  vi.mocked(requireSession).mockImplementationOnce(async () => redirect("/login"));
  await expect(GET(request)).rejects.toMatchObject({ digest: expect.stringContaining(";/login;") });
  expect(getDb).not.toHaveBeenCalled();
});

it("exporta todas as linhas filtradas, com ordenação, BOM, cabeçalho e cache privado", async () => {
  const db = await createTestDb();
  vi.mocked(getDb).mockReturnValue(db);
  vi.mocked(requireSession).mockResolvedValue({ expiresAt: new Date() });
  const accountId = crypto.randomUUID();
  const origin = { portfolioId: "pessoal", connectorId: "manual" };
  await db.insert(accounts).values({ ...origin, id: accountId, descricao: "Conta", institutionId: "rico" });
  const rows = Array.from({ length: 32 }, (_, i): NewTransaction => ({
    ...origin, accountId, id: crypto.randomUUID(), tipo: i === 0 ? "resgate" : "aporte",
    data: "2026-01-02", valor: i === 31 ? "2.5" : "10", moeda: "BRL", fluxo: "externo",
    hash: String(i), sourceRef: String(i),
  }));
  await db.insert(transactions).values(rows);
  const response = await GET(request);
  expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(response.headers.get("Content-Disposition")).toBe(
    'attachment; filename="movimentacoes-pessoal-' + todayInSaoPaulo(new Date()) + '.csv"',
  );
  const csv = Buffer.from(await response.arrayBuffer()).toString("utf8");
  const lines = csv.split("\r\n");
  expect(lines).toHaveLength(32);
  expect(lines[0]).toBe("\uFEFFData;Tipo;Ativo;Conta;Instituição;Quantidade;Preço unitário;Valor;Taxas;Moeda;Fluxo;Origem");
  expect(lines[1]).toBe("02/01/2026;Aporte;Saldo em conta;Conta;Rico;;;2,5;;BRL;Externo;Lançamentos manuais");
  expect(csv).not.toContain("Resgate");
}, 60000);
