import type { Metadata } from "next";
import { codeNotice } from "@/lib/dcl";
import { pageMetadata } from "@/lib/seo";
import { PageHero, Section } from "@/components/public/ui";
import { FideleRegistrationForm } from "@/components/dcl/registration-forms";

export const metadata: Metadata = pageMetadata({
  title: "Je suis fidèle, je m'inscris · Vendredi du Contenu Local",
  description: codeNotice("MUSULMAN_VENDREDI"),
  path: "/foi-et-prosperite/vendredi-du-contenu-local/inscription",
});

export default function VendrediInscriptionPage() {
  return (
    <>
      <PageHero
        eyebrow="Vendredi du Contenu Local"
        title="Je suis fidèle, je m'inscris"
        lead={codeNotice("MUSULMAN_VENDREDI")}
      />
      <Section>
        <FideleRegistrationForm tradition="MUSULMAN_VENDREDI" />
      </Section>
    </>
  );
}
