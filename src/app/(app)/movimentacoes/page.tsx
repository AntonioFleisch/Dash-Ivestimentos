import { Download } from "lucide-react";
import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { listAssetOptions, listTransactions } from "@/lib/db/transaction-queries";
import type { SearchParams } from "@/lib/domain/filters";
import { parseTransactionQuery, transactionQueryToSearchParams } from "@/lib/domain/transaction-filters";
import { getSelectedPortfolio } from "@/lib/portfolio-selection";
import { Filters } from "./filters";
import { TransactionTable } from "./transaction-table";

const pageSize = 25;

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireSession();
  const portfolio = await getSelectedPortfolio();
  const params = await searchParams;
  const query = parseTransactionQuery(params);
  const page = typeof params.pagina === "string" ? Number(params.pagina) : 1;
  const db = getDb();
  const [{ linhas, total, pagina }, assets] = await Promise.all([
    listTransactions(db, portfolio, query, Number.isInteger(page) ? page : 1, pageSize),
    listAssetOptions(db, portfolio),
  ]);
  const pages = Math.ceil(total / pageSize);
  const search = transactionQueryToSearchParams(query);
  function pageHref(n: number) {
    const next = new URLSearchParams(search);
    next.set("pagina", String(n));
    return "/movimentacoes?" + next;
  }
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1>Movimentações</h1>
        <a href={"/movimentacoes/exportar?" + search}
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground hover:opacity-90">
          <Download size={16} aria-hidden />Exportar CSV
        </a>
      </header>
      <Filters query={query} assets={assets} />
      <section className="panel overflow-hidden p-0 sm:p-0">
        {!total ? (
          <p className="px-4 py-14 text-center">{Object.keys(query.filtros).length
            ? "Nenhuma movimentação corresponde aos filtros." : "Esta carteira ainda não tem movimentações."}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <h2>{total} {total === 1 ? "movimentação" : "movimentações"}</h2>
              <span className="text-xs text-muted-foreground">Página {pagina} de {pages}</span>
            </div>
            <TransactionTable rows={linhas} query={query} />
            {pages > 1 && <nav className="flex items-center justify-between gap-3 border-t p-4" aria-label="Paginação">
              <span className="text-muted-foreground">Página {pagina} de {pages}</span>
              <div className="segments">
                {pagina > 1 && <Link prefetch={false} href={pageHref(pagina - 1)}>Anterior</Link>}
                {pagina < pages && <Link prefetch={false} href={pageHref(pagina + 1)}>Próxima</Link>}
              </div>
            </nav>}
          </>
        )}
      </section>
    </>
  );
}
