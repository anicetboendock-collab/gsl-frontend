"use client";

import { useRegistryState } from "@/components/ownership-registry/shared";
import { withoutClosedRegistry } from "@/lib/registry-nav";
import { Mail, Wrench } from "lucide-react";
import { IdCard } from "lucide-react";
import type { ReactNode } from "react";
import {
  LayoutDashboard,
  Building2,
  ClipboardCheck,
  Award,
  ClipboardList,
  PlusCircle,
  Calculator,
  MessageSquareWarning,
  FolderOpen,
  GraduationCap,
} from "lucide-react";
import { ShieldCheck } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
// Lot 1 (Sujets) : rubriques ajoutees seulement si le module est ouvert (SUJETS_ENABLED).
import { useWithSujetsNav } from "@/components/sujets/use-sujets";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/tableau-de-bord/donneur-ordre", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/tableau-de-bord/donneur-ordre/profil", label: "Profil, bénéficiaires, RSE", icon: Building2 },
  { href: "/tableau-de-bord/donneur-ordre/evaluations", label: "Évaluations", icon: ClipboardCheck },
  { href: "/tableau-de-bord/donneur-ordre/decisions", label: "Décisions LSO", icon: Award },
  { href: "/tableau-de-bord/donneur-ordre/problematiques", label: "Problématiques", icon: ClipboardList },
  { href: "/tableau-de-bord/donneur-ordre/problematiques/nouvelle", label: "Nouvelle problématique", icon: PlusCircle },
  { href: "/tableau-de-bord/donneur-ordre/suivi", label: "Projets financés", icon: GraduationCap },
  { href: "/tableau-de-bord/donneur-ordre/tco", label: "Calculateur TCO", icon: Calculator },
  // Note GCL-SITE-2026-11-EF (8.2) : rubrique Elle Fournit (calculateur TCO Elle Fournit).
  { href: "/tableau-de-bord/donneur-ordre/elle-fournit", label: "Elle Fournit", icon: Calculator },
  // Guichet Brevets (23 novembre 2026) : lettres d'accompagnement du Pack Bienvenue (GCL-GBC-2026-03).
  { href: "/tableau-de-bord/donneur-ordre/guichet-brevets", label: "Guichet Brevets : lettres", icon: Mail },
  { href: "/tableau-de-bord/donneur-ordre/doleances", label: "Baromètre citoyen", icon: MessageSquareWarning },
  // Registre GCL de la propriete reelle (Partie F §8) : consultation controlee des fournisseurs.
  { href: "/tableau-de-bord/donneur-ordre/propriete-reelle", label: "Propriété réelle des fournisseurs", icon: ShieldCheck },
  // Fiche d'enregistrement du profil (FE-GCL-*-2026) : brouillon, soumission, decision.
  { href: "/tableau-de-bord/donneur-ordre/fiche-enregistrement", label: "Ma fiche d'enregistrement", icon: IdCard },
  { href: "/tableau-de-bord/donneur-ordre/documents", label: "Mes documents", icon: FolderOpen },
  // Dossier v7.5 : rubrique « Vos outils » (sigles, ce que mesure chaque outil, qui voit quoi).
  { href: "/tableau-de-bord/donneur-ordre/outils", label: "Vos outils", icon: Wrench },
];

export default function DonneurOrdreLayout({ children }: { children: ReactNode }) {
  const registry = useRegistryState();
  const navItems = withoutClosedRegistry(useWithSujetsNav(NAV_ITEMS, "donneur-ordre"), registry.data?.enabled); // Lot 1
  return (
    <DashboardShell roleLabel="Espace donneur d'ordre" navItems={navItems}>
      {children}
    </DashboardShell>
  );
}
