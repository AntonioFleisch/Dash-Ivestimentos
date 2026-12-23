import { notFound } from "next/navigation";
import { sections, type Section } from "../entry-lists";
import { Entries } from "../entries";

export default async function SectionPage({ params, searchParams }: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ editar?: string | string[] }>;
}) {
  const { section } = await params;
  const { editar } = await searchParams;
  if (!Object.hasOwn(sections, section) || Array.isArray(editar)) notFound();
  return <Entries section={section as Section} edit={editar} />;
}
