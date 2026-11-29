import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { canalParam } from "@/lib/canal-public";
import { GUICHET_BREVETS_EN_PATH, GUICHET_BREVETS_PATH } from "@/lib/guichet-brevets";
import { GuichetBrevetsPage } from "@/components/guichet-brevets/guichet-page";

/**
 * Guichet Brevets Clé en Main (note GCL-SITE-2026-11-RIT, chapitre 2.1). Adresse des QR codes des documents du guichet
 * (/guichet-brevets?canal=PB-FR, PBC-FR, PB-EN, PBC-EN, SY-AR, SY-ZH, TT-FR) : répond avec ou sans paramètre.
 */
export const metadata: Metadata = pageMetadata({
  title: "Guichet Brevets Clé en Main",
  description:
    "Produire au Congo ce que le Congo achète ailleurs. Vous détenez une technologie éprouvée : nous vous mettons en relation avec une entreprise congolaise qualifiée pour la produire en RDC, et nous accompagnons le transfert jusqu'à la maîtrise locale.",
  path: GUICHET_BREVETS_PATH,
  languages: { fr: GUICHET_BREVETS_PATH, en: GUICHET_BREVETS_EN_PATH },
});

export default async function Page({ searchParams }: { searchParams: Promise<{ canal?: string | string[] }> }) {
  const { canal } = await searchParams;
  return <GuichetBrevetsPage lang="fr" canal={canalParam(canal)} />;
}
