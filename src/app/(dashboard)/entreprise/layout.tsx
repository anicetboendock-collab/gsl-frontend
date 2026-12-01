"use client";

import { HandCoins, Wrench } from "lucide-react";
import { ELLE_FOURNIT_FORM_PATH } from "@/lib/elle-fournit";
import { ShieldCheck } from "lucide-react";
import { IdCard } from "lucide-react";
import type { ReactNode } from "react";
import { LayoutDashboard, ClipboardList, PlusCircle, Building2, Calculator, FolderOpen, GraduationCap } from "lucide-react";
import { useRegistryState } from "@/components/ownership-registry/shared";
import { withoutClosedRegistry } from "@/lib/registry-nav";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
// Lot 1 (Sujets) : rubriques ajoutees seulement si le module est ouvert (SUJETS_ENABLED).
import { useWithSujetsNav } from "@/components/sujets/use-sujets";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/entreprise", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/entreprise/problematiques", label: "Mes problématiques", icon: ClipboardList },
  { href: "/entreprise/problematiques/nouvelle", label: "Nouvelle problématique", icon: PlusCircle },
  { href: "/entreprise/suivi", label: "Projets financés", icon: GraduationCap },
  { href: "/entreprise/tco", label: "Calculateur TCO", icon: Calculator },
  // Fiche d'enregistrement du profil (FE-GCL-*-2026) : brouillon, soumission, decision.
  { href: "/entreprise/fiche-enregistrement", label: "Ma fiche d'enregistrement", icon: IdCard },
  { href: "/entreprise/documents", label: "Mes documents", icon: FolderOpen },
  // Registre GCL de la propriete reelle (Partie F) : declaration (representant legal) et consultation des fournisseurs.
  { href: "/entreprise/propriete-reelle", label: "Propriété réelle", icon: ShieldCheck },
  { href: "/entreprise/propriete-reelle/consultations", label: "Propriété réelle des fournisseurs", icon: ShieldCheck },
  // Dossier v7.5 : rubrique « Vos outils » (sigles, ce que mesure chaque outil, qui voit quoi).
  { href: "/entreprise/outils", label: "Vos outils", icon: Wrench },
  // Appel GCL-EF-2027-AC : formulaire de candidature en ligne (espace /candidatures).
  { href: ELLE_FOURNIT_FORM_PATH, label: "Candidature Elle Fournit 2027", icon: HandCoins },
  { href: "/entreprise/profil", label: "Mon profil", icon: Building2 },
];

export default function EntrepriseLayout({ children }: { children: ReactNode }) {
  const registry = useRegistryState();
  const navItems = withoutClosedRegistry(useWithSujetsNav(NAV_ITEMS, "entreprise"), registry.data?.enabled); // Lot 1
  return (
    <DashboardShell roleLabel="Espace entreprise" navItems={navItems}>
      {children}
    </DashboardShell>
  );
}
