"use client";

import { HandCoins, Wrench } from "lucide-react";
import { ELLE_FOURNIT_FORM_PATH } from "@/lib/elle-fournit";
import type { ReactNode } from "react";
import { LayoutDashboard, ClipboardCheck, Calculator, FolderOpen, Lightbulb } from "lucide-react";
import { ShieldCheck } from "lucide-react";
import { useRegistryState } from "@/components/ownership-registry/shared";
import { withoutClosedRegistry } from "@/lib/registry-nav";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
// Lot 2b (module Sujets) : rubrique « Sujets », masquee tant que le module est ferme (SUJETS_ENABLED).
import { FileSearch } from "lucide-react";
import { useSujetsMpmeEnabled } from "@/components/sujets-mpme/api";

const SUJETS_NAV: DashboardNavItem = { href: "/tableau-de-bord/pme/sujets", label: "Sujets pour votre entreprise", icon: FileSearch };

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/tableau-de-bord/pme", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/tableau-de-bord/pme/evaluations", label: "Auto-évaluations", icon: ClipboardCheck },
  { href: "/tableau-de-bord/pme/tco", label: "Argumentaire TCO", icon: Calculator },
  { href: "/tableau-de-bord/pme/verrous", label: "Verrous de mon secteur", icon: Lightbulb },
  { href: "/tableau-de-bord/pme/documents", label: "Mes documents", icon: FolderOpen },
  // Registre GCL de la propriete reelle (Partie F) : declaration des beneficiaires effectifs.
  { href: "/tableau-de-bord/pme/propriete-reelle", label: "Propriété réelle", icon: ShieldCheck },
  // Dossier v7.5 : rubrique « Vos outils » (sigles, ce que mesure chaque outil, qui voit quoi).
  { href: "/tableau-de-bord/pme/outils", label: "Vos outils", icon: Wrench },
  // Appel GCL-EF-2027-AC : formulaire de candidature en ligne (espace /candidatures, toute candidate inscrite).
  { href: ELLE_FOURNIT_FORM_PATH, label: "Candidature Elle Fournit 2027", icon: HandCoins },
];

export default function PmeLayout({ children }: { children: ReactNode }) {
  const sujets = useSujetsMpmeEnabled(); // Lot 2b
  const registry = useRegistryState();
  const allItems = sujets ? [...NAV_ITEMS.slice(0, 1), SUJETS_NAV, ...NAV_ITEMS.slice(1)] : NAV_ITEMS;
  const navItems = withoutClosedRegistry(allItems, registry.data?.enabled);
  return (
    <DashboardShell roleLabel="Espace MPME et start-up" navItems={navItems}>
      {children}
    </DashboardShell>
  );
}
