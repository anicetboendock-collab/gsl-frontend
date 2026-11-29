import type { Metadata } from "next";
import { FormPage } from "@/components/public-forms/page-layout";
import { PartnerForm } from "@/components/soutiens/partner-form";

export const metadata: Metadata = {
  title: "Fiche d'enregistrement partenaire et sponsor",
  description:
    "Collège des Parrains Institutionnels et Soutiens au Programme, Génération Contenu Local (GCL) : proposez votre soutien au Programme.",
};

/**
 * Fiche FE-GCL-PARTENAIRE-2026 (sections 1 a 11). L'encadre de verification (structure juridique
 * destinataire des soutiens financiers, non arbitree) n'est jamais publie.
 */
export default function PartenaireSponsorPage() {
  return (
    <FormPage
      title="Fiche d'enregistrement partenaire et sponsor"
      intro={
        <>
          <p>Collège des Parrains Institutionnels et Soutiens au Programme, Génération Contenu Local (GCL).</p>
          <p className="text-sm">Référence de la fiche : FE-GCL-PARTENAIRE-2026.</p>
        </>
      }
    >
      <PartnerForm defaultOpen />
    </FormPage>
  );
}
