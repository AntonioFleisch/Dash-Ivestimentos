import { dec, toDecimalString, type Decimal } from "./decimal";
import { cashEffect, validateTransferPair } from "./movements";
import type { Asset, DecimalString, IsoDate, Snapshot, Transaction } from "./types";

export function marketQuantity(
  transactions: Transaction[], accountId: string, assetId: string, refDate: IsoDate,
): DecimalString {
  let total = dec("0");
  for (const t of transactions) {
    if (t.data <= refDate && t.accountId === accountId && t.assetId === assetId && t.quantidade !== null) {
      total = total.plus(t.quantidade);
    }
  }
  return toDecimalString(total);
}

interface Cost {
  quantity: Decimal;
  total: Decimal;
}

function dailyOrder(type: Transaction["tipo"]): number {
  switch (type) {
    case "compra": return 1;
    case "transferencia": return 2;
    case "venda": return 3;
    default: return 0;
  }
}

// Custo médio diário, sem finalidade fiscal. Em cada data processamos compras,
// transferências e vendas, nessa ordem, com desempate por id crescente.
// Cada par é processado junto pelo menor id. Eventos e ajustes anulam o custo.
export function averageCost(
  transactions: Transaction[], accountId: string, assetId: string, refDate: IsoDate,
): DecimalString | null {
  const history = transactions
    .filter((t) => t.data <= refDate && t.assetId === assetId)
    .sort((a, b) =>
      a.data.localeCompare(b.data) ||
      dailyOrder(a.tipo) - dailyOrder(b.tipo) ||
      a.id.localeCompare(b.id),
    );
  const pairs = new Map<string, Transaction[]>();
  for (const t of history) {
    if (t.tipo === "transferencia" && t.transferRef) {
      const legs = pairs.get(t.transferRef) ?? [];
      legs.push(t);
      pairs.set(t.transferRef, legs);
    }
  }

  const costs = new Map<string, Cost | null>();
  function current(id: string) {
    return costs.has(id) ? costs.get(id) : { quantity: dec("0"), total: dec("0") };
  }

  function add(id: string, quantity: Decimal, total: Decimal | null) {
    const previous = current(id);
    costs.set(id, previous && total !== null ? {
      quantity: previous.quantity.plus(quantity), total: previous.total.plus(total),
    } : null);
  }

  function remove(id: string, quantity: Decimal): Decimal | null {
    const previous = current(id);
    if (!previous || previous.quantity.lt(quantity) || quantity.lte("0")) {
      costs.set(id, null);
      return null;
    }
    const removed = previous.quantity.eq(quantity)
      ? previous.total
      : previous.total.times(quantity).div(previous.quantity);
    costs.set(id, {
      quantity: previous.quantity.minus(quantity), total: previous.total.minus(removed),
    });
    return removed;
  }

  for (const t of history) {
    const id = t.accountId;
    switch (t.tipo) {
      case "compra":
        if (t.quantidade === null || t.valor === null) costs.set(id, null);
        else add(id, dec(t.quantidade), dec(t.valor).plus(t.taxas ?? "0"));
        break;
      case "venda":
        if (t.quantidade === null) costs.set(id, null);
        else remove(id, dec(t.quantidade).negated());
        break;
      case "evento_corporativo":
      case "ajuste_manual":
        costs.set(id, null);
        break;
      case "transferencia": {
        const legs = t.transferRef && pairs.get(t.transferRef);
        if (!legs || legs.length !== 2 || !legs[0] || !legs[1] ||
            validateTransferPair(legs[0], legs[1]).length || t.quantidade === null) {
          costs.set(id, null);
          break;
        }
        if (t !== legs[0]) break;
        const q = dec(t.quantidade);
        const [from, to] = q.lt("0") ? [id, legs[1].accountId] : [legs[1].accountId, id];
        add(to, q.abs(), remove(from, q.abs()));
        break;
      }
    }
  }
  const result = costs.get(accountId);
  return result && result.quantity.gt("0") ? toDecimalString(result.total.div(result.quantity)) : null;
}

export function latestSnapshot(
  snapshots: Snapshot[], accountId: string, assetId: string, refDate: IsoDate,
): Snapshot | null {
  let latest: Snapshot | null = null;
  for (const s of snapshots) {
    if (s.data > refDate || s.accountId !== accountId || s.assetId !== assetId) continue;
    if (!latest || s.data > latest.data) {
      latest = s;
    } else if (s.data === latest.data && (
      s.connectorId < latest.connectorId ||
      (s.connectorId === latest.connectorId && s.id < latest.id)
    )) {
      latest = s;
    }
  }
  return latest;
}

export function cashBalance(
  transactions: Transaction[], assets: Asset[], accountId: string, moeda: string, refDate: IsoDate,
): DecimalString {
  const classes = new Map(assets.map((a) => [a.id, a.classe]));
  let total = dec("0");
  for (const t of transactions) {
    if (t.data <= refDate && t.accountId === accountId && t.moeda === moeda) {
      total = total.plus(cashEffect(t, t.assetId === null ? null : classes.get(t.assetId) ?? null));
    }
  }
  return toDecimalString(total);
}
