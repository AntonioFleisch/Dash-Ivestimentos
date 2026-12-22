import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { selectPortfolio } from "@/app/(app)/actions";
import { requireSession } from "@/lib/auth/session";

const { set, revalidatePath } = vi.hoisted(() => ({ set: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set }) }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));

function select(id: string) {
  const data = new FormData();
  data.set("portfolioId", id);
  return selectPortfolio(data);
}

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { vi.unstubAllEnvs(); });

it("sem sessão não grava nem revalida", async () => {
  vi.mocked(requireSession).mockRejectedValueOnce(new Error("Sem sessão"));
  await expect(select("demo")).rejects.toThrow("Sem sessão");
  expect(set).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});

it("rejeita carteira desconhecida antes de gravar", async () => {
  await expect(select("outra")).rejects.toThrow("Carteira inválida");
  expect(set).not.toHaveBeenCalled();
});

it.each(["production", "development"])("define cookie e revalida o layout em %s", async (env) => {
  vi.stubEnv("NODE_ENV", env);
  await select("pessoal");
  expect(requireSession).toHaveBeenCalledOnce();
  expect(set).toHaveBeenCalledWith("carteira", "pessoal", {
    httpOnly: true, sameSite: "lax", path: "/", secure: env === "production",
  });
  expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
});
