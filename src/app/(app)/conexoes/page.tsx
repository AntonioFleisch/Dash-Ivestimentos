import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { label } from "@/components/labels";
import { buttonVariants } from "@/components/ui/button";
import { GENERIC_ERROR } from "@/lib/action-result";
import { requireSession } from "@/lib/auth/session";
import { getConnector } from "@/lib/connectors/registry";
import { listSyncRuns, type ConnectorStatus } from "@/lib/connectors/sync-runs";
import { getDb } from "@/lib/db/client";
import { getConnectorOverview, portfolioHasData } from "@/lib/db/queries";
import type { SyncRunRow } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/domain/format";
import type { ConnectorId } from "@/lib/domain/types";
import { getSelectedPortfolio } from "@/lib/portfolio-selection";
import { DeleteDemoForm, SyncForm, UploadForm } from "./forms";

const capacities = {
  disponivel: "Disponível", nao_implementado: "Não implementado", nao_configurado: "Não configurado",
};
const results = {
  em_processamento: "Em processamento", sucesso: "Sucesso", erro: "Erro", nao_implementado: "Não implementado",
};

function Status({ status }: { status: ConnectorStatus }) {
  const { ultimaTentativa, ultimoSucesso, erroRecente, registrosProcessados } = status;
  const success = ultimoSucesso?.finalizadoEm ?? ultimoSucesso?.iniciadoEm;
  return (
    <dl className="grid content-center gap-2 border-t pt-4 text-sm sm:grid-cols-2 sm:gap-4 md:border-t-0 md:border-l md:pt-0 md:pl-5">
      {[
        ["Último resultado", ultimaTentativa ? results[ultimaTentativa.resultado] : "Sem execução"],
        ["Registros processados", registrosProcessados ?? "—"],
        ["Última tentativa", ultimaTentativa ? formatDateTime(ultimaTentativa.iniciadoEm.toISOString()) : "Nunca"],
        ["Último sucesso", success ? formatDateTime(success.toISOString()) : "Nunca"],
        ["Erro recente", erroRecente ?? "Nenhum"],
      ].map(([name, value]) => (
        <div key={name} className="flex flex-wrap justify-between gap-1 last:col-span-full sm:block">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function History({ runs }: { runs: SyncRunRow[] }) {
  return (
    <section className="panel space-y-3">
      <h2>Histórico de execuções</h2>
      {runs.length === 0 ? <p className="text-muted-foreground">Nenhuma execução nesta carteira.</p> : (
        <ol className="divide-y">
          {runs.map((run) => (
            <li key={run.id} className="grid gap-1 py-3 sm:grid-cols-[1fr_auto_auto] sm:gap-5">
              <span className="font-medium">{getConnector(run.connectorId as ConnectorId).nome}</span>
              <span>{results[run.resultado]}</span>
              <time className="text-muted-foreground" dateTime={run.iniciadoEm.toISOString()}>
                {formatDateTime(run.iniciadoEm.toISOString())}
              </time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default async function Connections() {
  await requireSession();
  const portfolio = await getSelectedPortfolio();
  const db = getDb();
  const isDemo = portfolio === "demo";
  const selected = getConnectorOverview(db, portfolio);
  const [overview, demo, hasDemo, runs] = await Promise.all([
    selected, isDemo ? selected : getConnectorOverview(db, "demo"),
    portfolioHasData(db, "demo"), listSyncRuns(db, portfolio, 10),
  ]);
  const connectors = [
    ...overview.filter(({ connector }) => connector.id !== "demo"),
    ...demo.filter(({ connector }) => connector.id === "demo"),
  ];

  return (
    <>
      <h1>Conexões</h1>
      {connectors.map(({ connector, capabilities, status }) => {
        const { id, nome } = connector;
        const { capacidade, instituicoes, descricao } = capabilities;
        return (
          <section key={id} className="panel grid gap-5 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2>{nome}</h2>
                <span className={capacidade === "disponivel"
                  ? "rounded-md bg-highlight px-2 py-1 text-xs font-medium text-primary" : "warning"}>
                  {capacities[capacidade]}
                </span>
              </div>
              <p className="text-xs font-medium text-muted-foreground">{instituicoes.map(label).join(" · ")}</p>
              <p>{descricao}</p>
              {id === "b3_import" && <UploadForm key={portfolio} disabled={isDemo} genericError={GENERIC_ERROR} />}
              {id === "mercado_bitcoin" && <SyncForm key={portfolio} disabled={isDemo} />}
              {isDemo && (id === "b3_import" || id === "mercado_bitcoin") && (
                <p className="text-xs text-muted-foreground">Disponível na carteira pessoal.</p>
              )}
              {id === "demo" && <DeleteDemoForm empty={!hasDemo} />}
            </div>
            {id === "manual" ? (
              <Link href="/lancamentos" prefetch={false} className={buttonVariants({ className: "place-self-start md:place-self-center" })}>
                Lançar manualmente <ArrowUpRight aria-hidden />
              </Link>
            ) : <Status status={status} />}
          </section>
        );
      })}
      <History runs={runs} />
    </>
  );
}
