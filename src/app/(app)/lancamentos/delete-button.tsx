"use client";

import { startTransition, useActionState } from "react";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { Operation } from "./form";

export function DeleteButton({ id, description, pair, deleteAction }: {
  id: string; description: string; pair: boolean; deleteAction: Operation;
}) {
  const [result, action, pending] = useActionState(
    (_: unknown, data: FormData) => deleteAction(data), null,
  );

  return <AlertDialog>
    <AlertDialogTrigger render={<Button variant="ghost" size="sm" className="text-destructive" />}>
      Excluir
    </AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{pair ? "Excluir transferência?" : "Excluir registro?"}</AlertDialogTitle>
        <AlertDialogDescription className="wrap-anywhere">
          {description}. {pair && "As duas pernas da transferência serão excluídas juntas."}
        </AlertDialogDescription>
      </AlertDialogHeader>
      {result && !result.ok && <p role="alert" className="text-sm text-destructive">{result.mensagem}</p>}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
        <Button variant="destructive" disabled={pending} onClick={() => {
          const data = new FormData();
          data.set("id", id);
          startTransition(() => action(data));
        }}>{pending ? "Excluindo…" : "Confirmar exclusão"}</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
