"use client";

import { Wrench } from "lucide-react";
import type { ReactNode } from "react";
import { Calculator, FileSignature, FileText, FolderOpen, LayoutDashboard, Lightbulb, UserCog } from "lucide-react";
import { Handshake } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";

/** Espace « Détenteurs de technologies et de brevets » (Guichet international, Partie C du dossier des contenus). */
const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/detenteur", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/detenteur/profil", label: "Mon profil", icon: UserCog },
  { href: "/detenteur/accord-confidentialite", label: "Accord de confidentialité", icon: FileSignature },
  { href: "/detenteur/technologie", label: "Ma technologie", icon: FileText },
  { href: "/detenteur/verrous", label: "Verrous compatibles", icon: Lightbulb },
  // Guichet Co-Research : binome avec un jeune chercheur ou diplome congolais.
  { href: "/detenteur/binome", label: "Mon binôme Co-Research", icon: Handshake },
  { href: "/detenteur/tco", label: "Calculateur TCO", icon: Calculator },
  { href: "/detenteur/documents", label: "Mes documents", icon: FolderOpen },
  // Dossier v7.5 : rubrique « Vos outils » (sigles, ce que mesure chaque outil, qui voit quoi).
  { href: "/detenteur/outils", label: "Vos outils", icon: Wrench },
];

export default function DetenteurLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Espace détenteur de technologie" navItems={NAV_ITEMS}>
      {children}
    </DashboardShell>
  );
}
