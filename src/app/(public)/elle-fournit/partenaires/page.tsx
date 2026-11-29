import type { Metadata } from "next";
import { ElleFournitPartnersPage } from "@/components/elle-fournit/public/pages";
import { elleFournitMetadata } from "@/components/elle-fournit/public/metadata";

/** Onglet « Devenir partenaire » : annexe B et formulaire du chapitre 6 (fr). */
export const metadata: Metadata = elleFournitMetadata("fr", "partenaires");

export default function Page() {
  return <ElleFournitPartnersPage lang="fr" />;
}
