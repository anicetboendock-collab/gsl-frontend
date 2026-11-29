"use client";

import type { ReactNode } from "react";
import { useSession } from "@/hooks/use-session";
import { CtaLink } from "@/components/public/ui";
import { DEPOT_VERROU_CONNECTE, DEPOT_VERROU_ENTREPRISE, inscriptionHref } from "@/lib/public-links";

/**
 * Bouton « Deposer un verrou » : un donneur d'ordre (ou une entreprise) deja connecte arrive
 * directement sur le formulaire de depot ; sinon, inscription avec le profil donneur d'ordre.
 */
export function useDepotVerrouHref(): string {
  const { hasRole } = useSession();
  if (hasRole("PRINCIPAL")) return DEPOT_VERROU_CONNECTE;
  if (hasRole("COMPANY")) return DEPOT_VERROU_ENTREPRISE;
  return inscriptionHref("donneur-ordre");
}

export function DeposerVerrouLink({
  children = "Déposer un verrou",
  variant = "primary",
  className,
}: {
  children?: ReactNode;
  variant?: "primary" | "outline" | "accent" | "ghost";
  className?: string;
}) {
  const href = useDepotVerrouHref();
  return (
    <CtaLink href={href} variant={variant} className={className}>
      {children}
    </CtaLink>
  );
}
