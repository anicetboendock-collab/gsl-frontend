"use client";

import { useCandidateBase } from "@/components/candidate/candidate-space";
import { InvitationsBinomeRecues } from "@/components/sujets-mpme/invitations-binome";
import { SujetsDashboard } from "@/components/sujets-routage/sujets-dashboard";

/** Espaces étudiant et chercheur (GCL-SPEC-DASH-2026-01 §4.1 ; GCL-SPEC-VAL-2026-01 §6 et §9.3). */
export default function CandidateSujetsPage() {
  const base = useCandidateBase();
  return (
    <div className="min-w-0 space-y-8">
      <SujetsDashboard
        espace={base === "/chercheur" ? "chercheur" : "etudiant"}
        title="Choisissez votre sujet"
        intro="Ces sujets répondent à des besoins réels des entreprises et des institutions congolaises. Suivez ceux qui vous intéressent : vous serez prévenu dès qu'un sujet est validé, financé et ouvert. Vous pouvez candidater si vous avez moins de 40 ans à la date du dépôt de votre candidature."
      />
      {/* Lot 2b : invitations des MPME et start-up à former un binôme (acceptées ou refusées en ligne). */}
      <InvitationsBinomeRecues messagesBase={`${base}/messages`} />
    </div>
  );
}
