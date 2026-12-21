import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  if (await getSession()) redirect("/");

  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/50 px-5 py-10">
      <section className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-sm sm:p-8">
        <h1 className="text-xl font-semibold tracking-tight">Dashboard de Investimentos</h1>
        <LoginForm />
      </section>
    </main>
  );
}
