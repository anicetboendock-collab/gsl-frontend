/**
 * Thèmes visuels des tableaux de bord par famille de rôle, alignés sur le document
 * GCL-SPEC-DASH-2026-01 (Annexe A & Annexe C) et la charte du portail public :
 *
 * - `blue`         : Étudiant / Chercheur, Professeur / Encadreur, Centre de recherche,
 *                    MPME / Start-up (Fig. 6), Guichet / Transfert de technologie, Partenaire
 * - `emerald`      : Donneur d'ordre / Entreprise (Fig. 7), Institution / Régulateur (Fig. 8)
 * - `gold`         : Administrateur & Pilotage (Fig. 11), Finances, Audit, Registre, Foi & Prospérité
 * - `vigilance`    : Cellules Éthique, Anticorruption & Écoute (espaces cloisonnés)
 * - `elle-fournit` : Espace Participante Elle Fournit 2027 (palette féminine publique)
 */
export type DashboardTheme = "blue" | "emerald" | "gold" | "vigilance" | "elle-fournit";

const PREFIX_THEMES: { prefix: string; theme: DashboardTheme }[] = [
  { prefix: "/elle-fournit-espace", theme: "elle-fournit" },

  // Vert émeraude / malachite : Donneurs d'ordre, Entreprises, Institutions (Fig. 7 & 8)
  { prefix: "/tableau-de-bord/donneur-ordre", theme: "emerald" },
  { prefix: "/tableau-de-bord/regulateur", theme: "emerald" },
  { prefix: "/entreprise", theme: "emerald" },
  { prefix: "/institution", theme: "emerald" },
  { prefix: "/comite-lso", theme: "emerald" },

  // Or souverain / ambre : Administration, Pilotage, Finances, Audit, Registre (Fig. 11)
  { prefix: "/admin", theme: "gold" },
  { prefix: "/espace-administrateurs", theme: "gold" },
  { prefix: "/coordination", theme: "gold" },
  { prefix: "/chef-projet", theme: "gold" },
  { prefix: "/economiste-en-chef", theme: "gold" },
  { prefix: "/documentaire", theme: "gold" },
  { prefix: "/comite-technique", theme: "gold" },
  { prefix: "/finances", theme: "gold" },
  { prefix: "/validation-depenses", theme: "gold" },
  { prefix: "/audit-financier", theme: "gold" },
  { prefix: "/registre", theme: "gold" },
  { prefix: "/tableau-de-bord/auditeur", theme: "gold" },
  { prefix: "/tableau-de-bord/brigade", theme: "gold" },
  { prefix: "/kyu-revue", theme: "gold" },
  { prefix: "/foi-et-prosperite", theme: "gold" },

  // Cuivre d'intégrité : Cellules indépendantes & écoute
  { prefix: "/cellule-ethique", theme: "vigilance" },
  { prefix: "/cellule-anticorruption", theme: "vigilance" },
  { prefix: "/espace-ecoute", theme: "vigilance" },
];

export function resolveDashboardTheme(pathname: string | null | undefined): DashboardTheme {
  if (!pathname) return "blue";
  for (const entry of PREFIX_THEMES) {
    if (pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`)) {
      return entry.theme;
    }
  }
  return "blue";
}

export const DASHBOARD_THEME_CLASS: Record<DashboardTheme, string> = {
  blue: "dash-theme-blue",
  emerald: "dash-theme-emerald",
  gold: "dash-theme-gold",
  vigilance: "dash-theme-vigilance",
  "elle-fournit": "dash-theme-elle-fournit",
};
