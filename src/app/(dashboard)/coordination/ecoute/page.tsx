import { EcouteStatistics } from "@/components/ecoute/ecoute-statistics";

/** Seules les statistiques anonymes du dispositif d'écoute sont partagées avec le coordonnateur (dossier v7.5, p. 212). */
export default function CoordinationEcoutePage() {
  return <EcouteStatistics />;
}
