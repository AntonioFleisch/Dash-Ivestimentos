import Link from "next/link";
import { label } from "@/components/labels";
import { tipoLabels } from "@/components/movement-labels";
import { getConnector } from "@/lib/connectors/registry";
import type { ManualEntries } from "@/lib/db/entry-queries";
import type { TransactionRow } from "@/lib/db/schema";
import { formatBRL, formatDate, formatDecimal, formatQuantity } from "@/lib/domain/format";
import type { ConnectorId } from "@/lib/domain/types";
import {
  deleteAccount, deleteAsset, deleteBalanceSnapshot, deleteTransaction, deleteTransfer,
} from "./actions";
import { DeleteButton } from "./delete-button";

export const sections = {
  contas: "Contas", aplicacoes: "Aplicações", movimentacoes: "Movimentações",
  transferencias: "Transferências", saldos: "Saldos",
};

export type Section = keyof typeof sections;

function money(amount: string, currency: string) {
  return currency === "BRL" ? formatBRL(amount) : currency + " " + formatDecimal(amount, 2);
}

const remove = {
  contas: deleteAccount, aplicacoes: deleteAsset, movimentacoes: deleteTransaction,
  transferencias: deleteTransfer, saldos: deleteBalanceSnapshot,
};

interface Entry {
  id: string;
  section: Section;
  title: string;
  detail: string;
  amount?: string;
  connectorId?: string;
}

function Row({ entry }: { entry: Entry }) {
  const { section, id, title, detail, amount, connectorId } = entry;
  return <li className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 last:pb-0">
    <div className="min-w-0 flex-auto basis-48 wrap-anywhere">
      <p className="font-medium">{title}</p>
      <p className="text-sm text-muted-foreground">{detail}</p>
    </div>
    {amount && <p className="font-semibold">{amount}</p>}
    {connectorId && connectorId !== "manual" ?
      <span className="text-muted-foreground">{getConnector(connectorId as ConnectorId).nome}</span> :
      <div className="flex items-center gap-3">
        <Link className="font-medium text-primary hover:underline" href={`/lancamentos/${section}?editar=${id}`}>Editar</Link>
        <DeleteButton id={id} deleteAction={remove[section]} pair={section === "transferencias"}
          description={[title, detail, amount].filter(Boolean).join(" · ")} />
      </div>}
  </li>;
}

export function incomingLegs(rows: TransactionRow[]) {
  return new Map(rows.flatMap((row) => row.transferRef && !row.quantidade?.startsWith("-")
    ? [[row.transferRef, row] as const] : []));
}

export function EntryLists({ data, section }: { data: ManualEntries; section?: Section }) {
  const { contas, aplicacoes, saldos, movimentacoes } = data;
  const accounts = new Map(contas.map((a) => [a.id, a.descricao]));
  const assets = new Map(aplicacoes.map((a) => [a.id, a]));
  const incoming = incomingLegs(movimentacoes);
  const groups: Record<Section, Entry[]> = {
    contas: [], aplicacoes: [], movimentacoes: [], transferencias: [], saldos: [],
  };

  for (const a of contas) {
    groups.contas.push({
      id: a.id, section: "contas", connectorId: a.connectorId, title: a.descricao,
      detail: [label(a.institutionId), a.custodiante].filter(Boolean).join(" · "),
    });
  }
  for (const a of aplicacoes) {
    groups.aplicacoes.push({
      id: a.id, section: "aplicacoes", connectorId: a.connectorId, title: a.nome,
      detail: [a.ticker, label(a.classe), a.moeda].filter(Boolean).join(" · "),
    });
  }
  for (const row of movimentacoes) {
    const peer = row.transferRef ? incoming.get(row.transferRef) : undefined;
    if (peer === row) continue;
    const asset = row.assetId ? assets.get(row.assetId)?.nome : "Saldo em conta";
    const account = accounts.get(row.accountId);
    const route = peer ? account + " → " + accounts.get(peer.accountId) : account;
    const amount = row.transferRef && !row.assetId
      ? formatBRL(row.quantidade!.replace(/^-/, ""))
      : [row.quantidade && formatQuantity(peer ? row.quantidade.replace(/^-/, "") : row.quantidade) + " un.",
        row.valor && money(row.valor, row.moeda)].filter(Boolean).join(" · ");
    const target = row.transferRef ? "transferencias" : "movimentacoes";
    groups[target].push({
      id: row.id, section: target, title: tipoLabels[row.tipo] + " · " + asset,
      detail: formatDate(row.data) + " · " + route, amount,
    });
  }
  for (const row of saldos) {
    const asset = assets.get(row.assetId)!;
    groups.saldos.push({
      id: row.id, section: "saldos", title: asset.nome,
      detail: formatDate(row.data) + " · " + accounts.get(row.accountId),
      amount: row.saldoInformado === null ? "Sem saldo" : money(row.saldoInformado, asset.moeda),
    });
  }

  const keys = section ? [section] : Object.keys(sections) as Section[];
  return keys.map((key) => <section className="panel" key={key}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2>{key === "saldos" ? "Histórico de saldos" : sections[key]}</h2>
      {!section && <Link href={"/lancamentos/" + key} className="font-medium text-primary hover:underline">
        {key === "saldos" ? "Atualizar saldo" : "Adicionar"}
      </Link>}
    </div>
    {groups[key].length === 0 ? <p className="mt-3 text-muted-foreground">Nenhum registro.</p> :
      <ul className="divide-y">{groups[key].map((entry) => <Row key={entry.id} entry={entry} />)}</ul>}
  </section>);
}
