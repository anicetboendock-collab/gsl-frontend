/**
 * Page « Appels d'offres » (note GCL-SITE-2026-11-AO) : formes renvoyées par /api/v1/appels-d-offres, ancres des deux
 * sous-rubriques, adresses de courriel et format des dates (toujours en heure de Kinshasa).
 */

export const APPELS_OFFRES_PATH = "/appels-d-offres";
export const ANCHOR_JOBS = "jobs-carrieres-stages";
export const ANCHOR_ACHATS = "appels-d-offres";
/** Note GCL-SITE-2026-11-RIT, chapitre 1 : sous-rubrique « Appels à candidatures » (Réserve, Elle Fournit, prochains appels). */
export const ANCHOR_CANDIDATURES = "appels-a-candidatures";

/**
 * Annonces courtes de la sous-rubrique « Appels à candidatures » : titre, public, dates, lien vers la page de l'appel
 * (seul point de dépôt). Pour ajouter un appel (Mémoire-projet d'entreprise, prochains appels) : ajouter une entrée.
 */
export interface AppelACandidatures {
  id: string;
  title: string;
  reference?: string;
  public: string;
  dates: { label: string; value: string }[];
  note?: string;
  href: string;
  linkLabel: string;
}

export const APPELS_A_CANDIDATURES: AppelACandidatures[] = [
  {
    id: "reserve-ingenieurs",
    title: "Réserve des ingénieurs du transfert technologique",
    reference: "GCL-RIT-2026-02",
    public:
      "Ingénieurs, techniciens supérieurs et spécialistes de nationalité congolaise, au pays ou dans la diaspora, femmes et hommes, de toutes les provinces.",
    dates: [
      { label: "Ouverture", value: "30 novembre 2026" },
      { label: "Première vague", value: "dossiers complets reçus avant le 31 janvier 2027" },
    ],
    note: "Appel ouvert en continu. Candidature gratuite, uniquement en ligne.",
    href: "/reserve-ingenieurs",
    linkLabel: "Voir l'appel et candidater",
  },
  {
    id: "elle-fournit-2027",
    title: "Elle Fournit 2027",
    reference: "GCL-EF-2027-AC",
    public: "Entreprises congolaises dirigées par des femmes, et jeunes femmes entrepreneures de 18 à 35 ans.",
    dates: [{ label: "Candidatures", value: "du vendredi 20 novembre 2026 au vendredi 5 février 2027" }],
    note: "Candidature gratuite, uniquement en ligne.",
    href: "/elle-fournit",
    linkLabel: "Découvrir Elle Fournit 2027",
  },
];

/** Adresses citées par la note (boîtes à créer par l'hébergeur de la messagerie du Programme). */
export const EMAIL_CARRIERE = "carriere@generationcontenulocal.cd";
export const EMAIL_APPELS_OFFRES = "appels.offres@generationcontenulocal.cd";
export const EMAIL_PROTECTION_DONNEES = "protection.donnees@generationcontenulocal.cd";

export type Rubrique = "CARRIERES" | "ACHATS";
export type StatutPublication = "EN_COURS" | "CLOTURE" | "ATTRIBUE";

export const TYPES: Record<Rubrique, { value: string; label: string }[]> = {
  CARRIERES: [
    { value: "EMPLOI", label: "Emploi" },
    { value: "STAGE", label: "Stage" },
    { value: "VOLONTARIAT", label: "Volontariat" },
  ],
  ACHATS: [
    { value: "APPEL_OFFRES", label: "Appel d'offres" },
    { value: "DEMANDE_COTATION", label: "Demande de cotation" },
    { value: "MANIFESTATION_INTERET", label: "Appel à manifestation d'intérêt" },
    { value: "RESULTATS_ATTRIBUTION", label: "Résultats d'attribution" },
  ],
};

export const STATUTS: { value: StatutPublication; label: string }[] = [
  { value: "EN_COURS", label: "En cours" },
  { value: "CLOTURE", label: "Clôturé" },
  { value: "ATTRIBUE", label: "Attribué" },
];

export interface PublicationQuestion {
  id: string;
  question: string;
  reponse: string;
  createdAt: string;
}

export interface Publication {
  id: string;
  reference: string;
  objet: string;
  rubrique: Rubrique;
  rubriqueLabel: string;
  typePublication: string;
  typeLabel: string;
  description: string;
  /** Rubrique CARRIERES (note GCL-SITE-2026-11-CAR) : entité, service et zone de rattachement ; vides sinon. */
  entite: "" | "IGCL_ASBL" | "GCL_GROUP_SAS";
  entiteLabel: string;
  service: string;
  zone: string;
  zoneLabel: string;
  datePublication: string;
  dateLimiteQuestions: string | null;
  dateLimiteDepot: string | null;
  statut: StatutPublication;
  statutLabel: string;
  dossier: { url: string; libelle: string; tailleOctets: number } | null;
  questions: PublicationQuestion[];
  resultatAttribution: string;
  attribueLe: string | null;
}

export interface AdminPublication extends Publication {
  estPublie: boolean;
  publieLe: string | null;
  domaines: string[];
  dossierLibelle: string;
  dossierFichier: { id: string; originalName: string; sizeBytes: number; scanStatus: string } | null;
  alerteEnvoyeeLe: string | null;
  alerteDestinataires: number;
  updatedAt: string;
}

const KINSHASA = "Africa/Kinshasa";

function parts(iso: string, options: Intl.DateTimeFormatOptions): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("fr-FR", { timeZone: KINSHASA, ...options }).formatToParts(new Date(iso))) out[p.type] = p.value;
  return out;
}

/** « Vendredi 18 décembre 2026, 23 h 59 (heure de Kinshasa) ». */
export function formatDeadline(iso: string): string {
  const p = parts(iso, { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const day = p.weekday ?? "";
  const weekday = day.charAt(0).toUpperCase() + day.slice(1);
  return `${weekday} ${p.day} ${p.month} ${p.year}, ${Number(p.hour)} h ${p.minute} (heure de Kinshasa)`;
}

/** Date seule (« 20 novembre 2026 ») d'une date ISO AAAA-MM-JJ, sans décalage horaire. */
export function formatDay(isoDate: string): string {
  const [y = 1970, m = 1, d = 1] = isoDate.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Valeur d'un champ `datetime-local` saisi en heure de Kinshasa (UTC+1, sans heure d'été) vers ISO 8601. */
export function kinshasaLocalToIso(value: string): string | null {
  return value ? `${value}:00+01:00` : null;
}

/** ISO 8601 vers la valeur d'un champ `datetime-local` en heure de Kinshasa. */
export function isoToKinshasaLocal(iso: string | null): string {
  if (!iso) return "";
  const p = parts(iso, { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}
