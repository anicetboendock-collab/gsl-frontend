"use client";

import { useSession } from "@/hooks/use-session";
import { Portefeuilles } from "@/components/sujets-routage/portefeuilles";
import { SujetsDashboard } from "@/components/sujets-routage/sujets-dashboard";

const PORTFOLIO_ROLES = ["ADMIN", "COORDINATOR", "TECH_COMMITTEE"] as const;

/**
 * Guichet et transfert de technologie (GCL-SPEC-DASH-2026-01 §4.7) : sujets des guichets du responsable de suivi, avec
 * leur nature et leurs critères TRL. L'administration y voit en plus les portefeuilles par responsable (§4.9).
 */
export default function GuichetSujetsPage() {
  const { roles } = useSession();
  const staff = roles.some((r) => (PORTFOLIO_ROLES as readonly string[]).includes(r));
  return (
    <div className="min-w-0 space-y-8">
      <SujetsDashboard
        espace="guichet"
        title="Sujets du guichet"
        intro="Tous les sujets rattachés à vos guichets, avec leur nature (étude, prototype ou pilote) et leurs critères de maturité technologique. Suivez le transfert de technologie, coordonnez le jury et orientez les lauréats."
      />
      {staff && <Portefeuilles />}
    </div>
  );
}
