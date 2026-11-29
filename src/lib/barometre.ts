import { contactHref } from "@/lib/public-links";

/**
 * Rubrique « Baromètre citoyen de l'acceptabilité » (note GCL-SITE-2026-11-BAR du 14 novembre 2026).
 * Remplace la page « Déposer une doléance » (/doleances, redirigée en 301 dans next.config.ts).
 */
export const BAROMETRE = {
  home: "/barometre",
  voix: "/barometre/faire-entendre-votre-voix",
  avis: "/barometre/donner-votre-avis",
  resultats: "/barometre/resultats",
  suivi: "/barometre/suivi",
} as const;

export const BAROMETRE_TITLE = "Baromètre citoyen de l'acceptabilité";

export const suiviHref = (code?: string) => (code ? `${BAROMETRE.suivi}?code=${encodeURIComponent(code)}` : BAROMETRE.suivi);

/**
 * Canal d'alerte éthique sécurisé. Le portail isolé prévu (GlobaLeaks, infra/ansible/roles/globaleaks) n'est pas
 * encore en ligne : tant que NEXT_PUBLIC_ALERTE_ETHIQUE_URL n'est pas renseignée, le lien mène au canal confidentiel
 * existant « Signaler un manquement » (formulaire de contact, objet traité de façon confidentielle).
 */
export const ALERTE_ETHIQUE_HREF = process.env.NEXT_PUBLIC_ALERTE_ETHIQUE_URL || `${contactHref("manquement")}#ecrivez-nous`;

/** Section 5 : tant que l'enquête n'est pas ouverte, message d'attente et inscription pour être prévenu. */
export const ENQUETE_OUVERTE = false;
/** Section 6 : tant qu'aucun résultat n'est disponible, message d'attente. */
export const RESULTATS_PUBLIES = false;

/** Numéro cité par la note (encadré « Gratuit, toujours »). */
export const BAROMETRE_PHONE = { display: "+243 82 999 0005", href: "tel:+243829990005" } as const;
