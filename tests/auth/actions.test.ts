import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { login, logout } from "@/lib/auth/actions";
import { createSessionToken, requireSession, verifySessionToken } from "@/lib/auth/session";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const password = randomUUID();
const secret = randomUUID();
const jar = {
  get: vi.fn<() => { value: string } | undefined>(),
  set: vi.fn(),
  delete: vi.fn(),
};
const loginRedirect = { digest: expect.stringContaining(";/login;") };
const homeRedirect = { digest: expect.stringContaining(";/;") };

beforeEach(() => {
  vi.stubEnv("APP_PASSWORD", password);
  vi.stubEnv("SESSION_SECRET", secret);
  vi.mocked(cookies).mockResolvedValue(jar as unknown as Awaited<ReturnType<typeof cookies>>);
});

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

it("requireSession redireciona sem cookie ou com cookie inválido", async () => {
  await expect(requireSession()).rejects.toMatchObject(loginRedirect);
  jar.get.mockReturnValue({ value: "inválido" });
  await expect(requireSession()).rejects.toMatchObject(loginRedirect);
});

it("requireSession devolve a sessão válida", async () => {
  const value = await createSessionToken(new Date(), secret);
  jar.get.mockReturnValue({ value });
  await expect(requireSession()).resolves.toEqual({ expiresAt: expect.any(Date) });
  expect(jar.get).toHaveBeenCalledWith("session");
});

function submit(value: string) {
  const form = new FormData();
  form.set("password", value);
  return login({ erro: null }, form);
}

it("recusa senha incorreta após pelo menos 900 ms e não grava cookie", async () => {
  const start = performance.now();
  await expect(submit(password.slice(1))).resolves.toEqual({ erro: "Senha incorreta." });
  expect(performance.now() - start).toBeGreaterThanOrEqual(900);
  expect(jar.set).not.toHaveBeenCalled();
});

it.each(["production", "development"] as const)("grava cookie e redireciona em %s", async (mode) => {
  vi.stubEnv("NODE_ENV", mode);
  await expect(submit(password)).rejects.toMatchObject(homeRedirect);
  expect(jar.set).toHaveBeenCalledWith("session", expect.any(String), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 2592000,
    secure: mode === "production",
  });
  const token = jar.set.mock.calls[0]?.[1];
  expect(await verifySessionToken(token, new Date(), secret)).not.toBeNull();
});

it("mantém o erro genérico em caso de falha interna", async () => {
  vi.stubEnv("SESSION_SECRET", undefined);
  await expect(submit(password)).resolves.toEqual({ erro: "Senha incorreta." });
  expect(jar.set).not.toHaveBeenCalled();
});

it("logout exige sessão antes de apagar o cookie", async () => {
  await expect(logout()).rejects.toMatchObject(loginRedirect);
  expect(jar.delete).not.toHaveBeenCalled();
  jar.get.mockReturnValue({ value: await createSessionToken(new Date(), secret) });
  await expect(logout()).rejects.toMatchObject(loginRedirect);
  expect(jar.delete).toHaveBeenCalledWith("session");
});
