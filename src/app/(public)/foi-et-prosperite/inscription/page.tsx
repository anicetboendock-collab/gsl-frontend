import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { Note, PageHero, Section } from "@/components/public/ui";
import { VoletChoice } from "@/components/dcl/volet-choice";
import { DCL_BASE } from "@/lib/dcl";

export const metadata: Metadata = pageMetadata({
  title: "Je suis fidèle, je m'inscris · Foi et Prospérité",
  description: "Choisissez votre volet avant de vous inscrire : Dimanche, Vendredi ou Sabbat du Contenu Local.",
  path: `${DCL_BASE}/inscription`,
});

/** Note GCL-SITE-2026-11-COR, 4.1 : choix du volet avant l'inscription du fidèle. */
export default function ChoixVoletFidelePage() {
  return (
    <>
      <PageHero eyebrow="Foi et Prospérité" title="Je suis fidèle, je m'inscris" lead="Choisissez d'abord votre volet." />
      <Section>
        <VoletChoice parcours="fidele" />
        <Note className="mt-6">Le volet choisi est enregistré dans votre profil.</Note>
      </Section>
    </>
  );
}
