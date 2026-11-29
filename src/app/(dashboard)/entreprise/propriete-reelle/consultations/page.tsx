import type { Metadata } from "next";
import { ConsultationHome } from "@/components/ownership-registry/consultation";

export const metadata: Metadata = { title: "Propriété réelle des fournisseurs" };

export default function CompanyConsultationsPage() {
  return <ConsultationHome base="/entreprise/propriete-reelle/consultations" />;
}
