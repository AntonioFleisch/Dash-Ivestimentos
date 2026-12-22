import { ChartNoAxesColumn, FlaskConical, LogOut } from "lucide-react";
import type { ReactNode } from "react";
import { Navigation, ThemeToggle } from "@/components/navigation";
import { Button } from "@/components/ui/button";
import { logout } from "@/lib/auth/actions";
import { requireSession } from "@/lib/auth/session";
import { getSelectedPortfolio } from "@/lib/portfolio-selection";
import { selectPortfolio } from "./actions";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  await requireSession();
  const portfolio = await getSelectedPortfolio();
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[218px_minmax(0,1fr)]">
      <aside className="sticky top-0 z-20 grid grid-cols-[1fr_auto] items-center gap-3 border-b bg-card p-3 lg:flex lg:h-dvh lg:flex-col lg:items-stretch lg:gap-7 lg:border-r lg:border-b-0 lg:py-7 lg:px-4">
        <div className="flex items-center gap-2 text-lg font-bold tracking-tight lg:pl-1">
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <ChartNoAxesColumn strokeWidth={3} aria-hidden />
          </span>
          Investimentos
        </div>
        <div className="col-span-2 flex items-center justify-between gap-2 lg:flex-col lg:items-stretch">
          <form action={selectPortfolio} aria-label="Selecionar carteira" className="segments flex-1 lg:flex-none">
            {(["demo", "pessoal"] as const).map((id) => (
              <button key={id} name="portfolioId" value={id} aria-pressed={portfolio === id}>
                {id === "demo" ? "Demo" : "Pessoal"}
              </button>
            ))}
          </form>
          {portfolio === "demo" && (
            <p className="flex items-center justify-center gap-1.5 rounded-md bg-highlight px-2 py-2 text-xs font-medium text-primary">
              <FlaskConical size={14} aria-hidden />Dados de demonstração
            </p>
          )}
        </div>
        <div className="col-span-2 min-w-0 lg:flex-1 lg:overflow-y-auto">
          <Navigation portfolio={portfolio} />
        </div>
        <div className="col-start-2 row-start-1 flex items-center justify-between lg:border-t lg:pt-4">
          <ThemeToggle />
          <form action={logout}>
            <Button type="submit" variant="ghost" size="lg"><LogOut />Sair</Button>
          </form>
        </div>
      </aside>
      <main className="mx-auto w-full min-w-0 max-w-[1500px] space-y-5 p-4 pb-12 sm:p-6 xl:px-10 xl:pt-8">{children}</main>
    </div>
  );
}
