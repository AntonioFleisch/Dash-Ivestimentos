"use client";

import { useRouter } from "next/navigation";
import { startTransition, useOptimistic } from "react";
import type { AllocationDimension } from "@/lib/domain/allocation";
import { dimensions } from "@/lib/domain/filters";
import { dimensionLabels } from "./labels";

export function DimensionSelect({ value, name }: { value: AllocationDimension; name: "alocacao" | "agrupar" }) {
  const router = useRouter();
  const [selected, setSelected] = useOptimistic<string>(value);
  return (
    <select aria-label={name === "agrupar" ? "Agrupar por" : "Alocação por"} className="control" value={selected}
      onChange={(event) => {
        const choice = event.target.value;
        const params = new URLSearchParams(window.location.search);
        params.set(name, choice);
        startTransition(() => {
          setSelected(choice);
          router.push("?" + params, { scroll: false });
        });
      }}>
      {dimensions.map((key) => <option key={key} value={key}>{dimensionLabels[key]}</option>)}
    </select>
  );
}
