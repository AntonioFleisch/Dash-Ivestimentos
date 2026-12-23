import { label } from "@/components/labels";
import { fluxoLabels, tipoLabels } from "@/components/movement-labels";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { listAllTransactions, type TransactionListItem } from "@/lib/db/transaction-queries";
import { toCsv, type CsvCell } from "@/lib/domain/csv";
import { todayInSaoPaulo } from "@/lib/domain/dates";
import { parseTransactionQuery } from "@/lib/domain/transaction-filters";
import { getSelectedPortfolio } from "@/lib/portfolio-selection";

const header = ["Data", "Tipo", "Ativo", "Conta", "Instituição", "Quantidade", "Preço unitário",
  "Valor", "Taxas", "Moeda", "Fluxo", "Origem"];

function csvRow(item: TransactionListItem): CsvCell[] {
  return [
    { tipo: "data", valor: item.data },
    { tipo: "texto", valor: tipoLabels[item.tipo] },
    { tipo: "texto", valor: item.ativo ?? "Saldo em conta" },
    { tipo: "texto", valor: item.conta },
    { tipo: "texto", valor: label(item.agrupamento) },
    { tipo: "numero", valor: item.quantidade },
    { tipo: "numero", valor: item.precoUnitario },
    { tipo: "numero", valor: item.valor },
    { tipo: "numero", valor: item.taxas },
    { tipo: "texto", valor: item.moeda },
    { tipo: "texto", valor: fluxoLabels[item.fluxo] },
    { tipo: "texto", valor: item.origem },
  ];
}

export async function GET(request: Request) {
  await requireSession();
  const portfolio = await getSelectedPortfolio();
  const params = new URL(request.url).searchParams;
  const query = parseTransactionQuery(Object.fromEntries(
    Array.from(new Set(params.keys()), (key) => {
      const values = params.getAll(key);
      return [key, values.length === 1 ? values[0] : values];
    }),
  ));
  const items = await listAllTransactions(getDb(), portfolio, query);
  const today = todayInSaoPaulo(new Date());
  return new Response(toCsv(header, items.map(csvRow)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="movimentacoes-${portfolio}-${today}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
