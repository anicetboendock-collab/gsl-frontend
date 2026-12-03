import type { Metadata } from "next";
import { FormPage } from "@/components/public-forms/page-layout";
import { NewsletterForm } from "@/components/public-forms/newsletter-form";
import { CourrielNote } from "@/components/public/service-notices";

export const metadata: Metadata = {
  title: "Recevoir nos messages par courriel",
  description: "Recevez les actualités du Programme Génération Contenu Local ou l'agenda des événements par courriel.",
};

export default async function NewsletterPage({ searchParams }: { searchParams: Promise<{ liste?: string }> }) {
  const { liste } = await searchParams;
  const list = liste === "agenda" ? "agenda" : "actualites";
  return (
    <FormPage
      title={list === "agenda" ? "Recevoir l'agenda par courriel" : "Recevoir les actualités par courriel"}
      intro={<CourrielNote objet="lettre" />}
    >
      <NewsletterForm initialList={list} defaultOpen />
    </FormPage>
  );
}
