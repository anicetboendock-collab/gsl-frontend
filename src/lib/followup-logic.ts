/**
 * Logique pure du suivi de projet (sans React ni réseau) : validation des saisies des modales
 * (dépôt de livrable, avis, décision), règle d'affichage des montants et parcours du projet.
 */
import type {
  Criterion,
  FollowUpDetail,
  FollowUpHeader,
  Recommendation,
} from "@/lib/followup";

export const MAX_DEPOSIT_BYTES = 50 * 1024 * 1024;
export const DEPOSIT_EXTENSIONS = [
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".zip",
];
export const MIN_TEXT = 5;

/** Message d'erreur du fichier d'un dépôt, ou null s'il est acceptable. */
export function validateDepositFile(
  file: { name: string; size: number } | null,
): string | null {
  if (!file) return "Choisissez le fichier du livrable.";
  if (file.size <= 0) return "Ce fichier est vide.";
  if (file.size > MAX_DEPOSIT_BYTES) return "Le fichier dépasse 50 Mo.";
  const name = file.name.toLowerCase();
  if (!DEPOSIT_EXTENSIONS.some((ext) => name.endsWith(ext)))
    return "Format non accepté (PDF, Word, Excel, PowerPoint ou ZIP).";
  return null;
}

/** Étape 1 de l'avis : toutes les notes renseignées, entières et comprises entre 0 et le maximum du critère. */
export function validateOpinionScores(
  criteria: Criterion[],
  scores: Record<string, string>,
): string | null {
  for (const c of criteria) {
    const raw = scores[c.code];
    if (raw === undefined || raw === "")
      return `Notez le critère « ${c.label} ».`;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > c.max)
      return `La note de « ${c.label} » doit être comprise entre 0 et ${c.max}.`;
  }
  return null;
}

/** Étape 2 de l'avis : commentaire et recommandation. */
export function validateOpinionVerdict(
  comment: string,
  recommendation: Recommendation | "",
): string | null {
  if (comment.trim().length < MIN_TEXT)
    return "Le commentaire doit faire au moins 5 caractères.";
  if (!recommendation) return "Choisissez une recommandation.";
  return null;
}

export type DecisionOutcome = "VALIDE" | "A_CORRIGER" | "REJETE";

export interface DecisionDraft {
  outcome: DecisionOutcome;
  motivation: string;
  corrections: string;
  canValidateTranche: boolean;
}

/** Contrôle de la décision du Programme / du responsable du suivi ; retourne le premier problème. */
export function validateDecision(d: DecisionDraft): string | null {
  if (d.outcome === "VALIDE" && !d.canValidateTranche)
    return "La tranche n'est pas encore validable (avis de la supervision manquants).";
  if (d.motivation.trim().length < MIN_TEXT)
    return "La motivation doit faire au moins 5 caractères.";
  if (d.outcome === "A_CORRIGER" && d.corrections.trim().length < MIN_TEXT)
    return "Précisez les corrections attendues (5 caractères au moins).";
  return null;
}

/**
 * Montants confidentiels : ne s'affichent que si l'API a déclaré le visiteur autorisé
 * (`viewer.amountsVisible`). Pas de repli sur le rôle : l'API retire déjà les clés de montant.
 */
export function canShowAmounts(
  followUp: Pick<FollowUpDetail, "viewer">,
): boolean {
  return followUp.viewer.amountsVisible === true;
}

export type JourneyState = "done" | "current" | "todo" | "unknown";

export interface JourneyPhase {
  id: "candidature" | "projet" | "spme";
  label: string;
  state: JourneyState;
  detail: string;
}

/**
 * Parcours candidature validée → projet suivi → sPME. Un dossier de suivi n'existe que pour une candidature
 * validée. La phase « sPME » n'est pas portée par l'API du suivi : elle reste « inconnue » tant que le projet n'est
 * pas terminé, et ne devient « à venir » qu'à la clôture ; le rattachement à une sPME ne se déduit pas ici.
 */
export function projectJourney(
  followUp: Pick<FollowUpHeader, "status" | "stepLabel" | "outcome">,
): JourneyPhase[] {
  const closedWell = followUp.status === "TERMINE";
  const stopped = followUp.status === "ABANDONNE";
  const spme: JourneyPhase = {
    id: "spme",
    label: "sPME",
    state: closedWell ? "todo" : "unknown",
    detail: closedWell
      ? followUp.outcome
        ? `Issue : ${followUp.outcome.label}. Le suivi de la jeune entreprise se poursuit dans le module Suivi sPME.`
        : "Projet terminé : la suite relève du module Suivi sPME."
      : stopped
        ? "Projet arrêté : pas de passage en sPME."
        : "Après la clôture du projet.",
  };
  return [
    {
      id: "candidature",
      label: "Candidature validée",
      state: "done",
      detail: "Retenue par le Programme.",
    },
    {
      id: "projet",
      label: "Projet suivi",
      state: closedWell || stopped ? "done" : "current",
      detail: stopped
        ? "Abandonné."
        : closedWell
          ? "Livrables clos."
          : `Étape : ${followUp.stepLabel}.`,
    },
    spme,
  ];
}
