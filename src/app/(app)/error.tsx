"use client";

import { Button } from "@/components/ui/button";

export default function DashboardError({ retry }: { retry: () => void }) {
  return (
    <section className="panel space-y-4" role="alert">
      <h1>Não foi possível carregar os dados.</h1>
      <Button onClick={() => retry()}>Tentar novamente</Button>
    </section>
  );
}
