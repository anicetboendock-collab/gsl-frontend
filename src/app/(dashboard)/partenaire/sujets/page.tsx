import { SujetsDashboard } from "@/components/sujets-routage/sujets-dashboard";

/** Partenaire : sujets de son périmètre de partenariat (GCL-SPEC-DASH-2026-01 §4.8). */
export default function PartenaireSujetsPage() {
  return (
    <SujetsDashboard
      espace="partenaire"
      title="Sujets associés"
      intro="Les sujets de recherche associés à votre partenariat (sujets désignés, guichets ou filières). Proposez une contribution : plateau technique, données, débouché commercial, cofinancement ou accueil."
    />
  );
}
