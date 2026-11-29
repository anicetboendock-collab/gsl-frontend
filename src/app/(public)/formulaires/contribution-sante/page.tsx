import type { Metadata } from "next";
import { FormPage } from "@/components/public-forms/page-layout";
import { ContributionForm } from "@/components/soutiens/contribution-form";

export const metadata: Metadata = {
  title: "Fiche d'enregistrement contributeur : Soutenir la Santé",
  description:
    "Campagne de financement participatif « Soutenir la Santé » (Fonds Populaire Santé, Programme GCL) : enregistrez votre contribution.",
};

/**
 * Fiche FE-GCL-CONTRIBUTEUR-SANTE-2026, sans paiement (decision du client) : la section 8 « Mode de
 * versement » n'est pas reprise. L'encadre de verification interne (seuil a confirmer) n'est jamais publie.
 */
export default function ContributionSantePage() {
  return (
    <FormPage
      title="Fiche d'enregistrement contributeur"
      badge="Soutenir la Santé"
      intro={
        <>
          <p>Campagne de Financement Participatif, Fonds Populaire Santé, Programme GCL.</p>
          <p className="text-sm">Référence de la fiche : FE-GCL-CONTRIBUTEUR-SANTE-2026.</p>
        </>
      }
    >
      <ContributionForm defaultOpen />
    </FormPage>
  );
}
