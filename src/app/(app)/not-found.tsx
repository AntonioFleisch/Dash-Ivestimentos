import Link from "next/link";

export default function NotFound() {
  return (
    <section className="panel space-y-3 py-14 text-center">
      <h1>Página não encontrada nesta carteira.</h1>
      <Link href="/carteira" className="inline-block text-primary underline underline-offset-4">Voltar à Carteira</Link>
    </section>
  );
}
