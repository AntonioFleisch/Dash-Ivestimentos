import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { listManualEntries, type ManualEntries } from "@/lib/db/entry-queries";
import { isFixedIncomeClass } from "@/lib/domain/classification";
import { getSelectedPortfolio } from "@/lib/portfolio-selection";
import { AccountForm, AssetForm } from "./catalog-forms";
import { EntryLists, incomingLegs, sections, type Section } from "./entry-lists";
import { personalOnly } from "./fields";
import { accountValues, assetValues, balanceValues, transactionValues, transferValues } from "./initial-values";
import { BalanceForm, TransactionForm, TransferForm } from "./movement-forms";

function editor(data: ManualEntries, section: Section, id?: string) {
  function selected<T extends { id: string; connectorId: string }>(rows: T[]) {
    if (id === undefined) return;
    return rows.find((r) => r.id === id && r.connectorId === "manual") ?? notFound();
  }

  const accounts = data.contas.map(({ id, descricao, institutionId }) => ({ id, descricao, institutionId }));
  const assets = data.aplicacoes.map(({ id, nome, classe, moeda }) => ({ id, nome, classe, moeda }));
  if (section === "contas") {
    const row = selected(data.contas);
    return <AccountForm initial={row && accountValues(row)} />;
  }
  if (!accounts.length && id === undefined) {
    return <p className="panel"><Link className="text-primary underline" href="/lancamentos/contas">
      Cadastre uma conta antes.
    </Link></p>;
  }
  if (section === "aplicacoes") {
    const row = selected(data.aplicacoes);
    return <AssetForm initial={row && assetValues(row)} />;
  }
  if (section === "saldos") {
    const row = selected(data.saldos);
    if (!assets.some((a) => isFixedIncomeClass(a.classe))) {
      return <p className="panel"><Link className="text-primary underline" href="/lancamentos/aplicacoes">
        Cadastre uma aplicação de renda fixa antes.
      </Link></p>;
    }
    return <BalanceForm accounts={accounts} assets={assets} initial={row && balanceValues(row)} />;
  }
  if (section === "transferencias") {
    const out = selected(data.movimentacoes.filter((t) => t.transferRef && t.quantidade?.startsWith("-")));
    const peer = out && incomingLegs(data.movimentacoes).get(out.transferRef!);
    return <TransferForm accounts={accounts} assets={assets}
      initial={out && transferValues(out, peer ?? notFound())} />;
  }
  const row = selected(data.movimentacoes.filter((t) => !t.transferRef));
  return <TransactionForm accounts={accounts} assets={assets} initial={row && transactionValues(row)} />;
}

export async function Entries({ section, edit }: { section?: Section; edit?: string }) {
  await requireSession();
  const title = <h1>{section ? sections[section] : "Lançamentos manuais"}</h1>;
  if (await getSelectedPortfolio() !== "pessoal") return <>{title}<p className="warning">{personalOnly}</p></>;
  const data = await listManualEntries(getDb());
  return <>
    {title}
    <nav className="flex flex-wrap gap-1" aria-label="Lançamentos manuais">
      <Link className="nav-link" href="/lancamentos" aria-current={!section ? "page" : undefined}>Todos</Link>
      {Object.entries(sections).map(([key, name]) =>
        <Link key={key} className="nav-link" href={"/lancamentos/" + key}
          aria-current={section === key ? "page" : undefined}>{name}</Link>)}
    </nav>
    {section && <div key={edit ?? "new"}>{editor(data, section, edit)}</div>}
    {edit === undefined && <EntryLists section={section} data={data} />}
  </>;
}
