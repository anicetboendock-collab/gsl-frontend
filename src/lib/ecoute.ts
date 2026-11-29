/** Dispositif d'ecoute et de soutien (dossier v7.5, p. 212-214) : types et libelles. */

export type EcouteStatus = "NEW" | "IN_PROGRESS" | "REFERRED" | "CLOSED";
export type EcouteChannel = "CALLBACK" | "MESSAGE";
export type EcouteTime = "MORNING" | "AFTERNOON" | "EVENING" | "ANY";

export const ECOUTE_STATUS_LABELS: Record<EcouteStatus, string> = {
  NEW: "Nouvelle",
  IN_PROGRESS: "En cours",
  REFERRED: "Orientée",
  CLOSED: "Close",
};
export const ECOUTE_CHANNEL_LABELS: Record<EcouteChannel, string> = {
  CALLBACK: "Rappel téléphonique",
  MESSAGE: "Message",
};
export const ECOUTE_TIME_LABELS: Record<EcouteTime, string> = {
  MORNING: "Le matin",
  AFTERNOON: "L'après-midi",
  EVENING: "Le soir",
  ANY: "Indifférent",
};
export const ECOUTE_SPACE_LABELS: Record<string, string> = {
  ETUDIANT: "Étudiants et chercheurs",
  ENCADREUR: "Encadreurs",
  LABORATOIRE: "Laboratoires et centres de recherche",
};
export const ECOUTE_THEME_LABELS: Record<string, string> = {
  STRESS: "Stress, fatigue, surcharge",
  ANXIETY: "Anxiété, découragement, humeur",
  STUDIES: "Difficultés liées à la recherche ou à l'encadrement",
  FINANCIAL: "Difficultés matérielles ou financières",
  FAMILY: "Famille, relations",
  VIOLENCE: "Violences, harcèlement",
  HEALTH: "Santé",
  OTHER: "Autre",
};
export const ECOUTE_WORKSHOP_KIND_LABELS: Record<string, string> = {
  WORKSHOP: "Atelier",
  TALK_GROUP: "Groupe de parole",
};
export const ECOUTE_RESOURCE_KIND_LABELS: Record<string, string> = {
  HEALTH: "Structure de santé",
  EMERGENCY: "Service d'urgences",
  SOCIAL: "Service social",
  OTHER: "Autre",
};
export const ECOUTE_CALLBACK_LABELS: Record<string, string> = {
  REACHED: "Personne jointe",
  NO_ANSWER: "Pas de réponse",
  MESSAGE_SENT: "Message envoyé",
};

export interface EcouteLine {
  phone: string;
  phoneHref: string;
  email: string;
  availability: string;
  danger: string;
  confidentiality: string;
}

export interface EcouteWorkshop {
  id: string;
  kind: string;
  title: string;
  description: string;
  startsAt: string;
  durationMinutes: number;
  location: string;
  capacity: number;
  status: string;
  registered?: boolean;
  full?: boolean;
  registeredCount?: number;
  attendedCount?: number;
}

export interface EcouteSpace {
  line: EcouteLine;
  space: string;
  canAskAdvice: boolean;
  requests: { id: string; reference: string; status: EcouteStatus; channel: EcouteChannel; createdAt: string }[];
  workshops: EcouteWorkshop[];
  resources: { code: string; title: string; status: "AVAILABLE" | "COMING_SOON"; href: string | null }[];
}

export function formatDateTime(value?: string | null): string {
  if (!value) return "-";
  return new Date(value).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}

export function formatDate(value?: string | null): string {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("fr-FR", { dateStyle: "medium" });
}

/**
 * Cellule d'écoute du Programme (note GCL-SITE-2026-11-SM, décisions du 12 novembre 2026) : numéro dédié,
 * joignable 24 heures sur 24 sur WhatsApp, distinct du numéro général du Programme (+243 82 999 0005).
 * Les horaires des appels classiques, les langues et le nombre d'entretiens restent à valider : rien n'est affiché
 * à leur sujet. Le lien WhatsApp ne transmet aucune information sur le compte (aucun texte prérempli).
 */
export const CELLULE_ECOUTE = {
  phone: "0999 900 057",
  phoneIntl: "+243 999 900 057",
  tel: "+243999900057",
  telHref: "tel:+243999900057",
  whatsappHref: "https://wa.me/243999900057",
  email: "ecoute@generationcontenulocal.cd",
  mailtoHref: "mailto:ecoute@generationcontenulocal.cd",
} as const;

/**
 * Page publique « Santé mentale et bien-être » (note GCL-SITE-2026-11-SM), servie à l'adresse demandée par la note,
 * /ecoute, et publiée en production depuis le 19 novembre 2026 (demande du client). L'espace connecté de l'équipe
 * d'écoute (LISTENING_TEAM), qui occupait /ecoute, est à /espace-ecoute ; l'ancienne adresse publique /sante-mentale
 * redirige en 301 vers /ecoute (next.config.ts).
 */
export const ECOUTE_PAGE_PATH = "/ecoute";

/**
 * Espaces des bénéficiaires du Programme (note GCL-SITE-2026-11-SM, « Pour qui ? ») : bouton « Parler à quelqu'un »
 * toujours visible dans leur tableau de bord. Étudiants-chercheurs (y compris le parcours KYU avant validation),
 * chercheurs, encadreurs, laboratoires partenaires, MPME accompagnées, fidèles porteurs de projets, Particuliers
 * (porteurs de projets, participants aux bootcamps) et détenteurs de technologies. Exclus : espaces internes du
 * personnel, jurys, organes, partenaires, donneurs d'ordre, institutions, investisseurs et communautés.
 */
export const BENEFICIARY_SPACE_PREFIXES = [
  "/etudiant",
  "/kyu",
  "/chercheur",
  "/professeur",
  "/centre-recherche",
  "/tableau-de-bord/pme",
  "/foi-et-prosperite/espace",
  "/particulier",
  "/detenteur",
  // Reserve des ingenieurs (note GCL-SITE-2026-11-RIT, chapitre 6) : bouton « Parler à quelqu'un » du tableau de bord.
  "/ingenieur",
] as const;

/** Comparaison par segment : /kyu-revue (agents KYU) n'est pas /kyu. */
export function isBeneficiarySpace(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return BENEFICIARY_SPACE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
