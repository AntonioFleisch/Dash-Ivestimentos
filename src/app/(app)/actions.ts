"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { requireSession } from "@/lib/auth/session";
import { parsePortfolioId } from "@/lib/portfolio";
import { PORTFOLIO_COOKIE } from "@/lib/portfolio-selection";

export async function selectPortfolio(formData: FormData): Promise<void> {
  await requireSession();
  const portfolio = parsePortfolioId(formData.get("portfolioId"));
  if (!portfolio) throw new Error("Carteira inválida.");
  (await cookies()).set(PORTFOLIO_COOKIE, portfolio, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/",
  });
  revalidatePath("/", "layout");
}
