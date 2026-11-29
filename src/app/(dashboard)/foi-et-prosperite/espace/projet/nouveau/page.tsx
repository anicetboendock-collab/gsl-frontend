import type { Metadata } from "next";
import { ProjectWizard } from "@/components/dcl/fidele";

export const metadata: Metadata = { title: "Soumettre mon projet · Foi et Prospérité" };

export default async function SoumettreProjetPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  return <ProjectWizard projetId={id} />;
}
