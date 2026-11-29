import type { Metadata } from "next";
import { ConsultationPage } from "@/components/ownership-registry/consultation";

export const metadata: Metadata = { title: "Consultation contrôlée", robots: { index: false } };

export default async function PrincipalConsultationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ConsultationPage id={id} base="/tableau-de-bord/donneur-ordre/propriete-reelle" />;
}
