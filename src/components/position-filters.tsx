"use client";

import { ChevronDown, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { dimensions, filtersToSearchParams, filterValues, type PositionFilters } from "@/lib/domain/filters";
import { dimensionLabels, label } from "./labels";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "./ui/popover";

export function PositionFilterBar({ filters, group }: { filters: PositionFilters; group?: string }) {
  const pathname = usePathname();
  function href(next: PositionFilters) {
    const query = filtersToSearchParams(next);
    if (group) query.set("agrupar", group);
    return query.size ? pathname + "?" + query : pathname;
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {dimensions.map((key) => {
        const active: string[] = filters[key] ?? [];
        return (
          <Popover key={key}>
            <PopoverTrigger className={"control flex items-center gap-2 " + (active.length ? "border-primary text-primary" : "")}>
              {dimensionLabels[key]}{active.length ? " · " + active.length : ""}<ChevronDown size={14} aria-hidden />
            </PopoverTrigger>
            <PopoverContent align="start" className="max-h-[65dvh] w-56 gap-1 overflow-y-auto">
              <PopoverTitle className="px-2 py-1">{dimensionLabels[key]}</PopoverTitle>
              {filterValues[key].map((value) => {
                const selected = active.includes(value);
                const values = selected ? active.filter((v) => v !== value) : [...active, value];
                return (
                  <Link key={value} prefetch={false} scroll={false} aria-current={selected ? "true" : undefined}
                    href={href({ ...filters, [key]: values })}
                    className="rounded-md px-2 py-1.5 hover:bg-muted aria-current:bg-highlight aria-current:text-primary">
                    {selected ? "✓ " : ""}{label(value)}
                  </Link>
                );
              })}
            </PopoverContent>
          </Popover>
        );
      })}
      {Object.keys(filters).length > 0 && <Link href={href({})} className="px-2 py-1 text-sm text-primary hover:underline">Limpar filtros</Link>}
      {Object.keys(filters).length > 0 && <div className="flex w-full flex-wrap gap-2 pt-1">
        {dimensions.map((key) => filters[key]?.map((value) => (
          <Link key={key + value} scroll={false} prefetch={false}
            href={href({ ...filters, [key]: filters[key]?.filter((v) => v !== value) })}
            aria-label={"Remover " + dimensionLabels[key] + " " + label(value)}
            className="flex items-center gap-1 rounded-md bg-highlight px-2 py-1 text-xs font-medium text-primary">
            {dimensionLabels[key]} · {label(value)} <X size={12} />
          </Link>
        )))}
      </div>}
    </div>
  );
}
