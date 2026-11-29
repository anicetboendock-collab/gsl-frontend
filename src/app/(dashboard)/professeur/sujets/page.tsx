import { SujetsDashboard } from "@/components/sujets-routage/sujets-dashboard";

/** Professeur et encadreur : sujets dont les disciplines recoupent sa spécialité (GCL-SPEC-DASH-2026-01 §4.2). */
export default function ProfesseurSujetsPage() {
  return (
    <SujetsDashboard
      espace="professeur"
      title="Sujets de votre spécialité"
      intro="Les sujets de recherche du Programme dont les disciplines recoupent votre spécialité déclarée. Proposez-vous comme encadreur ou suivez un sujet pour être prévenu de son ouverture."
    />
  );
}
