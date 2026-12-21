import { randomUUID } from "node:crypto";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createSessionToken } from "@/lib/auth/session";
import { config, proxy } from "@/proxy";

const secret = randomUUID();
const origin = "https://example.test";

beforeEach(() => {
  vi.stubEnv("APP_PASSWORD", randomUUID());
  vi.stubEnv("SESSION_SECRET", secret);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

it.each(["/", "/movimentacoes/exportar", "/login/privado", "/login-extra", "/carteira.rsc"])(
  "protege %s sem cookie",
  async (path) => {
    const url = origin + path;
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
    const response = await proxy(new NextRequest(url));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(origin + "/login");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  },
);

it.each(["/login", "/_next/static/chunks/a.js", "/_next/image", "/favicon.ico", "/imgs/icon.svg"])(
  "deixa %s fora do matcher",
  (path) => {
    expect(unstable_doesMiddlewareMatch({ config, url: origin + path })).toBe(false);
  },
);

it("libera /login sem sessão", async () => {
  const response = await proxy(new NextRequest(origin + "/login"));
  expect(response.headers.get("x-middleware-next")).toBe("1");
});

it("libera sessão válida sem cache e bloqueia se a configuração ficar inválida", async () => {
  const request = new NextRequest(origin);
  request.cookies.set("session", await createSessionToken(new Date(), secret));
  const response = await proxy(request);
  expect(response.headers.get("x-middleware-next")).toBe("1");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  vi.stubEnv("APP_PASSWORD", undefined);
  expect((await proxy(request)).headers.get("location")).toBe(origin + "/login");
});

it("bloqueia POST com sessão expirada ou assinatura inválida", async () => {
  const request = new NextRequest(origin, { method: "POST" });
  for (const token of [
    await createSessionToken(new Date(0), secret),
    await createSessionToken(new Date(), randomUUID()),
  ]) {
    request.cookies.set("session", token);
    expect((await proxy(request)).headers.get("location")).toBe(origin + "/login");
  }
});
