/**
 * Règles d'affichage public des guichets et des verrous (cahier des charges §4.3). Fonctions pures, appliquées aux
 * réponses des routes publiques déjà utilisées : l'API reste la seule autorité, ces filtres sont une seconde barrière.
 */
import type { GuichetDetail, GuichetPublishedProblem, GuichetResourceItem, GuichetSummary } from "@/lib/server-api";

/** Guichet « Défense, sécurité et ingénierie tactique » : aucun besoin, aucune entreprise, aucun verrou publié. */
export const DSEC_CODE = "GCL-DSEC";

export function isSensitiveGuichet(guichet: { code?: string; isSensitive?: boolean }): boolean {
  return guichet.isSensitive === true || guichet.code === DSEC_CODE;
}

/** Ressources téléchargeables à afficher ; pour un guichet sensible, seuls les termes de référence officiels. */
export function publicResources(guichet: Pick<GuichetDetail, "code" | "isSensitive" | "resources">): GuichetResourceItem[] {
  const sensitive = isSensitiveGuichet(guichet);
  return guichet.resources.filter((r) => Boolean(r.downloadUrl) && (!sensitive || r.kind === "TDR"));
}

/** Retire tout verrou rattaché à un guichet sensible, quelle que soit la réponse reçue. */
export function publicVerrous(problems: GuichetPublishedProblem[], guichets: GuichetSummary[]): GuichetPublishedProblem[] {
  const sensitive = new Set(guichets.filter(isSensitiveGuichet).map((g) => g.id));
  return problems.filter((p) => !p.guichet || (!sensitive.has(p.guichet.id) && p.guichet.code !== DSEC_CODE));
}

export type VerrouEcheance = "" | "ouvertes" | "depassees";

export interface VerrouFilters {
  q: string;
  echeance: VerrouEcheance;
}

type RawParam = string | string[] | undefined;

const first = (value: RawParam): string => (Array.isArray(value) ? value[0] : value) ?? "";

export function readVerrouFilters(params: { q?: RawParam; echeance?: RawParam }): VerrouFilters {
  const echeance = first(params.echeance);
  return {
    q: first(params.q).trim().slice(0, 100),
    echeance: echeance === "ouvertes" || echeance === "depassees" ? echeance : "",
  };
}

const fold = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

const kinshasaDay = (date: Date): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kinshasa", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

/** Une échéance reste ouverte jusqu'à la fin de son jour (heure de Kinshasa) ; sans échéance, rien n'est dépassé. */
export function isDeadlinePassed(deadline: string | null, now: Date = new Date()): boolean {
  if (!deadline) return false;
  const date = new Date(deadline);
  if (Number.isNaN(date.getTime())) return false;
  return kinshasaDay(date) < kinshasaDay(now);
}

export function verrouSkills(problem: Pick<GuichetPublishedProblem, "requiredSkills">): string[] {
  return Array.isArray(problem.requiredSkills) ? problem.requiredSkills.filter((s) => typeof s === "string" && s.trim() !== "") : [];
}

/** Recherche (tous les mots, sans tenir compte des accents) et état de l'échéance, sur la liste déjà reçue. */
export function filterVerrous(problems: GuichetPublishedProblem[], filters: VerrouFilters, now: Date = new Date()): GuichetPublishedProblem[] {
  const words = fold(filters.q).split(/\s+/).filter(Boolean);
  return problems.filter((p) => {
    if (filters.echeance === "ouvertes" && isDeadlinePassed(p.deadline, now)) return false;
    if (filters.echeance === "depassees" && !isDeadlinePassed(p.deadline, now)) return false;
    if (words.length === 0) return true;
    const text = fold([p.title, p.description, p.company?.name ?? "", ...verrouSkills(p)].join(" "));
    return words.every((w) => text.includes(w));
  });
}
