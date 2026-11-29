import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { PageHero, Section } from "@/components/public/ui";
import { CommunityRegistrationForm } from "@/components/dcl/registration-forms";

export const metadata: Metadata = pageMetadata({
  title: "Je représente une communauté · Sabbat du Contenu Local",
  description: "Inscrivez votre communauté. Après vérification par l'Incubateur, elle reçoit son code.",
  path: "/foi-et-prosperite/sabbat-du-contenu-local/inscrire-ma-communaute",
});

export default function SabbatCommunautePage() {
  return (
    <>
      <PageHero
        eyebrow="Sabbat du Contenu Local"
        title="Je représente une communauté"
        lead="Inscrivez votre communauté. Après vérification par l'Incubateur, elle reçoit son code."
      />
      <Section>
        <CommunityRegistrationForm tradition="ADVENTISTE_SABBAT" />
      </Section>
    </>
  );
}
