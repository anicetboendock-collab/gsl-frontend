import type { Metadata } from "next";
import { FormPage } from "@/components/public-forms/page-layout";
import { ManifestoConfirm } from "@/components/manifeste/sign-form";

export const metadata: Metadata = { title: "Confirmer ma signature du Manifeste", robots: { index: false } };

/** Lien envoyé par courriel après la signature (usage unique, 72 heures). */
export default async function ManifesteConfirmationPage({ searchParams }: { searchParams: Promise<{ jeton?: string }> }) {
  const { jeton } = await searchParams;
  return (
    <FormPage
      title="Confirmer ma signature du Manifeste"
      intro={<p>Cliquez sur le bouton pour confirmer votre adresse. Votre signature sera ensuite examinée par l&apos;Incubateur avant sa publication.</p>}
    >
      <ManifestoConfirm token={jeton ?? null} />
    </FormPage>
  );
}
