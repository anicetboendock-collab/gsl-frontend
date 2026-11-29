import type { Metadata } from "next";
import Link from "next/link";
import { FormPage } from "@/components/public-forms/page-layout";
import { SolicitationReportForm } from "@/components/public-forms/solicitation-report-form";

/** Note GCL-SITE-2026-11-TRA, section 3 : formulaire « Signaler une sollicitation suspecte ». */
export const metadata: Metadata = {
  title: "Signaler une sollicitation suspecte",
  description:
    "Quelqu'un vous promet une aide du Programme Génération Contenu Local contre de l'argent, ou se présente comme son représentant pour vous en demander ? Ne payez pas et signalez-le.",
  alternates: { canonical: "/transparence/signaler" },
};

export default function SignalerSollicitationPage() {
  return (
    <FormPage
      title="Signaler une sollicitation suspecte"
      intro={
        <>
          <p>
            Le Programme ne vous demandera jamais d&apos;argent pour vous inscrire, pour être sélectionné, pour recevoir une bourse ou
            un accompagnement, ou pour obtenir une attestation. Il ne vous demandera jamais de verser de l&apos;argent sur un compte
            personnel ou par un transfert mobile à un particulier.
          </p>
          <p>
            Si quelqu&apos;un vous promet une aide du Programme contre de l&apos;argent, ou se présente comme son représentant pour
            vous en demander, ne payez pas et signalez-le.
          </p>
        </>
      }
      aside={
        <>
          <p>Votre signalement est transmis à la Coordination Générale du Programme. Vous pouvez signaler anonymement.</p>
          <p>
            <Link href="/transparence" className="font-medium text-primary hover:underline">
              Transparence et équité
            </Link>
          </p>
        </>
      }
    >
      <SolicitationReportForm defaultOpen />
    </FormPage>
  );
}
