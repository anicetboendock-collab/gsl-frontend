import type { Metadata } from "next";
import { ElleFournitPartnersPage } from "@/components/elle-fournit/public/pages";
import { elleFournitMetadata } from "@/components/elle-fournit/public/metadata";

/** Onglet « Devenir partenaire » : annexe B et formulaire du chapitre 6 (en). */
export const metadata: Metadata = elleFournitMetadata("en", "partenaires");

export default function Page() {
  return <ElleFournitPartnersPage lang="en" />;
}
