import type { Metadata } from "next";
import { FormPage } from "@/components/public-forms/page-layout";
import { ConfiguredForm } from "@/components/public-forms/configured-form";

export const metadata: Metadata = {
  title: "Demander un diagnostic",
  description:
    "Entreprises donneuses d'ordre : demandez un diagnostic préventif au regard des lois sur la sous-traitance et le contenu local.",
};

export default function DiagnosticPage() {
  return (
    <FormPage
      title="Demander un diagnostic"
      intro={
        <>
          <p>
            Diagnostic préventif de votre situation au regard des lois sur la sous-traitance et le contenu local : nous identifions avec vos
            équipes achats les produits et services importés qui peuvent être localisés.
          </p>
        </>
      }
      aside={
        <>
          <p>
            Génération Contenu Local est une initiative privée d&apos;intérêt public. Le Programme ne délivre aucun agrément et ne se
            substitue pas à l&apos;ARSP. Il ne garantit pas la conformité d&apos;une entreprise : il l&apos;aide à construire et à
            documenter sa démarche.
          </p>
        </>
      }
    >
      <ConfiguredForm slug="diagnostic" defaultOpen />
    </FormPage>
  );
}
