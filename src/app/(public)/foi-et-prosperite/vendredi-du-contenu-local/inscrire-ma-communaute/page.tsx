import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { PageHero, Section } from "@/components/public/ui";
import { CommunityRegistrationForm } from "@/components/dcl/registration-forms";

export const metadata: Metadata = pageMetadata({
  title: "Je représente une communauté · Vendredi du Contenu Local",
  description: "Inscrivez votre communauté. Après vérification par l'Incubateur, elle reçoit son code.",
  path: "/foi-et-prosperite/vendredi-du-contenu-local/inscrire-ma-communaute",
});

export default function VendrediCommunautePage() {
  return (
    <>
      <PageHero
        eyebrow="Vendredi du Contenu Local"
        title="Je représente une communauté"
        lead="Inscrivez votre communauté. Après vérification par l'Incubateur, elle reçoit son code."
      />
      <Section>
        <CommunityRegistrationForm tradition="MUSULMAN_VENDREDI" />
      </Section>
    </>
  );
}
