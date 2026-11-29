"use client";

import { useSession } from "@/hooks/use-session";
import { CtaLink } from "@/components/public/ui";

const PME_SPACE = "/tableau-de-bord/pme";

/**
 * « Vérifier mon éligibilité » (fiche B17) : réservé aux MPME connectées, titulaires de
 * l'Attestation GCL. Une MPME connectée ouvre son espace ; sinon, connexion puis retour à l'espace MPME.
 */
export function PmeEligibilityLink() {
  const { hasRole } = useSession();
  const href = hasRole("SME") ? PME_SPACE : `/connexion?next=${encodeURIComponent(PME_SPACE)}`;
  return <CtaLink href={href}>Vérifier mon éligibilité</CtaLink>;
}
