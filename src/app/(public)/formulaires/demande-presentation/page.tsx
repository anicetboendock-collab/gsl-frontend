import type { Metadata } from "next";
import { FormPage } from "@/components/public-forms/page-layout";
import { ConfiguredForm } from "@/components/public-forms/configured-form";

export const metadata: Metadata = {
  title: "Demander une présentation",
  description: "Entreprises donneuses d'ordre : demandez une présentation du Pack Maturité 2027 et de la co-incubation.",
};

export default function DemandePresentationPage() {
  return (
    <FormPage
      title="Demander une présentation"
      intro={
        <>
          <p>
            Pour les entreprises qui veulent structurer leur démarche sur l&apos;année 2027, le Programme propose le Pack Maturité 2027, une
            offre complète en cinq piliers.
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
      <ConfiguredForm slug="demande-presentation" defaultOpen />
    </FormPage>
  );
}
