import type { Metadata } from "next";
import { FormPage } from "@/components/public-forms/page-layout";
import { NewsletterTokenAction } from "@/components/public-forms/newsletter-form";

export const metadata: Metadata = { title: "Me désinscrire", robots: { index: false } };

export default async function NewsletterUnsubscribePage({ searchParams }: { searchParams: Promise<{ jeton?: string }> }) {
  const { jeton } = await searchParams;
  return (
    <FormPage title="Me désinscrire" intro={<p>Cliquez sur le bouton pour ne plus recevoir nos messages par courriel.</p>}>
      <NewsletterTokenAction token={jeton ?? null} action="desinscrire" />
    </FormPage>
  );
}
