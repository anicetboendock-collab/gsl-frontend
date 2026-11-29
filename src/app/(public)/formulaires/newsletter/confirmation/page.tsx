import type { Metadata } from "next";
import { FormPage } from "@/components/public-forms/page-layout";
import { NewsletterTokenAction } from "@/components/public-forms/newsletter-form";

export const metadata: Metadata = { title: "Confirmer mon inscription", robots: { index: false } };

export default async function NewsletterConfirmationPage({ searchParams }: { searchParams: Promise<{ jeton?: string }> }) {
  const { jeton } = await searchParams;
  return (
    <FormPage title="Confirmer mon inscription" intro={<p>Cliquez sur le bouton pour confirmer votre inscription.</p>}>
      <NewsletterTokenAction token={jeton ?? null} action="confirmer" />
    </FormPage>
  );
}
