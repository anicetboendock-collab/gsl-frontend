import type { Metadata } from "next";
import { MpmeRegistryPage } from "@/components/ownership-registry/mpme";

export const metadata: Metadata = { title: "Propriété réelle" };

export default function CompanyOwnershipPage() {
  return <MpmeRegistryPage base="/entreprise/propriete-reelle" />;
}
