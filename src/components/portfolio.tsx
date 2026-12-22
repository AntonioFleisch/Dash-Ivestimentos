import { CalendarDays, CircleAlert, Wallet } from "lucide-react";
import Link from "next/link";
import { formatBRL, formatDate, formatPercent } from "@/lib/domain/format";
import { portfolioShare } from "@/lib/domain/filters";
import type { PortfolioValuation, PositionValuation } from "@/lib/domain/valuation";
import type { Account, PortfolioId } from "@/lib/domain/types";

export { label } from "./labels";

export function PageHeader({ title, date }: { title: string; date: string }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h1>{title}</h1>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <CalendarDays size={16} aria-hidden />Referência em {formatDate(date)}
      </p>
    </header>
  );
}

export function Sources({ portfolio }: { portfolio: PortfolioId }) {
  const prices = portfolio === "demo" ? "Preços: simulado" : "Preços de mercado: ainda sem fonte";
  return <p className="text-xs leading-5 text-muted-foreground">{prices} · Renda fixa: saldos informados · Saldo em conta: calculado pelas movimentações</p>;
}

export function PartialNotice({ valuation }: { valuation: PortfolioValuation }) {
  if (!valuation.parcial) return null;
  const count = valuation.posicoes.filter((p) => p.valor === null).length;
  return (
    <p className="warning">
      <CircleAlert size={16} aria-hidden />Patrimônio parcial · {count} {count === 1 ? "posição" : "posições"} sem avaliação
    </p>
  );
}

export function EmptyPortfolio({ portfolio }: { portfolio: PortfolioId }) {
  return (
    <section className="panel flex flex-col items-center gap-3 py-14 text-center">
      <Wallet className="text-primary" aria-hidden />
      <h2>Esta carteira ainda não tem posições.</h2>
      {portfolio === "pessoal" && <Link className="text-primary underline underline-offset-4" prefetch={false} href="/lancamentos">Ir para Lançamentos</Link>}
    </section>
  );
}

export function accountDescriptions(valuation: PortfolioValuation, accounts: Account[]) {
  const descriptions = new Map(accounts.map((a) => [a.id, a.descricao]));
  const firstAccount = new Map<string, string>();
  const multiple = new Set<string>();
  for (const { assetId, accountId } of valuation.posicoes) {
    if (!assetId) continue;
    if (!firstAccount.has(assetId)) firstAccount.set(assetId, accountId);
    else if (firstAccount.get(assetId) !== accountId) multiple.add(assetId);
  }
  return (p: PositionValuation) => p.assetId && multiple.has(p.assetId) ? descriptions.get(p.accountId) : undefined;
}

export function PositionName({ position, account }: { position: PositionValuation; account?: string }) {
  if (!position.assetId) return <span className="font-medium">{position.nome}</span>;
  return (
    <>
      <Link prefetch={false} className="font-medium hover:text-primary hover:underline" href={"/ativos/" + position.assetId}>{position.nome}</Link>
      {account && <span className="block text-xs text-muted-foreground">{account}</span>}
    </>
  );
}

export function shareLabel(value: string | null, total: string) {
  const share = portfolioShare(value, total);
  return share === null ? "—" : formatPercent(share);
}

export function positionValue(value: string | null) {
  return value === null ? <span className="text-warning">Sem avaliação</span> : formatBRL(value);
}

export function rowId(p: PositionValuation) {
  return [p.accountId, p.assetId, p.moeda].join("-");
}
