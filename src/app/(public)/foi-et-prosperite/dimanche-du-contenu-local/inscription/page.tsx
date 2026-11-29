import type { Metadata } from "next";
import { codeNotice } from "@/lib/dcl";
import { pageMetadata } from "@/lib/seo";
import { PageHero, Section } from "@/components/public/ui";
import { FideleRegistrationForm } from "@/components/dcl/registration-forms";

export const metadata: Metadata = pageMetadata({
  title: "Je suis fidèle, je m'inscris · Dimanche du Contenu Local",
  description: codeNotice("CHRETIEN_DIMANCHE"),
  path: "/foi-et-prosperite/dimanche-du-contenu-local/inscription",
});

export default function DimancheInscriptionPage() {
  return (
    <>
      <PageHero
        eyebrow="Dimanche du Contenu Local"
        title="Je suis fidèle, je m'inscris"
        lead={codeNotice("CHRETIEN_DIMANCHE")}
      />
      <Section>
        <FideleRegistrationForm tradition="CHRETIEN_DIMANCHE" />
      </Section>
    </>
  );
}
