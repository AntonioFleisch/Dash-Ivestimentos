import { CircleAlert, Clock3 } from "lucide-react";
import { isFixedIncomeClass, isMarketClass } from "@/lib/domain/classification";
import { formatBRL, formatDate, formatQuantity } from "@/lib/domain/format";
import type { Alert, PositionValuation } from "@/lib/domain/valuation";
import { label, PositionName, positionValue, shareLabel } from "./portfolio";

export function alertMessage(alert: Alert) {
  switch (alert.tipo) {
    case "caixa_negativo": return "Saldo calculado negativo — faltam movimentações de depósito";
    case "quantidade_negativa": return "Quantidade negativa";
    case "divergencia_snapshot": return "Quantidade divergente em " + formatDate(alert.data);
    case "sem_preco": return "Preço indisponível";
    case "sem_saldo": return "Saldo não informado";
    case "desatualizado": return "Desatualizado · " + formatDate(alert.desde);
  }
}

function dash(reason: string) {
  return <span className="relative text-muted-foreground" title={reason}>—<span className="sr-only">{reason}</span></span>;
}

const notApplicable = dash("Não aplicável");
const notCalculable = dash("Não calculável");

export function PositionRow({ p, custodian, total, account }: {
  p: PositionValuation; custodian: string; total: string; account?: string;
}) {
  const cash = p.tipo === "caixa";
  const fixed = isFixedIncomeClass(p.classificacao.classe);
  const reference = fixed ? p.valor : p.precoUnitario;
  const group = label(p.agrupamento);
  const stale = p.alertas.find((a) => a.tipo === "desatualizado");
  return (
    <tr>
      <td className="min-w-48 max-w-72 text-left whitespace-normal">
        <PositionName position={p} account={account} />
        {p.alertas.filter((a) => a.tipo !== "desatualizado").map((a, i) =>
          <p key={i} className="warning mt-1"><CircleAlert size={14} />{alertMessage(a)}</p>)}
        {p.status === "nao_avaliada_brl" && <p className="warning">Sem conversão para BRL</p>}
      </td>
      <td className="text-left">{label(p.classificacao.classe)}</td>
      <td className="text-left">{group}
        {custodian !== group && <span className="block text-xs text-muted-foreground">Custódia · {custodian}</span>}
      </td>
      <td>{p.quantidade !== null ? formatQuantity(p.quantidade) : cash || fixed ? notApplicable : "Indisponível"}</td>
      <td title="Não é custo fiscal">
        {p.precoMedio !== null && p.moeda === "BRL" ? formatBRL(p.precoMedio)
          : isMarketClass(p.classificacao.classe) ? notCalculable : notApplicable}
      </td>
      <td>
        {cash ? notApplicable : positionValue(p.status === "nao_avaliada_brl" ? null : reference)}
        {!cash && p.dataValor && !stale && <span className="block text-xs text-muted-foreground">{formatDate(p.dataValor)}</span>}
        {stale && <span className="warning mt-1 justify-end"><Clock3 size={13} />{alertMessage(stale)}</span>}
      </td>
      <td className="font-semibold">{positionValue(p.valor)}</td>
      <td>{shareLabel(p.valor, total)}</td>
    </tr>
  );
}
