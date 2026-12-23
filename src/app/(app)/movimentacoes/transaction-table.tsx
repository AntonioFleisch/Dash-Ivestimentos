import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import Link from "next/link";
import { label } from "@/components/labels";
import { tipoLabels } from "@/components/movement-labels";
import type { TransactionListItem } from "@/lib/db/transaction-queries";
import { formatBRL, formatDate, formatDecimal, formatQuantity } from "@/lib/domain/format";
import { transactionQueryToSearchParams, type TransactionQuery } from "@/lib/domain/transaction-filters";

function amount(value: string | null, currency: string) {
  if (value === null) return "—";
  if (currency === "BRL") return formatBRL(value);
  const formatted = formatDecimal(value, 2);
  return formatted.startsWith("-") ? "-" + currency + " " + formatted.slice(1) : currency + " " + formatted;
}

function SortHeader({ field, query }: { field: "data" | "valor"; query?: TransactionQuery }) {
  const title = field === "data" ? "Data" : "Valor";
  const align = field === "data" ? "text-left" : "text-right";
  if (!query) return <th className={align}>{title}</th>;
  const active = query.ordem.startsWith(field);
  const descending = query.ordem === field + "_desc";
  const Icon = !active ? ArrowUpDown : descending ? ArrowDown : ArrowUp;
  const params = transactionQueryToSearchParams({
    ...query, ordem: descending ? `${field}_asc` : `${field}_desc`,
  });
  return (
    <th className={align} aria-sort={!active ? undefined : descending ? "descending" : "ascending"}>
      <Link href={"/movimentacoes?" + params} prefetch={false} scroll={false}
        className={"inline-flex items-center gap-1 hover:underline " + (active ? "text-primary" : "")}>
        {title}<Icon size={14} aria-hidden />
      </Link>
    </th>
  );
}

export function TransactionTable({ rows, query }: { rows: TransactionListItem[]; query?: TransactionQuery }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Movimentações">
      <table className="w-full text-right text-[13px] whitespace-nowrap">
        <thead className="border-t bg-muted/60 text-xs">
          <tr>
            <SortHeader field="data" query={query} />
            <th className="text-left">Tipo</th>
            {query && <th className="text-left">Ativo</th>}
            <th className="text-left">Conta</th><th className="text-left">Instituição</th>
            <th>Quantidade</th><th>Preço unitário</th><SortHeader field="valor" query={query} />
            <th>Taxas</th><th className="text-left">Origem</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="text-left">{formatDate(row.data)}</td>
              <td className="text-left">{tipoLabels[row.tipo]}</td>
              {query && <td className="min-w-36 max-w-64 text-left whitespace-normal">
                {row.assetId ? (
                  <Link prefetch={false} href={"/ativos/" + row.assetId} className="font-medium hover:text-primary hover:underline">
                    {row.ativo}
                  </Link>
                ) : "Saldo em conta"}
              </td>}
              <td className="min-w-28 text-left whitespace-normal">{row.conta}</td>
              <td className="text-left">{label(row.agrupamento)}</td>
              <td>{row.tipo === "transferencia" && !row.assetId ? amount(row.quantidade, row.moeda)
                : row.quantidade === null ? "—" : formatQuantity(row.quantidade)}</td>
              <td>{amount(row.precoUnitario, row.moeda)}</td>
              <td className="font-semibold">{amount(row.valor, row.moeda)}</td>
              <td>{amount(row.taxas, row.moeda)}</td>
              <td className="min-w-32 text-left whitespace-normal text-muted-foreground">{row.origem}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
