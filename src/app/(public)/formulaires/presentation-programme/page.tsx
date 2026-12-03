import type { Metadata } from "next";
import { FormPage } from "@/components/public-forms/page-layout";
import { ConfiguredForm } from "@/components/public-forms/configured-form";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

export const metadata: Metadata = {
  title: "Recevoir la présentation du Programme",
  description: COURRIEL_BRANCHE
    ? "Investisseurs : recevez la présentation du Programme Génération Contenu Local par courriel."
    : "Investisseurs : demandez la présentation du Programme Génération Contenu Local.",
};

export default function PresentationProgrammePage() {
  return (
    <FormPage
      title="Recevoir la présentation du Programme"
      intro={
        <>
          <p>
            {COURRIEL_BRANCHE
              ? "Contactez notre équipe investisseurs : la présentation du Programme vous est adressée par courriel."
              : "Contactez notre équipe investisseurs. L'envoi de courriels n'est pas encore actif : la présentation ne vous est pas envoyée automatiquement."}
          </p>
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
      <ConfiguredForm slug="presentation-programme" defaultOpen />
    </FormPage>
  );
}
