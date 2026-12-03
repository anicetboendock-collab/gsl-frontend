import type { Metadata } from "next";
import { EF_PATHS, efLanguages, type EfPage } from "@/lib/elle-fournit-public";

/**
 * Pages publiques traduites : alternatives hreflang de chaque groupe, francais par defaut (x-default).
 * Source unique des balises <link rel="alternate"> et du sitemap : ajouter ici toute nouvelle page /en ou /zh.
 */
export const TRANSLATED_PAGES: Record<string, string>[] = [
  { fr: "/guichet-international", en: "/en/international-desk", "x-default": "/guichet-international" },
  { fr: "/guichet-brevets", en: "/en/guichet-brevets", "x-default": "/guichet-brevets" },
  ...(Object.keys(EF_PATHS.fr) as EfPage[]).map(efLanguages),
];

/** Alternatives de langue de la page `path`, ou undefined si elle n'existe qu'en francais. */
export function languageAlternates(path: string): Record<string, string> | undefined {
  return TRANSLATED_PAGES.find((group) => Object.values(group).includes(path));
}

/**
 * Metadonnees d'une page publique : titre tire du H1, description tiree de l'accroche
 * ou de l'introduction de la fiche (dossier des contenus v1.8), adresse canonique et,
 * pour une page traduite, alternatives hreflang. Next.js les place toujours dans l'en-tete HTML (<head>).
 */
export function pageMetadata({
  title,
  description,
  path,
  locale = "fr_CD",
}: {
  title: string;
  description: string;
  path: string;
  locale?: string;
}): Metadata {
  const languages = languageAlternates(path);
  return {
    title,
    description,
    alternates: { canonical: path, ...(languages ? { languages } : {}) },
    openGraph: { title, description, url: path, type: "website", locale, siteName: "Génération Contenu Local" },
  };
}

/** Pages publiques indexees (sitemap.xml) : adresses de l'arborescence du dossier (page 6). */
export const PUBLIC_ROUTES = [
  "/",
  "/a-propos",
  "/guichets",
  "/guichet-international",
  "/en/international-desk",
  // Note GCL-SITE-2026-11-RIT : Guichet Brevets Clé en Main (français et anglais) et sa sous-page, la Réserve des ingénieurs.
  "/guichet-brevets",
  "/en/guichet-brevets",
  "/reserve-ingenieurs",
  "/bootcamps",
  "/piliers",
  "/commande-ferme",
  "/cash-flow-direct",
  "/is-sante",
  "/gouvernance",
  "/transparence",
  // Note GCL-SITE-2026-11-BAR : Baromètre citoyen de l'acceptabilité (accueil et trois entrées ; le suivi n'est pas indexé).
  "/barometre",
  "/barometre/faire-entendre-votre-voix",
  "/barometre/donner-votre-avis",
  "/barometre/resultats",
  // Foi et Prospérité : page d'entrée, trois sous-entrées, projets présentés aux levées de fonds.
  "/foi-et-prosperite",
  "/foi-et-prosperite/dimanche-du-contenu-local",
  "/foi-et-prosperite/vendredi-du-contenu-local",
  "/foi-et-prosperite/sabbat-du-contenu-local",
  "/foi-et-prosperite/projets",
  "/etudiants-chercheurs",
  "/pme",
  "/entreprises",
  "/universites-laboratoires",
  "/investisseurs",
  "/campus-tour",
  "/agenda",
  // Note GCL-SITE-2026-11-AO : « Appels d'offres » remplace « Actualités » (/actualites redirigée en 301).
  "/appels-d-offres",
  // Note GCL-SITE-2026-11-CAR : « Carrières et engagement » (emplois, stages, volontariat, formulaire de candidature).
  "/carrieres",
  "/ressources",
  "/verrous",
  "/contact",
  "/verifier",
  // Manifeste GCL-MAN-2026-01 (texte et signatures) et vérification des documents de référence.
  "/manifeste",
  "/verification",
  "/mentions-legales",
  "/confidentialite",
  "/conditions-utilisation",
  "/charte-confidentialite",
  // Analyse du 9 novembre 2026 : methode du contenu local (§5) et resultats du Programme (§8).
  "/methode-contenu-local",
  "/resultats",
] as const;
