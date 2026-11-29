import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { Note, PageHero, Section } from "@/components/public/ui";
import { VoletChoice } from "@/components/dcl/volet-choice";
import { DCL_BASE } from "@/lib/dcl";

export const metadata: Metadata = pageMetadata({
  title: "Je représente une communauté · Foi et Prospérité",
  description: "Choisissez le volet de votre communauté avant de l'inscrire : Dimanche, Vendredi ou Sabbat du Contenu Local.",
  path: `${DCL_BASE}/inscrire-ma-communaute`,
});

/** Note GCL-SITE-2026-11-COR, 4.1 : choix du volet avant l'inscription de la communauté. */
export default function ChoixVoletCommunautePage() {
  return (
    <>
      <PageHero eyebrow="Foi et Prospérité" title="Je représente une communauté" lead="Choisissez d'abord le volet de votre communauté." />
      <Section>
        <VoletChoice parcours="communaute" />
        <Note className="mt-6">Le volet choisi est enregistré dans le profil de votre communauté.</Note>
      </Section>
    </>
  );
}
