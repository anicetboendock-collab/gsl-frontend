"use client";

import { MessagesSquare } from "lucide-react";
import { UnreadMessagesBadge } from "@/components/messagerie/unread-badge";
import { Wrench } from "lucide-react";
import type { ReactNode } from "react";
// Module Sujets, Lot 2a.
import { Library } from "lucide-react";
import { HeartHandshake } from "lucide-react";
import { Calculator, LayoutDashboard, FileText, FolderOpen, Grid3x3, Lightbulb, UserCog, Wallet } from "lucide-react";
import { Handshake } from "lucide-react";
import { IdCard } from "lucide-react";
import { useWithoutClosedSujets } from "@/components/sujets/use-sujets";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";

/** Espace chercheur : memes pages que l'etudiant (composants partages), profil d'affiliation distinct, sans KYU. */
const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/chercheur", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/chercheur/problematiques", label: "Problématiques", icon: Lightbulb },
  // Module Sujets, Lot 2a : sujets routes vers cet espace (GCL-SPEC-DASH-2026-01 §4).
  { href: "/chercheur/sujets", label: "Sujets de recherche", icon: Library },
  { href: "/chercheur/candidatures", label: "Mes candidatures", icon: FileText },
  // Plan d'integration (6 novembre 2026) : messagerie avec le professeur referent, badge des non-lus.
  { href: "/chercheur/messages", label: "Messages", icon: MessagesSquare, badge: <UnreadMessagesBadge /> },
  { href: "/chercheur/viabilite", label: "Calculateur de viabilité", icon: Calculator },
  // Suivi du boursier : convention, livrables et tranches de la bourse.
  { href: "/chercheur/suivi", label: "Mon projet et ma bourse", icon: Wallet },
  // Guichet international : binome Co-Research (avec un detenteur de technologie).
  { href: "/chercheur/binome", label: "Mon binôme Co-Research", icon: Handshake },
  // Fiche d'enregistrement du profil (FE-GCL-*-2026) : brouillon, soumission, decision.
  { href: "/chercheur/fiche-enregistrement", label: "Ma fiche d'enregistrement", icon: IdCard },
  // Dossier v7.5 : dispositif d'ecoute et de soutien (confidentiel, sans lien avec l'evaluation).
  { href: "/chercheur/ecoute", label: "Écoute et soutien", icon: HeartHandshake },
  { href: "/chercheur/documents", label: "Mes documents", icon: FolderOpen },
  // Dossier v7.5 : rubrique « Vos outils » (sigles, ce que mesure chaque outil, qui voit quoi).
  { href: "/chercheur/outils", label: "Vos outils", icon: Wrench },
  { href: "/guichets", label: "Guichets", icon: Grid3x3 },
  { href: "/chercheur/profil", label: "Mon profil", icon: UserCog },
];

export default function ChercheurLayout({ children }: { children: ReactNode }) {
  const navItems = useWithoutClosedSujets(NAV_ITEMS); // Lot 2a : masque si le module est ferme
  return (
    <DashboardShell roleLabel="Espace chercheur" navItems={navItems}>
      {children}
    </DashboardShell>
  );
}
