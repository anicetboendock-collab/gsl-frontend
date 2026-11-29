/**
 * Paramètre ?canal= des adresses imprimées dans les QR codes (mécanisme commun des pages publiques).
 *
 * - Format et normalisation, identiques au serveur (backend/canaux/services.py et backend/elle_fournit) ;
 * - `withCanal` : le paramètre suit le visiteur vers la page suivante (bouton d'inscription ou de candidature) ;
 * - `CANAL_PAGES` : pages comptées par le compteur commun POST /canaux/visite (backend : canaux.models.CanalPage).
 *
 * Elle Fournit garde son propre compteur (POST /elle-fournit/canal/visite), qui rattache aussi le canal au compte des
 * candidates ; il réutilise les fonctions de format ci-dessous.
 */

const CANAL_FORMAT = /^[A-Z0-9_-]{1,16}$/;

export function normalizeCanal(value: string | null | undefined): string | null {
  const text = (value ?? "").trim().toUpperCase();
  return CANAL_FORMAT.test(text) ? text : null;
}

/** Premier ?canal= d'une page (Next transmet un tableau si le paramètre est répété). */
export function canalParam(value: string | string[] | undefined): string | null {
  return normalizeCanal(Array.isArray(value) ? value[0] : value);
}

/** Ajoute ?canal= à une adresse interne (le paramètre suit le visiteur de page en page). */
export function withCanal(href: string, canal: string | null | undefined): string {
  const code = normalizeCanal(canal);
  if (!code) return href;
  const [path = "", hash] = href.split("#");
  const joined = `${path}${path.includes("?") ? "&" : "?"}canal=${encodeURIComponent(code)}`;
  return hash ? `${joined}#${hash}` : joined;
}

/** Pages suivies par le compteur commun (note GCL-SITE-2026-11-RIT). Clé front : valeur enregistrée par le serveur. */
export const CANAL_PAGES = {
  guichetBrevets: "GUICHET_BREVETS",
  guichetBrevetsEn: "GUICHET_BREVETS_EN",
  reserveIngenieurs: "RESERVE_INGENIEURS",
} as const;

export type CanalPageKey = keyof typeof CANAL_PAGES;

/** Libellés de l'administration (statistiques par canal). */
export const CANAL_PAGE_LABELS: Record<string, string> = {
  GUICHET_BREVETS: "/guichet-brevets",
  GUICHET_BREVETS_EN: "/en/guichet-brevets",
  RESERVE_INGENIEURS: "/reserve-ingenieurs",
};
