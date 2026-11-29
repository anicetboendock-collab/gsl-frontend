import type { Metadata } from "next";
import Link from "next/link";
import { FormPage } from "@/components/public-forms/page-layout";
import { ConfiguredForm } from "@/components/public-forms/configured-form";

/**
 * Fiche B8 (dossier v7.5) : « Être informé de l'ouverture aux investisseurs de Cash-Flow Direct ».
 * Simple inscription (nom, courriel, téléphone, type d'investisseur, montant envisagé facultatif) :
 * aucun engagement, aucune collecte d'argent, aucun taux de rendement publié.
 */
export const metadata: Metadata = {
  title: "Être informé de l'ouverture aux investisseurs de Cash-Flow Direct",
  description:
    "Inscrivez-vous pour être informé de l'ouverture de Cash-Flow Direct aux investisseurs : banques, fonds, institutions de financement du développement, diaspora et particuliers.",
};

export default function CashFlowInvestisseursPage() {
  return (
    <FormPage
      title="Être informé de l'ouverture aux investisseurs de Cash-Flow Direct"
      intro={
        <>
          <p>
            Le 31 décembre 2027 ouvre Cash-Flow Direct, le
            service de préfinancement des factures du Programme, opéré par GCL Group SAS avec un établissement de crédit agréé.
          </p>
          <p>
            Aucune somme n&apos;est collectée directement par le Programme auprès des particuliers. Les conditions précises seront publiées
            avant l&apos;ouverture.
          </p>
        </>
      }
      aside={
        <>
          <p>
            Aucun rendement n&apos;est garanti. Un retard ou un défaut de paiement d&apos;un donneur d&apos;ordre peut réduire la
            rémunération, voire entraîner une perte en capital.
          </p>
          <p>
            <Link href="/investisseurs#cash-flow-direct" className="font-medium text-primary underline-offset-4 hover:underline">
              Faire fructifier son argent dans Cash-Flow Direct
            </Link>
          </p>
          <p className="text-xs italic">
            Avertissement : cette page présente le Programme Génération Contenu Local à titre d&apos;information. Elle ne constitue ni une
            offre de titres, ni une sollicitation d&apos;investissement, ni un conseil en investissement. Tout investissement comporte des
            risques, y compris celui de perte en capital. Les projections présentées ne préjugent pas des résultats futurs.
          </p>
        </>
      }
    >
      <ConfiguredForm slug="cash-flow-direct-investisseurs" defaultOpen />
    </FormPage>
  );
}
