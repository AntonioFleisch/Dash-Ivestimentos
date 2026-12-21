"use server";

import { createHash, timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { getAuthEnv } from "./env";
import { clearSessionCookie, getSession, requireSession, setSessionCookie } from "./session";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export async function login(
  _prevState: { erro: string | null },
  formData: FormData,
): Promise<{ erro: string | null }> {
  try {
    if (!(await getSession())) {
      const password = formData.get("password");
      const supplied = typeof password === "string" ? password : "";
      if (!timingSafeEqual(digest(supplied), digest(getAuthEnv().appPassword))) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        return { erro: "Senha incorreta." };
      }
      await setSessionCookie();
    }
  } catch {
    return { erro: "Senha incorreta." };
  }
  redirect("/");
}

export async function logout(): Promise<void> {
  await requireSession();
  await clearSessionCookie();
  redirect("/login");
}
