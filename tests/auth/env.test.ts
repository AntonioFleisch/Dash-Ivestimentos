import { afterEach, expect, it, vi } from "vitest";
import { register } from "@/instrumentation";
import { validateAuthEnv } from "@/lib/auth/env";

const env = { APP_PASSWORD: "p".repeat(20), SESSION_SECRET: "s".repeat(32) };

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("aceita os limites de 20 e 32 caracteres", () => {
  expect(validateAuthEnv(env)).toEqual({
    appPassword: env.APP_PASSWORD,
    sessionSecret: env.SESSION_SECRET,
  });
});

it.each([
  ["APP_PASSWORD", 20],
  ["SESSION_SECRET", 32],
] as const)("rejeita %s ausente ou curta sem revelar o valor", (name, minimum) => {
  for (const value of [undefined, env[name].slice(1)]) {
    expect(() => validateAuthEnv({ ...env, [name]: value })).toThrow(
      new Error(`${name} deve ter pelo menos ${minimum} caracteres.`),
    );
  }
});

it("impede a inicialização com segredos inválidos no runtime Node.js", async () => {
  vi.stubEnv("APP_PASSWORD", undefined);
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const exit = vi.spyOn(process, "exit").mockImplementation(() => {
    throw new Error("exit");
  });
  await expect(register()).rejects.toThrow("exit");
  expect(exit).toHaveBeenCalledWith(1);
  expect(log).toHaveBeenCalledWith("APP_PASSWORD deve ter pelo menos 20 caracteres.");
  vi.stubEnv("NEXT_RUNTIME", "edge");
  await expect(register()).resolves.toBeUndefined();
});
