import type { Metadata } from "next";
import { Suspense } from "react";
import { ReserveCandidatureGate } from "@/components/reserve-ingenieurs/candidature-gate";

export const metadata: Metadata = {
  title: "Je candidate à la Réserve des ingénieurs",
  description:
    "Créez votre compte « Ingénieur (Réserve du transfert) » puis remplissez en ligne la fiche FE-GCL-INGENIEUR-2026. Candidature gratuite.",
  alternates: { canonical: "/reserve-ingenieurs/candidature" },
  robots: { index: false, follow: true },
};

/**
 * /reserve-ingenieurs/candidature : cible du bouton « Je candidate » de la page /reserve-ingenieurs (note
 * GCL-SITE-2026-11-RIT, chapitre 1 et annexe A). Fait créer le compte du profil « Ingénieur (Réserve du transfert) » puis
 * ouvre le formulaire de l'espace connecté (/ingenieur/candidature) ; le ?canal= des QR codes est conservé jusqu'au dossier.
 */
export default function ReserveCandidaturePage() {
  return (
    <Suspense>
      <ReserveCandidatureGate />
    </Suspense>
  );
}
