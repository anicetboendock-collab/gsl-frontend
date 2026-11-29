"use client";

import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Baby, FileText, FolderOpen, Wrench, HandCoins, IdCard, LayoutDashboard, Lightbulb, Users } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { ELLE_FOURNIT_FORM_PATH } from "@/lib/elle-fournit";
import type { ParticulierDashboard } from "@/lib/particuliers";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";

/** Tableau de bord Particuliers : seules les rubriques des usages choisis dans la fiche FE-GCL-PARTICULIER-2026. */
export default function ParticulierLayout({ children }: { children: ReactNode }) {
  const query = useQuery({
    queryKey: ["particulier-dashboard"],
    queryFn: async () => (await apiClient.get<ParticulierDashboard>("/particulier/tableau-de-bord")).data,
  });
  const rubriques = new Set(query.data?.rubriques ?? []);
  const nav: DashboardNavItem[] = [
    { href: "/particulier", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
    ...(rubriques.has("MES_DONS") ? [{ href: "/particulier/dons", label: "Mes dons", icon: HandCoins }] : []),
    ...(rubriques.has("TRANSPARENCE") ? [{ href: "/transparence", label: "Transparence", icon: FileText }] : []),
    ...(rubriques.has("MON_IDEE") ? [{ href: "/particulier/idee", label: "Mon idée et orientation", icon: Lightbulb }] : []),
    ...(rubriques.has("MON_MENTORAT") ? [{ href: "/particulier/mentorat", label: "Mon mentorat", icon: Users }] : []),
    ...(rubriques.has("MON_ENFANT") ? [{ href: "/particulier/enfant", label: "Mon enfant", icon: Baby }] : []),
    { href: "/particulier/documents", label: "Mes documents", icon: FolderOpen },
    { href: "/particulier/outils", label: "Vos outils", icon: Wrench },
    { href: "/particulier/fiche", label: "Ma fiche d'inscription", icon: IdCard },
    // Appel GCL-EF-2027-AC : formulaire de candidature en ligne (espace /candidatures).
    { href: ELLE_FOURNIT_FORM_PATH, label: "Candidature Elle Fournit 2027", icon: HandCoins },
  ];
  return (
    <DashboardShell roleLabel="Espace Particuliers" navItems={nav} allowedRoles={["PARTICULIER"]}>
      {children}
    </DashboardShell>
  );
}
