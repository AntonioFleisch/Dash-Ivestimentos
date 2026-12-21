import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "@/lib/auth/session";

const secret = randomUUID();
const now = new Date("2026-01-01T12:00:00Z");
const expiresAt = new Date("2026-01-31T12:00:00Z");

it("assina a expiração em segundos e aceita o token por 30 dias", async () => {
  const token = await createSessionToken(now, secret);
  expect(token.split(".").slice(0, 2)).toEqual(["v1", String(expiresAt.getTime() / 1000)]);
  expect(await verifySessionToken(token, now, secret)).toEqual({ expiresAt });
  expect(await verifySessionToken(token, expiresAt, secret)).toBeNull();
  expect(await verifySessionToken(token, new Date(expiresAt.getTime() + 1000), secret)).toBeNull();
});

it("recusa alterações na assinatura, na expiração ou no segredo", async () => {
  const token = await createSessionToken(now, secret);
  const [version, expires, signature] = token.split(".");
  const changed = signature?.replace(/^./, (char) => (char === "a" ? "b" : "a"));
  const tampered = `${version}.${expires}.${changed}`;
  const extended = `${version}.${Number(expires) + 1}.${signature}`;
  expect(await verifySessionToken(tampered, now, secret)).toBeNull();
  expect(await verifySessionToken(extended, now, secret)).toBeNull();
  expect(await verifySessionToken(token, now, randomUUID())).toBeNull();
});

it.each([undefined, "", "v1", "v1.123.", "v1.abc.def", "v1.9999999999.***", "a.b.c.d"])(
  "recusa token ausente ou inválido (%s)",
  async (token) => {
    expect(await verifySessionToken(token, now, secret)).toBeNull();
  },
);
