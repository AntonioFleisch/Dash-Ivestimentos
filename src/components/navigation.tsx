"use client";

import { ArrowLeftRight, Cable, Landmark, LayoutDashboard, Moon, NotebookPen, Sun, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import { dimensions, filtersToSearchParams, parseFilters } from "@/lib/domain/filters";
import { Button } from "./ui/button";

const routes = [
  ["/", "Visão geral", LayoutDashboard],
  ["/carteira", "Carteira", Wallet],
  ["/instituicoes", "Instituições", Landmark],
  ["/movimentacoes", "Movimentações", ArrowLeftRight],
  ["/conexoes", "Conexões", Cable],
  ["/lancamentos", "Lançamentos", NotebookPen],
] as const;

export function Navigation({ portfolio }: { portfolio: string }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const filters = parseFilters(Object.fromEntries(dimensions.map((key) => [key, params.getAll(key)])));
  const query = filtersToSearchParams(filters);
  const group = dimensions.find((key) => key === params.get("agrupar"));
  if (group) query.set("agrupar", group);

  return (
    <nav aria-label="Principal" className="flex gap-1 overflow-x-auto lg:flex-col lg:gap-1.5">
      {routes.map(([href, title, Icon]) => {
        const active = pathname === href || (href === "/lancamentos" && pathname.startsWith("/lancamentos/"));
        const preserve = href === "/carteira" || href === "/instituicoes";
        const content = <><Icon size={18} aria-hidden />{title}</>;
        return href === "/lancamentos" && portfolio === "demo" ? (
          <span key={href} aria-disabled="true" className="nav-link" title="Disponível na carteira pessoal">{content}</span>
        ) : (
          <Link key={href} className="nav-link" prefetch={false} aria-current={active ? "page" : undefined}
            href={preserve && query.size ? href + "?" + query : href}>{content}</Link>
        );
      })}
    </nav>
  );
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button variant="ghost" size="icon-lg" aria-label="Alternar tema"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
      <Moon className="dark:hidden size-5" /><Sun className="hidden dark:block size-5" />
    </Button>
  );
}
