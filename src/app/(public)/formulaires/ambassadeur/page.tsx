import type { Metadata } from "next";
import { FormPage, FREE_NOTICE } from "@/components/public-forms/page-layout";
import { ConfiguredForm } from "@/components/public-forms/configured-form";

export const metadata: Metadata = {
  title: "Devenir ambassadeur",
  description: "Étudiants : candidatez pour devenir ambassadeur du Campus Tour de Génération Contenu Local dans votre établissement.",
};

export default function AmbassadeurPage() {
  return (
    <FormPage
      title="Devenir ambassadeur"
      badge="Gratuit"
      intro={<p>Le Campus Tour est gratuit pour les étudiants et pour toutes les universités.</p>}
      aside={
        <>
          <p>{FREE_NOTICE}</p>
        </>
      }
    >
      <ConfiguredForm slug="ambassadeur" defaultOpen />
    </FormPage>
  );
}
