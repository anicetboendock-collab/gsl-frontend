import type { Metadata } from "next";
import { MpmeDeclarationPage } from "@/components/ownership-registry/mpme";

export const metadata: Metadata = { title: "Déclaration des bénéficiaires effectifs" };

export default async function CompanyDeclarationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MpmeDeclarationPage id={id} base="/entreprise/propriete-reelle" />;
}
