import type { Metadata } from "next";
import { FormPage } from "@/components/public-forms/page-layout";
import { ConfiguredForm } from "@/components/public-forms/configured-form";

export const metadata: Metadata = {
  title: "Candidater au NMVF",
  description: "Bootcamp industriel National Manufacturing Venture Fellowship (NMVF) : programme intensif et gratuit de quatre mois.",
};

export default function NmvfPage() {
  return (
    <FormPage
      title="Candidater au NMVF"
      badge="Gratuit"
      intro={
        <>
          <p>
            Le NMVF est un programme intensif et gratuit de quatre mois qui transforme des projets technologiquement validés en sociétés
            industrielles prêtes à produire et à vendre.
          </p>
        </>
      }
      aside={
        <>
          <h2 className="font-display text-base font-semibold text-foreground">Pour qui ?</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>Les porteurs de projets issus du Programme, dont la technologie a été validée en conditions réelles.</li>
            <li>Les MPME qui produisent sous licence une technologie transférée par le Guichet international.</li>
            <li>
              Les entrepreneurs congolais, y compris de la diaspora, qui portent un projet industriel prouvé dans l&apos;un des pôles
              stratégiques du Programme.
            </li>
          </ul>
          <p>Zones régionales : Zone Orientale, Espace Katanga, Kivu, Espace Grand Kasaï, Espace Congo Ouest.</p>
        </>
      }
    >
      <ConfiguredForm slug="nmvf" defaultOpen />
    </FormPage>
  );
}
