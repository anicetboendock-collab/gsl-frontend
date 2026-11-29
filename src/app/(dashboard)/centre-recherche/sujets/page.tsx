import { SujetsDashboard } from "@/components/sujets-routage/sujets-dashboard";

/** Centre de recherche : sujets de ses domaines déclarés (GCL-SPEC-DASH-2026-01 §4.3). */
export default function CentreSujetsPage() {
  return (
    <SujetsDashboard
      espace="centre-recherche"
      title="Sujets de vos domaines"
      intro="Les sujets dont la filière et les domaines de recherche correspondent aux domaines déclarés de votre structure. Proposez de porter ou de co-porter un sujet, d'accueillir ses essais sur votre plateau technique, ou un encadrement."
    />
  );
}
