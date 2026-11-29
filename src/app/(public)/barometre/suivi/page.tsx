import type { Metadata } from "next";
import { Container, SectionHeading } from "@/components/ui/misc";
import { BAROMETRE } from "@/lib/barometre";
import { GrievanceTracker } from "@/components/doleances/grievance-tracker";
import { BarometreNav } from "@/components/barometre/barometre-blocks";

/** « Suivre mon dossier » : suivi par code (anciennement /doleances/suivi, redirigé ici en 301, codes DOL-… inchangés). */
export const metadata: Metadata = {
  title: "Suivre mon dossier",
  description: "Baromètre citoyen : consultez l'état de votre dossier à l'aide de votre code de suivi.",
  robots: { index: false },
};

export default async function SuiviDossierPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  return (
    <>
      <BarometreNav current={BAROMETRE.suivi} />
      <Container className="py-16">
        <SectionHeading
          level={1}
          eyebrow="Baromètre citoyen"
          title="Suivre mon dossier"
          description="Saisissez le code de suivi reçu lors du dépôt : réception, transmission, réponse de l'entreprise, clôture."
        />
        <div className="mt-10 max-w-3xl">
          <GrievanceTracker initialCode={code ?? ""} />
        </div>
      </Container>
    </>
  );
}
