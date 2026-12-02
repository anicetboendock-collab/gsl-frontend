"use client";

import { Wrench } from "lucide-react";
import { IdCard } from "lucide-react";
import type { ReactNode } from "react";
// Module Sujets, Lot 2a.
import { Library } from "lucide-react";
import { HeartHandshake } from "lucide-react";
import { Building2, ClipboardCheck, FolderCheck, FolderOpen, Inbox, LayoutDashboard, Lightbulb, Grid3x3 } from "lucide-react";
import { useWithoutClosedSujets } from "@/components/sujets/use-sujets";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/centre-recherche", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/centre-recherche/demandes", label: "Demandes d'accueil", icon: Inbox },
  // Module Sujets, Lot 2a : sujets routes vers cet espace (GCL-SPEC-DASH-2026-01 §4).
  { href: "/centre-recherche/sujets", label: "Sujets de recherche", icon: Library },
  { href: "/centre-recherche/suivi", label: "Suivi des boursiers", icon: ClipboardCheck },
  { href: "/centre-recherche/viabilite", label: "Dossiers de viabilité", icon: FolderCheck },
  { href: "/centre-recherche/verrous", label: "Verrous de mes domaines", icon: Lightbulb },
  // Fiche d'enregistrement du profil (FE-GCL-*-2026) : brouillon, soumission, decision.
  { href: "/centre-recherche/fiche-enregistrement", label: "Ma fiche d'enregistrement", icon: IdCard },
  // Dossier v7.5 : dispositif d'ecoute et de soutien (confidentiel, sans lien avec l'evaluation).
  { href: "/centre-recherche/ecoute", label: "Écoute et soutien", icon: HeartHandshake },
  { href: "/centre-recherche/documents", label: "Mes documents", icon: FolderOpen },
  // Dossier v7.5 : rubrique « Vos outils » (sigles, ce que mesure chaque outil, qui voit quoi).
  { href: "/centre-recherche/outils", label: "Vos outils", icon: Wrench },
  { href: "/guichets", label: "Guichets", icon: Grid3x3 },
  { href: "/centre-recherche/profil", label: "Profil du centre", icon: Building2 },
];

export default function CentreRechercheLayout({ children }: { children: ReactNode }) {
  const navItems = useWithoutClosedSujets(NAV_ITEMS); // Lot 2a : masque si le module est ferme
  return (
    <DashboardShell roleLabel="Espace centre de recherche" navItems={navItems}>
      {children}
    </DashboardShell>
  );
}
