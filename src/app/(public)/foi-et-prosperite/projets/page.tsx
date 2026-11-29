import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { Note, PageHero, Section } from "@/components/public/ui";
import { PublicProjects } from "@/components/dcl/transparency";
import { GCL_NE_RECOIT_PAS } from "@/lib/dcl";

export const metadata: Metadata = pageMetadata({
  title: "Projets présentés aux levées de fonds · Foi et Prospérité",
  description: "Chaque donateur peut suivre en ligne le projet qu'il soutient.",
  path: "/foi-et-prosperite/projets",
});

export default function ProjetsPublicsPage() {
  return (
    <>
      <PageHero eyebrow="Foi et Prospérité" title="Projets présentés aux levées de fonds" lead="Chaque donateur peut suivre en ligne le projet qu'il soutient." />
      <Section>
        <PublicProjects />
        <Note className="mt-10">{GCL_NE_RECOIT_PAS}</Note>
      </Section>
    </>
  );
}
