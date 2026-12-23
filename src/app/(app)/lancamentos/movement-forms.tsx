"use client";

import { useState } from "react";
import { label } from "@/components/labels";
import { tipoLabels } from "@/components/movement-labels";
import { isFixedIncomeClass } from "@/lib/domain/classification";
import { MOVEMENT_RULES } from "@/lib/domain/movements";
import type { TipoMovimentacao } from "@/lib/domain/types";
import {
  createBalanceSnapshot, createTransaction, createTransfer, updateBalanceSnapshot, updateTransaction, updateTransfer,
} from "./actions";
import { CASH, valueLabel } from "./fields";
import { EntryForm, Field, Select } from "./form";
import type { AssetOption, BalanceValues, Options, TransactionValues, TransferValues } from "./initial-values";

function AccountSelect({ accounts, name = "accountId", value }: Pick<Options, "accounts"> & {
  name?: string; value?: string;
}) {
  return <Select name={name} value={value}>
    {accounts.map((a) => <option key={a.id} value={a.id}>{a.descricao} · {label(a.institutionId)}</option>)}
  </Select>;
}

function AssetSelect({ assets, cash, value, change }: Pick<Options, "assets"> & {
  cash?: boolean; value?: string; change?: (id: string) => void;
}) {
  return <Select name="assetId" value={value} change={change}>
    {cash && <option value={CASH}>Saldo em conta</option>}
    {assets.map((a) => <option key={a.id} value={a.id}>{a.nome} · {a.moeda}</option>)}
  </Select>;
}

const fixed = (asset: AssetOption) => isFixedIncomeClass(asset.classe);
const types = (Object.keys(tipoLabels) as TipoMovimentacao[]).filter((key) => key !== "transferencia");

type MovementProps = Options & { initial?: TransactionValues };

export function TransactionForm(props: MovementProps) {
  const { initial } = props;
  return <EntryForm id={initial?.id} back="/lancamentos/movimentacoes"
    title={initial ? "Editar movimentação" : "Nova movimentação"}
    saveAction={initial ? updateTransaction : createTransaction}>
    <MovementFields {...props} />
  </EntryForm>;
}

function MovementFields({ accounts, assets, initial }: MovementProps) {
  const [type, setType] = useState(initial?.tipo ?? "compra");
  const [assetId, setAsset] = useState(initial?.assetId ?? "");
  const [currency, setCurrency] = useState(initial?.moeda ?? "BRL");
  const asset = assets.find((a) => a.id === assetId);
  const rule = MOVEMENT_RULES[type];
  const directed = rule.sinalQuantidade === "diferente_de_zero";
  const trade = type === "compra" || type === "venda";

  function chooseAsset(id: string) {
    setAsset(id);
    setCurrency(assets.find((a) => a.id === id)?.moeda ?? "BRL");
  }

  function chooseType(key: string) {
    const next = types.find((t) => t === key);
    if (!next) return;
    const requirement = MOVEMENT_RULES[next].ativo;
    if ((requirement === "obrigatorio" && assetId === CASH) ||
        (requirement === "so_renda_fixa" && asset && !fixed(asset))) chooseAsset("");
    setType(next);
  }

  return <>
    <Select name="tipo" value={type} change={chooseType} placeholder={false}>
      {types.map((key) => <option key={key} value={key}>{tipoLabels[key]}</option>)}
    </Select>
    <AccountSelect accounts={accounts} value={initial?.accountId} />
    <Field name="data" date required value={initial?.data} />
    <AssetSelect assets={rule.ativo === "so_renda_fixa" ? assets.filter(fixed) : assets}
      cash={rule.ativo !== "obrigatorio"} value={assetId} change={chooseAsset} />
    {assetId === CASH ? <Field name="moeda" value={currency} required /> :
      <div className="grid content-start gap-1.5 font-medium">Moeda
        <span className="control bg-muted">{asset ? currency : "—"}</span>
        <input type="hidden" name="moeda" value={currency} />
      </div>}
    {directed && <Select name="direcao" value={initial?.direcao}>
      <option value="entrada">Entrada</option><option value="saida">Saída</option>
    </Select>}
    {rule.sinalQuantidade !== "nula" && <Field name="quantidade" decimal value={initial?.quantidade}
      required={!(rule.quantidadeOpcionalEmRendaFixa && asset && fixed(asset))} />}
    {!directed && <Field name="valor" title={valueLabel(type)} decimal required value={initial?.valor} />}
    {trade && <>
      <Field name="precoUnitario" decimal value={initial?.precoUnitario} />
      <Field name="taxas" decimal value={initial?.taxas} />
    </>}
    {asset && fixed(asset) && <p className="warning col-span-full" role="status">
      Este lançamento não muda o saldo. Depois de salvar, atualize em Saldos.
    </p>}
  </>;
}

type TransferProps = Options & { initial?: TransferValues };

export function TransferForm(props: TransferProps) {
  const { initial } = props;
  return <EntryForm id={initial?.id} back="/lancamentos/transferencias"
    title={initial ? "Editar transferência" : "Nova transferência"}
    saveAction={initial ? updateTransfer : createTransfer}>
    <TransferFields {...props} />
  </EntryForm>;
}

function TransferFields({ accounts, assets, initial }: TransferProps) {
  const [assetId, setAsset] = useState(initial?.assetId ?? "");
  const asset = assets.find((a) => a.id === assetId);
  return <>
    <AccountSelect accounts={accounts} name="fromAccountId" value={initial?.fromAccountId} />
    <AccountSelect accounts={accounts} name="toAccountId" value={initial?.toAccountId} />
    <Field name="data" date required value={initial?.data} />
    <AssetSelect assets={assets} cash value={assetId} change={setAsset} />
    {assetId === CASH && <Field name="valor" title="Valor (BRL)" decimal required value={initial?.valor} />}
    {asset && <Field name="quantidade" decimal required value={initial?.quantidade} />}
    {asset && fixed(asset) && <p className="warning col-span-full" role="status">
      Esta transferência não muda os saldos. Depois de salvar, atualize as duas contas em Saldos.
    </p>}
  </>;
}

export function BalanceForm({ accounts, assets, initial }: Options & { initial?: BalanceValues }) {
  return <EntryForm id={initial?.id} back="/lancamentos/saldos"
    title={initial ? "Editar saldo" : "Atualizar saldo"}
    saveAction={initial ? updateBalanceSnapshot : createBalanceSnapshot}>
    <AccountSelect accounts={accounts} value={initial?.accountId} />
    <AssetSelect assets={assets.filter(fixed)} value={initial?.assetId} />
    <Field name="data" date required value={initial?.data} />
    <Field name="saldoInformado" decimal required value={initial?.saldoInformado} />
  </EntryForm>;
}
