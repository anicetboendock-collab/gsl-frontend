/**
 * Fiches publiques (analyse et recommandations du 9 novembre 2026) : chaîne « du besoin à la capacité » de chaque
 * guichet, signalement d'une fiche obsolète ou erronée, résultats du Programme. Types des réponses de l'API
 * `backend/fiches` (clés en camelCase) et aides isomorphes (aucun hook).
 */

export type Confirmation = "CONFIRME" | "PISTE";

export interface Besoin {
  source: "PROBLEME" | "SUJET" | "TDR";
  sourceLabel: string;
  reference: string;
  titre: string;
  acheteur: string | null;
  statutLabel: string;
  confirmation: Confirmation;
  confirmationLabel: string;
  misAJourLe: string | null;
  echeance: string | null;
  ouvert: boolean;
  lien: string | null;
  province?: string | null;
  nature?: string;
  niveau?: string;
}

export interface GuichetChaine {
  guichet: { code: string; slug: string; name: string; isSensitive: boolean };
  sujetsActifs: boolean;
  responsable: { designe: boolean; fonction: string; contactPath: string };
  tdr: {
    reference: string;
    version: string;
    contexte: string[];
    objectifs: string[];
    sousGuichets: { nom: string; objectif: string; exemples: string }[];
    entreprisesConcernees: string;
  } | null;
  informationACompleter: string;
  misAJourLe: string | null;
  gouvernance: { dispositions: string[]; problematiques: string; acheteurs: string } | null;
  besoins: {
    confirmes: Besoin[];
    pistes: Besoin[];
    pistesTdr: Besoin[];
    pistesTdrIntro: string;
    totalConfirmes: number;
    totalPistes: number;
    nombreProblematiques: number;
    nombreSujets: number;
  } | null;
  exigences: {
    programme: string[];
    acheteurs: string;
    volumesPrix: string;
    livraisonCalendrier: string;
    commandePublique: string;
  } | null;
  offreLocale: { mpmeDeclarees: number | null; masque: boolean; note: string } | null;
  ecart: { imports: string | null; contexte: string[]; objectifs: string[]; capacitesLocales: string } | null;
  actions: { apresJury: string; accesMarche: string; laureats: string[]; gratuite: string } | null;
  opportunites: {
    sujetsOuverts: Besoin[];
    verrousOuverts: Besoin[];
    appelCandidatures: { ouvert: boolean; periode: string | null };
    appelProblematiques: string;
    participer: { profil: string; demarche: string }[];
    evenements: { id: string; nom: string; type: string; ville: string; debut: string }[];
  } | null;
}

export interface GuichetFicheSummary {
  code: string;
  slug: string;
  name: string;
  isSensitive: boolean;
  misAJourLe: string | null;
  besoinsConfirmes: number | null;
  pistes: number | null;
}

export interface ResultatIndicateur {
  cle: string;
  titre: string;
  valeur: number | null;
  unite: string;
  details: { label: string; valeur: number | null }[];
  statut: "PUBLIE" | "EN_CONSTITUTION" | "A_VENIR";
  message: string | null;
  methode: string;
  limites: string;
  source: string;
}

export interface Resultats {
  calculeLe: string;
  periode: string;
  frequence: string;
  perimetre: string;
  indicateurs: ResultatIndicateur[];
}

export const REPORT_REASONS = [
  { value: "OBSOLETE", label: "Information obsolète (plus à jour)" },
  { value: "ERRONEE", label: "Information erronée" },
  { value: "INCOMPLETE", label: "Information incomplète" },
  { value: "LIEN", label: "Lien ou document inaccessible" },
  { value: "AUTRE", label: "Autre" },
] as const;

export const REPORT_STATUS_LABELS: Record<string, string> = {
  NEW: "Nouveau",
  IN_PROGRESS: "En cours de vérification",
  CORRECTED: "Fiche corrigée",
  DISMISSED: "Sans suite",
};

export const SIGNALER_PATH = "/signaler-une-fiche";

/** Lien vers le formulaire de signalement, pré-rempli avec la page (et le verrou) concernés. */
export function signalerHref(page: string, extra: { problemId?: string; motif?: "QUESTION" } = {}): string {
  const q = new URLSearchParams({ page });
  if (extra.problemId) q.set("verrou", extra.problemId);
  if (extra.motif) q.set("motif", extra.motif);
  return `${SIGNALER_PATH}?${q.toString()}`;
}

/** Filtres du catalogue public des sujets (`/sujets`, paramètres lus par la page du catalogue, non modifiée). */
export interface CatalogueFiltres {
  guichet?: string;
  province?: string;
  nature?: "ETUDE" | "PROTOTYPE_PILOTE";
  niveau?: "LEGER" | "MOYEN" | "LOURD";
  filiere?: string;
}

export function catalogueHref(filtres: CatalogueFiltres = {}): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(filtres)) if (value) q.set(key, value);
  const s = q.toString();
  return s ? `/sujets?${s}` : "/sujets";
}

export function formatDateFr(value: string | null | undefined): string {
  if (!value) return "";
  return new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

export function guichetShort(code: string): string {
  return code.replace(/^GCL-/, "");
}
