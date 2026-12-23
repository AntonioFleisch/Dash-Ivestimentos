import { ChevronDown, X } from "lucide-react";
import Link from "next/link";
import { label } from "@/components/labels";
import { tipoLabels } from "@/components/movement-labels";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { filterValues } from "@/lib/domain/filters";
import { transactionQueryToSearchParams, type TransactionFilters, type TransactionQuery } from "@/lib/domain/transaction-filters";
import type { TipoMovimentacao } from "@/lib/domain/types";

export function Filters({ query, assets }: { query: TransactionQuery; assets: { id: string; nome: string }[] }) {
  const f = query.filtros;
  function href(filters: TransactionFilters) {
    const params = transactionQueryToSearchParams({ ...query, filtros: filters });
    return params.size ? "/movimentacoes?" + params : "/movimentacoes";
  }
  const other = transactionQueryToSearchParams(query);
  other.delete("de");
  other.delete("ate");
  const groups = [
    {
      title: "Tipo",
      options: (Object.keys(tipoLabels) as TipoMovimentacao[]).map((type) => {
        const active = f.tipo ?? [];
        const selected = active.includes(type);
        const tipo = selected ? active.filter((v) => v !== type) : [...active, type];
        return { id: type, name: tipoLabels[type], selected, href: href({ ...f, tipo }) };
      }),
    },
    {
      title: "Instituição",
      options: filterValues.agrupamento.map((id) => {
        const active = f.agrupamento ?? [];
        const selected = active.includes(id);
        const agrupamento = selected ? active.filter((v) => v !== id) : [...active, id];
        return { id, name: label(id), selected, href: href({ ...f, agrupamento }) };
      }),
    },
    {
      title: "Ativo",
      options: assets.map(({ id, nome }) => ({
        id, name: nome, selected: f.assetId === id, href: href({ ...f, assetId: f.assetId === id ? undefined : id }),
      })),
    },
  ];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <form method="get" action="/movimentacoes" key={href(f)} className="flex flex-wrap items-center gap-2">
        {Array.from(other, ([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
        <label className="flex items-center gap-2">De
          <input className="control dark:scheme-dark" type="date" name="de" defaultValue={f.de} />
        </label>
        <label className="flex items-center gap-2">Até
          <input className="control dark:scheme-dark" type="date" name="ate" defaultValue={f.ate} />
        </label>
        <button className="control text-primary">Aplicar período</button>
      </form>
      {groups.map(({ title, options }) => {
        const count = options.filter((option) => option.selected).length;
        return (
          <Popover key={title}>
            <PopoverTrigger className={"control flex items-center gap-2 " + (count ? "border-primary text-primary" : "")}>
              {title}{count ? " · " + count : ""}<ChevronDown size={14} aria-hidden />
            </PopoverTrigger>
            <PopoverContent align="start" className="max-h-[65dvh] w-64 gap-1 overflow-y-auto">
              <PopoverTitle className="px-2 py-1">{title}</PopoverTitle>
              {!options.length && <p className="p-2 text-muted-foreground">Nenhum ativo cadastrado.</p>}
              {options.map((option) => (
                <Link key={option.id} href={option.href} prefetch={false} scroll={false}
                  aria-current={option.selected ? "true" : undefined}
                  className="rounded-md px-2 py-1.5 hover:bg-muted aria-current:bg-highlight aria-current:text-primary">
                  {option.selected ? "✓ " : ""}{option.name}
                </Link>
              ))}
            </PopoverContent>
          </Popover>
        );
      })}
      {Object.keys(f).length > 0 && <Link href={href({})} className="px-2 py-1 text-primary hover:underline">Limpar filtros</Link>}
      {groups.flatMap(({ options }) => options.filter((option) => option.selected).map((option) => (
        <Link key={option.id} href={option.href} prefetch={false} scroll={false} aria-label={"Remover " + option.name}
          className="flex items-center gap-1 rounded-md bg-highlight px-2 py-1 text-xs font-medium text-primary">
          {option.name}<X size={12} aria-hidden />
        </Link>
      )))}
    </div>
  );
}
