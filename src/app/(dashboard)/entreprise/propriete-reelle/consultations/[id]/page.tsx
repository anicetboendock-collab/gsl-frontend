import type { Metadata } from "next";
import { ConsultationPage } from "@/components/ownership-registry/consultation";

export const metadata: Metadata = { title: "Consultation contrôlée", robots: { index: false } };

export default async function CompanyConsultationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ConsultationPage id={id} base="/entreprise/propriete-reelle/consultations" />;
}
