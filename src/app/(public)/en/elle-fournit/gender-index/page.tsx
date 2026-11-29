import type { Metadata } from "next";
import { ElleFournitIndexPage } from "@/components/elle-fournit/public/pages";
import { elleFournitMetadata } from "@/components/elle-fournit/public/metadata";

/** Méthode de l'Indice Genre du Contenu Local (bloc 7, annexe C.3, chapitre 7, classeur GCL-EF-CL-2026-01) (en). */
export const metadata: Metadata = elleFournitMetadata("en", "indice");

export default function Page() {
  return <ElleFournitIndexPage lang="en" />;
}
