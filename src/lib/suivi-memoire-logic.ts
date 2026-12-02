/**
 * Logique pure du suivi des mémoires (sans React ni réseau) : construction de la requête de filtres de la liste
 * des projets (même format qu'avant : seuls les filtres renseignés sont envoyés) et recherche locale dans
 * l'annuaire.
 */
import type { DirectoryEntry } from "@/lib/followup";

export interface OfficerFilter {
  guichet: string;
  universite: string;
  entreprise: string;
  laboratoire: string;
  promotion: string;
  etape: string;
  search: string;
  late: boolean;
  toValidate: boolean;
}

export const EMPTY_OFFICER_FILTER: OfficerFilter = {
  guichet: "",
  universite: "",
  entreprise: "",
  laboratoire: "",
  promotion: "",
  etape: "",
  search: "",
  late: false,
  toValidate: false,
};

/** Chaîne de requête des filtres actifs : booléens à « 1 », textes rognés, valeurs vides omises. */
export function officerQuery(filter: OfficerFilter): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filter)) {
    if (value === true) params.set(key, "1");
    else if (typeof value === "string" && value.trim()) params.set(key, value.trim());
  }
  return params.toString();
}

/** Nombre de filtres actifs (pour afficher « Effacer les filtres »). */
export function activeOfficerFilters(filter: OfficerFilter): number {
  return Object.values(filter).filter((v) => v === true || (typeof v === "string" && v.trim() !== "")).length;
}

function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Recherche locale (sans accents ni casse) dans le nom, les interlocuteurs et les projets d'une entrée d'annuaire. */
export function filterDirectory(entries: DirectoryEntry[], search: string): DirectoryEntry[] {
  const needle = fold(search.trim());
  if (!needle) return entries;
  return entries.filter((e) => {
    const haystack = [
      e.name,
      ...e.contacts.flatMap((c) => [c.name, c.role, c.email ?? ""]),
      ...e.projects.flatMap((p) => [p.title, p.scholarName]),
    ];
    return haystack.some((t) => fold(t).includes(needle));
  });
}
