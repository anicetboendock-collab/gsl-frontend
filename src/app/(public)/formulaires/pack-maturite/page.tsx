import type { Metadata } from "next";
import { FormPage } from "@/components/public-forms/page-layout";
import { ConfiguredForm } from "@/components/public-forms/configured-form";

export const metadata: Metadata = {
  title: "Pack Maturité 2027",
  description:
    "Recevez le Pack Maturité 2027 de Génération Contenu Local : diagnostic préventif de vos sous-traitants (ISF), plans triennaux (Matrice IIAC), analyse du coût complet, pacte d'impact et co-incubation.",
};

export default function PackMaturitePage() {
  return (
    <FormPage
      title="Pack Maturité 2027"
      intro={
        <>
          <p>
            Pour les entreprises qui veulent structurer leur démarche sur l&apos;année 2027, le Programme propose le Pack Maturité 2027, une
            offre complète en cinq piliers :
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Diagnostic préventif de vos sous-traitants avec l&apos;Indice de Solidité et de Fiabilité (ISF) ;</li>
            <li>Plans triennaux construits avec la Matrice IIAC, qui cartographie vos achats à localiser ;</li>
            <li>Analyse du coût complet (TCO) de vos principaux achats importés ;</li>
            <li>Pacte d&apos;impact : des engagements mesurables, suivis dans le temps ;</li>
            <li>Co-incubation de projets de recherche répondant à vos besoins techniques.</li>
          </ul>
        </>
      }
      aside={
        <>
          <p>
            Génération Contenu Local est une initiative privée d&apos;intérêt public. Le Programme ne délivre aucun agrément et ne se
            substitue pas à l&apos;ARSP.
          </p>
        </>
      }
    >
      <ConfiguredForm slug="pack-maturite" defaultOpen />
    </FormPage>
  );
}
