import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { InternationalDesk } from "@/components/public/international-desk";

/** Fiche B3 « Guichet international — Transfert de technologie » (version française). */
export const metadata: Metadata = pageMetadata({
  title: "Guichet international : Transfert de technologie",
  description:
    "Votre technologie a fait ses preuves ailleurs. Faites-la produire au Congo : le Guichet international relie les détenteurs de technologies éprouvées aux besoins réels des industriels congolais.",
  path: "/guichet-international",
  languages: { fr: "/guichet-international", en: "/en/international-desk" },
});

export default function GuichetInternationalPage() {
  return <InternationalDesk lang="fr" />;
}
