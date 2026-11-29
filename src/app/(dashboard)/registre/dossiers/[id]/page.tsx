import type { Metadata } from "next";
import { DossierPage } from "@/components/ownership-registry/internal";

export const metadata: Metadata = { title: "Dossier du Registre", robots: { index: false } };

export default async function RegistreDossierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DossierPage id={id} />;
}
