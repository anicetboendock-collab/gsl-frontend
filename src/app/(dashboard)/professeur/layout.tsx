"use client";

import { MessagesSquare } from "lucide-react";
import { UnreadMessagesBadge } from "@/components/messagerie/unread-badge";
import { Wrench } from "lucide-react";
import { IdCard } from "lucide-react";
import type { ReactNode } from "react";
// Module Sujets, Lot 2a.
import { Library } from "lucide-react";
import { HeartHandshake } from "lucide-react";
import { ClipboardCheck, FolderCheck, FolderOpen, Inbox, LayoutDashboard, Lightbulb, UserCog, Grid3x3 } from "lucide-react";
import { useWithoutClosedSujets } from "@/components/sujets/use-sujets";
import {
  DashboardShell,
  type DashboardNavItem,
} from "@/components/layout/dashboard-shell";

const NAV_ITEMS: DashboardNavItem[] = [
  {
    href: "/professeur",
    label: "Vue d'ensemble",
    icon: LayoutDashboard,
    exact: true,
  },
  {
    href: "/professeur/problematiques",
    label: "Problématiques publiées",
    icon: Lightbulb,
  },
  { href: "/professeur/encadrements", label: "Demandes d'encadrement", icon: Inbox },
  // Module Sujets, Lot 2a : sujets routes vers cet espace (GCL-SPEC-DASH-2026-01 §4).
  { href: "/professeur/sujets", label: "Sujets de recherche", icon: Library },
  // Plan d'integration (6 novembre 2026) : messagerie avec les etudiants et chercheurs encadres, badge des non-lus.
  { href: "/professeur/messages", label: "Messages", icon: MessagesSquare, badge: <UnreadMessagesBadge /> },
  { href: "/professeur/suivi", label: "Suivi des boursiers", icon: ClipboardCheck },
  { href: "/professeur/viabilite", label: "Dossiers de viabilité", icon: FolderCheck },
  // Fiche d'enregistrement du profil (FE-GCL-*-2026) : brouillon, soumission, decision.
  { href: "/professeur/fiche-enregistrement", label: "Ma fiche d'enregistrement", icon: IdCard },
  // Dossier v7.5 : dispositif d'ecoute et de soutien (confidentiel, sans lien avec l'evaluation).
  { href: "/professeur/ecoute", label: "Écoute et soutien", icon: HeartHandshake },
  { href: "/professeur/documents", label: "Mes documents", icon: FolderOpen },
  // Dossier v7.5 : rubrique « Vos outils » (sigles, ce que mesure chaque outil, qui voit quoi).
  { href: "/professeur/outils", label: "Vos outils", icon: Wrench },
  { href: "/guichets", label: "Guichets", icon: Grid3x3 },
  { href: "/professeur/profil", label: "Mon profil", icon: UserCog },
];

export default function ProfesseurLayout({
  children,
}: {
  children: ReactNode;
}) {
  const navItems = useWithoutClosedSujets(NAV_ITEMS); // Lot 2a : masque si le module est ferme
  return (
    <DashboardShell
      roleLabel="Espace professeur et expert"
      navItems={navItems}
    >
      {children}
    </DashboardShell>
  );
}
