import type { Metadata } from "next";
import { FormPage } from "@/components/public-forms/page-layout";
import { ConfiguredForm } from "@/components/public-forms/configured-form";

export const metadata: Metadata = {
  title: "Prendre rendez-vous",
  description: "Investisseurs : prenez rendez-vous avec l'équipe investisseurs de Génération Contenu Local.",
};

export default function RendezVousInvestisseurPage() {
  return (
    <FormPage
      title="Prendre rendez-vous"
      intro={
        <>
          <p>Contactez notre équipe investisseurs. Premier échange : vos critères, vos secteurs, vos montants d&apos;investissement.</p>
        </>
      }
      aside={
        <>
          <p className="text-xs italic">
            Avertissement : cette page présente le Programme Génération Contenu Local à titre d&apos;information. Elle ne constitue ni une
            offre de titres, ni une sollicitation d&apos;investissement, ni un conseil en investissement. Tout investissement comporte des
            risques, y compris celui de perte en capital. Les projections présentées ne préjugent pas des résultats futurs.
          </p>
        </>
      }
    >
      <ConfiguredForm slug="rendez-vous-investisseur" defaultOpen />
    </FormPage>
  );
}
