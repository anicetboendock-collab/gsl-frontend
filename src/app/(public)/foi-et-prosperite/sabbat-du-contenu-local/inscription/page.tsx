import type { Metadata } from "next";
import { codeNotice } from "@/lib/dcl";
import { pageMetadata } from "@/lib/seo";
import { PageHero, Section } from "@/components/public/ui";
import { FideleRegistrationForm } from "@/components/dcl/registration-forms";

export const metadata: Metadata = pageMetadata({
  title: "Je suis fidèle, je m'inscris · Sabbat du Contenu Local",
  description: codeNotice("ADVENTISTE_SABBAT"),
  path: "/foi-et-prosperite/sabbat-du-contenu-local/inscription",
});

export default function SabbatInscriptionPage() {
  return (
    <>
      <PageHero
        eyebrow="Sabbat du Contenu Local"
        title="Je suis fidèle, je m'inscris"
        lead={codeNotice("ADVENTISTE_SABBAT")}
      />
      <Section>
        <FideleRegistrationForm tradition="ADVENTISTE_SABBAT" />
      </Section>
    </>
  );
}
