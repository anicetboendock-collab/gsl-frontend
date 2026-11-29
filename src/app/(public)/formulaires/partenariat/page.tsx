import type { Metadata } from "next";
import { FormPage } from "@/components/public-forms/page-layout";
import { ConfiguredForm } from "@/components/public-forms/configured-form";

export const metadata: Metadata = {
  title: "Proposer un partenariat",
  description: "Entreprises, universités, institutions : organisez un événement avec Génération Contenu Local.",
};

export default function PartenariatPage() {
  return (
    <FormPage
      title="Proposer un partenariat"
      intro={
        <>
          <p>
            Vous êtes une entreprise, une université ou une institution ? Accueillez une étape du Campus Tour, organisez une journée
            fournisseurs ou un atelier contenu local avec le Programme.
          </p>
        </>
      }
    >
      <ConfiguredForm slug="partenariat" defaultOpen />
    </FormPage>
  );
}
