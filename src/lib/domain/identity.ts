import { createHash } from "node:crypto";
import type { ConnectorId } from "./types";

// Gerar só na criação. Edições preservam a identidade original da fonte.
export function transactionHash({ connectorId, accountId, sourceRef }: {
  connectorId: ConnectorId;
  accountId: string;
  sourceRef: string;
}): string {
  return createHash("sha256").update(`v1|${connectorId}|${accountId}|${sourceRef}`).digest("hex");
}
