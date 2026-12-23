"use client";

import { useState } from "react";
import { suggestExposicao, suggestNatureza } from "@/lib/domain/classification";
import { filterValues } from "@/lib/domain/filters";
import type { AccountValues, AssetValues } from "./initial-values";
import { createAccount, createAsset, updateAccount, updateAsset } from "./actions";
import { EntryForm, Field, Select } from "./form";

export function AccountForm({ initial }: { initial?: AccountValues }) {
  return <EntryForm id={initial?.id} back="/lancamentos/contas" saveAction={initial ? updateAccount : createAccount}
    title={initial ? "Editar conta" : "Nova conta"}>
    <Select name="institutionId" options={filterValues.agrupamento} value={initial?.institutionId} />
    <Field name="descricao" value={initial?.descricao} required />
    <Field name="custodiante" value={initial?.custodiante} />
  </EntryForm>;
}

export function AssetForm({ initial }: { initial?: AssetValues }) {
  return <EntryForm id={initial?.id} back="/lancamentos/aplicacoes" saveAction={initial ? updateAsset : createAsset}
    title={initial ? "Editar aplicação" : "Nova aplicação"}>
    <Field name="nome" value={initial?.nome} required />
    <Field name="ticker" value={initial?.ticker} />
    <Field name="moeda" value={initial?.moeda ?? "BRL"} required />
    <Classification initial={initial} />
    <Field name="mercado" value={initial?.mercado} />
    <Field name="isin" value={initial?.isin} />
    <Field name="emissor" value={initial?.emissor} />
    <Field name="vencimento" date value={initial?.vencimento} />
    <Field name="taxaContratada" decimal value={initial?.taxaContratada} />
    <Field name="percentualIndexador" decimal value={initial?.percentualIndexador} />
    <Field name="spread" decimal value={initial?.spread} />
  </EntryForm>;
}

const classes = filterValues.classe.filter((key) => key !== "caixa");
const indices = filterValues.indexador.filter((key) => key !== "nao_aplicavel");

function Classification({ initial }: { initial?: AssetValues }) {
  const [assetClass, setClass] = useState<string>(initial?.classe ?? "");
  const [nature, setNature] = useState<string>(initial?.natureza ?? "");
  const [exposure, setExposure] = useState<string>(initial?.exposicao ?? "");
  function choose(value: string) {
    const selected = classes.find((key) => key === value);
    setClass(value);
    setNature(selected ? suggestNatureza(selected) : "");
    setExposure(selected ? suggestExposicao(selected) : "");
  }
  return <>
    <Select name="classe" options={classes} value={assetClass} change={choose} />
    <Select name="natureza" options={filterValues.natureza} value={nature} change={setNature} />
    <Select name="exposicao" options={filterValues.exposicao} value={exposure} change={setExposure} />
    {nature === "renda_fixa" && <Select name="indexador" options={indices}
      value={initial?.indexador || "desconhecido"} placeholder={false} />}
  </>;
}
