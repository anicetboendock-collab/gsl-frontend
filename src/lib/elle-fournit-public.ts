import { normalizeCanal } from "@/lib/canal-public";
import {
  ELLE_FOURNIT_CLOTURE,
  ELLE_FOURNIT_OUVERTURE,
  elleFournitWindow,
} from "@/lib/agenda-programme";

/**
 * Pages publiques « Elle Fournit » (note GCL-SITE-2026-11-EF, chapitre 1, annexes A, B et C) en trois langues :
 * français (texte exact de la note), anglais et chinois simplifié. Convention des pages anglaises du site
 * (/en/international-desk) : préfixe de langue, contenu dans un conteneur `lang`, sélecteur de langue en haut de page.
 *
 * Contacts affichés (chapitre 1) : téléphone et WhatsApp du Programme, réseaux sociaux, cellule d'écoute. L'adresse
 * interne de l'animatrice Elle Fournit n'est JAMAIS affichée (elle ne figure que côté serveur, pour les alertes).
 */

export type EfLang = "fr" | "en" | "zh";
export type EfPage = "accueil" | "partenaires" | "acheteurs" | "indice";

export const EF_LANGS: EfLang[] = ["fr", "en", "zh"];

/** Attribut `lang` / `hreflang` de chaque langue (chinois simplifié). */
export const EF_HTML_LANG: Record<EfLang, string> = {
  fr: "fr",
  en: "en",
  zh: "zh-Hans",
};
export const EF_OG_LOCALE: Record<EfLang, string> = {
  fr: "fr_CD",
  en: "en_GB",
  zh: "zh_CN",
};

export const EF_PATHS: Record<EfLang, Record<EfPage, string>> = {
  fr: {
    accueil: "/elle-fournit",
    partenaires: "/elle-fournit/partenaires",
    acheteurs: "/elle-fournit/acheteurs",
    indice: "/elle-fournit/indice",
  },
  en: {
    accueil: "/en/elle-fournit",
    partenaires: "/en/elle-fournit/partners",
    acheteurs: "/en/elle-fournit/buyers",
    indice: "/en/elle-fournit/gender-index",
  },
  zh: {
    accueil: "/zh/elle-fournit",
    partenaires: "/zh/elle-fournit/partners",
    acheteurs: "/zh/elle-fournit/buyers",
    indice: "/zh/elle-fournit/gender-index",
  },
};

/** Toutes les adresses publiques (sitemap.xml). */
export const EF_PUBLIC_ROUTES: string[] = EF_LANGS.flatMap((lang) =>
  Object.values(EF_PATHS[lang]),
);

/** Alternatives de langue d'une page (balises <link rel="alternate" hreflang>), français par défaut. */
export function efLanguages(page: EfPage): Record<string, string> {
  return {
    fr: EF_PATHS.fr[page],
    en: EF_PATHS.en[page],
    "zh-Hans": EF_PATHS.zh[page],
    "x-default": EF_PATHS.fr[page],
  };
}

/**
 * [Je dépose ma candidature] : adresse stable /elle-fournit/candidature, qui redirige vers le formulaire de l'espace
 * connecté (/candidatures/elle-fournit-2027) ; un visiteur sans session passe par la connexion ou l'inscription.
 */
export const EF_CANDIDATURE_PATH = "/elle-fournit/candidature";
/** Ancre du formulaire des pages partenaires et acheteurs. */
export const EF_FORM_ANCHOR = "formulaire";

/** Contacts du chapitre 1 (téléphone et WhatsApp du Programme, réseaux sociaux). */
export const EF_CONTACT = {
  phone: "+243 829 990 005",
  telHref: "tel:+243829990005",
  // Lien WhatsApp sans texte prérempli ni paramètre de suivi.
  whatsappHref: "https://wa.me/243829990005",
  social: "@generationcontenulocal",
} as const;

/** Clôture des candidatures : vendredi 5 février 2027 à 23 h 59, heure de Kinshasa (UTC+1). */
export const EF_DEADLINE = ELLE_FOURNIT_CLOTURE;
export const EF_OPENING = ELLE_FOURNIT_OUVERTURE;
export { elleFournitWindow };

/* -------------------------------------------------------------------------------------------------
 * Canal d'accès (?canal=) : QR code de l'affiche → /elle-fournit?canal=AFF (note, chapitre 1)
 * ----------------------------------------------------------------------------------------------- */

/** Format, normalisation et propagation du canal : mécanisme commun des pages publiques (src/lib/canal-public.ts). */
export { normalizeCanal, withCanal } from "@/lib/canal-public";
export const EF_CANAL_STORAGE_KEY = "gcl_ef_canal";
/** Le canal d'arrivée reste attaché au navigateur 90 jours (le temps de s'inscrire et de candidater). */
export const EF_CANAL_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

export function storeCanal(canal: string): void {
  try {
    window.localStorage.setItem(
      EF_CANAL_STORAGE_KEY,
      JSON.stringify({ canal, at: Date.now() }),
    );
  } catch {
    // Stockage indisponible (navigation privée) : le paramètre de l'adresse suffit.
  }
}

export function readStoredCanal(): string | null {
  try {
    const raw = window.localStorage.getItem(EF_CANAL_STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as { canal?: string; at?: number };
    if (!value.at || Date.now() - value.at > EF_CANAL_MAX_AGE_MS) {
      window.localStorage.removeItem(EF_CANAL_STORAGE_KEY);
      return null;
    }
    return normalizeCanal(value.canal);
  } catch {
    return null;
  }
}

export function clearStoredCanal(): void {
  try {
    window.localStorage.removeItem(EF_CANAL_STORAGE_KEY);
  } catch {
    // rien
  }
}

/** Page enregistrée dans les statistiques (backend : ElleFournitCanalPage). */
export const EF_CANAL_PAGE: Record<EfPage, string> = {
  accueil: "ACCUEIL",
  partenaires: "PARTENAIRES",
  acheteurs: "ACHETEURS",
  indice: "INDICE",
};
