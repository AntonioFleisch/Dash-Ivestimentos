import type { Fluxo, TipoMovimentacao } from "@/lib/domain/types";

export const tipoLabels: Record<TipoMovimentacao, string> = {
  compra: "Compra",
  venda: "Venda",
  aporte: "Aporte",
  resgate: "Resgate",
  provento: "Provento",
  taxa: "Taxa",
  transferencia: "Transferência",
  evento_corporativo: "Evento corporativo",
  ajuste_manual: "Ajuste manual",
};

export const fluxoLabels: Record<Fluxo, string> = {
  externo: "Externo",
  interno: "Interno",
  nenhum: "Nenhum",
};
