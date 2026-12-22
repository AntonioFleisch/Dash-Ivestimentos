"use client";

import { useRouter } from "next/navigation";
import type { AllocationDimension } from "@/lib/domain/allocation";
import { dimensions } from "@/lib/domain/filters";
import { dimensionLabels } from "./labels";

export function DimensionSelect({ value, name }: { value: AllocationDimension; name: "alocacao" | "agrupar" }) {
  const router = useRouter();
  return (
    <select aria-label={name === "agrupar" ? "Agrupar por" : "Alocação por"} className="control" value={value}
      onChange={(event) => {
        const params = new URLSearchParams(window.location.search);
        params.set(name, event.target.value);
        router.push("?" + params, { scroll: false });
      }}>
      {dimensions.map((key) => <option key={key} value={key}>{dimensionLabels[key]}</option>)}
    </select>
  );
}
