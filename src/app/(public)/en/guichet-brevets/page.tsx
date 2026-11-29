import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { canalParam } from "@/lib/canal-public";
import { GUICHET_BREVETS_EN_PATH, GUICHET_BREVETS_PATH } from "@/lib/guichet-brevets";
import { GuichetBrevetsPage } from "@/components/guichet-brevets/guichet-page";

/** Turnkey Patent Desk, English version of /guichet-brevets (note GCL-SITE-2026-11-RIT, chapitre 2.1 : « Langues »). */
export const metadata: Metadata = pageMetadata({
  title: "Turnkey Patent Desk",
  description:
    "Producing in Congo what Congo buys elsewhere. You hold a proven technology: we connect you with a qualified Congolese company to produce it in the DRC, and we support the transfer until it is mastered locally.",
  path: GUICHET_BREVETS_EN_PATH,
  locale: "en_GB",
  languages: { fr: GUICHET_BREVETS_PATH, en: GUICHET_BREVETS_EN_PATH },
});

export default async function Page({ searchParams }: { searchParams: Promise<{ canal?: string | string[] }> }) {
  const { canal } = await searchParams;
  return <GuichetBrevetsPage lang="en" canal={canalParam(canal)} />;
}
