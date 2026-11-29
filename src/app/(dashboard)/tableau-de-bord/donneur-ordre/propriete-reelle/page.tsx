import type { Metadata } from "next";
import { ConsultationHome } from "@/components/ownership-registry/consultation";

export const metadata: Metadata = { title: "Propriété réelle des fournisseurs" };

export default function PrincipalOwnershipPage() {
  return <ConsultationHome base="/tableau-de-bord/donneur-ordre/propriete-reelle" />;
}
