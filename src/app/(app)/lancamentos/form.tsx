"use client";

import Link from "next/link";
import { startTransition, useActionState, type ReactNode } from "react";
import { label } from "@/components/labels";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";
import { fieldLabels } from "./fields";

export type Operation = (data: FormData) => Promise<ActionResult>;

export function EntryForm({ id, saveAction, back, children, title }: {
  id?: string;
  saveAction: Operation;
  back: string;
  children: ReactNode;
  title: string;
}) {
  const [state, action, pending] = useActionState(async (previous: ActionResult & { version: number }, data: FormData) => {
    const result = await saveAction(data);
    // Remontar os campos só após sucesso também reinicia os selects controlados.
    return { ...result, version: result.ok ? previous.version + 1 : previous.version };
  }, { ok: false, mensagem: "", version: 0 });

  return (
    <form className="panel space-y-4" onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!pending) startTransition(() => action(new FormData(form)));
    }}>
      <h2>{title}</h2>
      <fieldset key={state.version} disabled={pending} className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {id && <input type="hidden" name="id" value={id} />}
        {children}
      </fieldset>
      {state.mensagem && <p role={state.ok ? "status" : "alert"}
        className={state.ok ? "text-primary" : "whitespace-pre-line text-destructive"}>{state.mensagem}</p>}
      <div className="flex items-center gap-4">
        <Button type="submit" size="lg" disabled={pending}>{pending ? "Salvando…" : "Salvar"}</Button>
        {id && <Link href={back} className="text-primary hover:underline">Voltar à lista</Link>}
      </div>
    </form>
  );
}

const fieldClass = "grid min-w-0 content-start gap-1.5 font-medium";
const control = "control min-w-0 w-full";

export function Field({ name, value, title, decimal, date, required }: {
  name: string; value?: string; title?: string; decimal?: boolean; date?: boolean; required?: boolean;
}) {
  return <label className={fieldClass}>
    {title ?? fieldLabels[name]}
    <input name={name} className={control} defaultValue={value} required={required}
      type={date ? "date" : "text"} min={date ? "1990-01-01" : undefined}
      inputMode={decimal ? "decimal" : undefined} />
  </label>;
}

export function Select({ name, value, change, options, children, placeholder = true }: {
  name: string; value?: string; change?: (value: string) => void;
  options?: string[]; children?: ReactNode; placeholder?: boolean;
}) {
  return <label className={fieldClass}>
    {fieldLabels[name]}
    <select className={control} name={name} required
      {...(change ? { value, onChange: (event) => change(event.target.value) } : { defaultValue: value ?? "" })}>
      {placeholder && <option value="">Escolha…</option>}
      {options?.map((key) => <option key={key} value={key}>{label(key)}</option>)}
      {children}
    </select>
  </label>;
}
