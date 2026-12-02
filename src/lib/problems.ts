/**
 * Logique pure des problématiques industrielles (cahier des charges §4.5) : niveaux de
 * confidentialité, étapes du cycle de revue et de publication, visibilité. Aucune dépendance
 * à React : testée dans `problems.test.ts`.
 */

export type ConfidentialityLevel = "PUBLIC" | "RESTRICTED" | "CONFIDENTIAL";
export type BadgeTone = "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted";

export interface ConfidentialityInfo {
  value: ConfidentialityLevel;
  label: string;
  tone: BadgeTone;
  /** Ce que cela signifie pour l'entreprise. */
  summary: string;
  /** Qui peut lire la problématique une fois publiée. */
  audience: string;
}

export const CONFIDENTIALITY_LEVELS: ConfidentialityInfo[] = [
  {
    value: "PUBLIC",
    label: "Publique",
    tone: "success",
    summary: "Le besoin est présenté dans le catalogue de la plateforme, une fois validé par l'administration.",
    audience:
      "Visible des étudiants, chercheurs, professeurs, investisseurs et partenaires, et sur le site public (guichets et verrous).",
  },
  {
    value: "RESTRICTED",
    label: "Restreinte",
    tone: "warning",
    summary: "Le besoin n'apparaît pas dans le catalogue public ; il est réservé aux acteurs du programme concernés.",
    audience: "Administration du programme et candidats ou encadreurs rattachés à la problématique.",
  },
  {
    value: "CONFIDENTIAL",
    label: "Confidentielle",
    tone: "danger",
    summary: "Le besoin reste connu de l'entreprise et de l'administration ; aucune diffusion dans les catalogues.",
    audience: "Votre organisation et l'administration du programme, sous engagement de confidentialité.",
  },
];

const CONFIDENTIALITY_BY_VALUE = new Map(CONFIDENTIALITY_LEVELS.map((level) => [level.value as string, level]));

export function confidentialityInfo(value: string | null | undefined): ConfidentialityInfo | null {
  return (value && CONFIDENTIALITY_BY_VALUE.get(value)) || null;
}

export function confidentialityLabel(value: string | null | undefined): string {
  return confidentialityInfo(value)?.label ?? (value || "Non précisée");
}

/** Une problématique n'entre dans le catalogue public que publiée ET de confidentialité publique. */
export function isListedPublicly(status: string, confidentiality: string): boolean {
  return status === "PUBLISHED" && confidentiality === "PUBLIC";
}

// --- Cycle de revue et de publication -------------------------------------------------------

export type LifecycleState = "done" | "current" | "todo" | "failed";

export interface LifecycleStep {
  key: string;
  label: string;
  state: LifecycleState;
}

/** Ordre du parcours nominal ; « Rejetée » et « Clôturée » sont des issues. */
const NOMINAL_ORDER = ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "PUBLISHED"] as const;
const STEP_LABELS: Record<string, string> = {
  DRAFT: "Brouillon",
  SUBMITTED: "Soumise",
  UNDER_REVIEW: "En revue",
  PUBLISHED: "Publiée",
  REJECTED: "Rejetée",
  CLOSED: "Clôturée",
};

/**
 * Étapes affichées pour un statut : brouillon → soumise → en revue → publiée, puis « Rejetée »
 * (à la place de « Publiée ») ou « Clôturée » (après « Publiée »).
 */
export function lifecycleSteps(status: string): LifecycleStep[] {
  if (status === "REJECTED") {
    return [
      { key: "SUBMITTED", label: STEP_LABELS.SUBMITTED!, state: "done" },
      { key: "UNDER_REVIEW", label: STEP_LABELS.UNDER_REVIEW!, state: "done" },
      { key: "REJECTED", label: STEP_LABELS.REJECTED!, state: "failed" },
    ];
  }
  const closed = status === "CLOSED";
  const index = closed ? NOMINAL_ORDER.indexOf("PUBLISHED") : NOMINAL_ORDER.indexOf(status as (typeof NOMINAL_ORDER)[number]);
  const nominal = NOMINAL_ORDER.filter((key) => key !== "DRAFT" || status === "DRAFT").map((key): LifecycleStep => {
    const position = NOMINAL_ORDER.indexOf(key);
    let state: LifecycleState = "todo";
    if (index >= 0) {
      if (position < index || (closed && position === index)) state = "done";
      else if (position === index) state = "current";
    }
    return { key, label: STEP_LABELS[key]!, state };
  });
  if (closed) nominal.push({ key: "CLOSED", label: STEP_LABELS.CLOSED!, state: "current" });
  return nominal;
}

/** Phrase d'explication du statut courant, adaptée à la confidentialité et au mode anonyme. */
export function statusExplanation(status: string, confidentiality: string, isAnonymous = false): string {
  switch (status) {
    case "DRAFT":
      return "Brouillon : la problématique n'a pas encore été soumise à l'administration.";
    case "SUBMITTED":
      return "Soumise : elle attend la prise en charge de l'administration du programme.";
    case "UNDER_REVIEW":
      return "En revue : l'administration examine la problématique. Vous serez prévenu de la décision.";
    case "PUBLISHED": {
      const anon = isAnonymous ? " Le nom de votre entreprise n'est pas affiché." : "";
      if (confidentiality === "PUBLIC") return `Publiée : elle est visible dans le catalogue de la plateforme.${anon}`;
      return `Publiée, mais de confidentialité ${confidentialityLabel(confidentiality).toLowerCase()} : elle n'apparaît pas dans le catalogue public.${anon}`;
    }
    case "REJECTED":
      return "Rejetée : l'administration n'a pas retenu la problématique. Vous pouvez en déposer une nouvelle en tenant compte du motif.";
    case "CLOSED":
      return "Clôturée : la problématique n'est plus ouverte aux candidatures.";
    default:
      return "";
  }
}

/** Filtres de statut proposés dans « Mes problématiques ». */
export const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: "", label: "Tous les statuts" },
  { value: "SUBMITTED", label: "Soumises" },
  { value: "UNDER_REVIEW", label: "En revue" },
  { value: "PUBLISHED", label: "Publiées" },
  { value: "REJECTED", label: "Rejetées" },
  { value: "CLOSED", label: "Clôturées" },
  { value: "DRAFT", label: "Brouillons" },
];

export function filterByStatus<T extends { status: string }>(items: T[], status: string): T[] {
  return status ? items.filter((item) => item.status === status) : items;
}

/** Nombre de problématiques par statut (pour les compteurs des filtres). */
export function countByStatus(items: { status: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) counts[item.status] = (counts[item.status] ?? 0) + 1;
  return counts;
}

/**
 * Motif de décision renvoyé par l'API, quel que soit le nom retenu (champ non figé dans le contrat :
 * voir le rapport de la tâche C-04). Renvoie null s'il n'y en a pas.
 */
export function decisionReason(problem: Record<string, unknown>): string | null {
  for (const key of ["reviewComment", "decisionComment", "rejectionReason", "reviewNote"]) {
    const value = problem[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}
