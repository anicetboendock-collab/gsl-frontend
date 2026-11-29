import type { Metadata } from "next";
import { Section } from "@/components/public/ui";
import { TransparencyView } from "@/components/dcl/transparency";

export const metadata: Metadata = {
  title: "Page de transparence du projet · Foi et Prospérité",
  description: "Montant cible, montant réuni publié, tranches versées et jalons attestés.",
};

export default async function TransparencePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Section>
      <TransparencyView id={id} />
    </Section>
  );
}
