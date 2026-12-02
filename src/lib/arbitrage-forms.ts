/**
 * Validation locale des formulaires du moteur d'arbitrage (fonctions pures, testees dans
 * arbitrage-forms.test.ts). Ces controles ne font que refléter les bornes de l'API pour guider la saisie :
 * la validation qui fait foi reste côté serveur, et les valeurs envoyées ne sont jamais normalisées ici.
 */
import { toNumber } from "@/lib/arbitrage";

/** Longueur minimale d'un motif (révision, contestation, décision, retour arrière…). */
export const MIN_REASON_LENGTH = 10;
/** Longueur minimale du rapport d'un avis d'audit. */
export const MIN_AUDIT_REPORT_LENGTH = 20;

/** Premier jour de publication possible de l'index LSO : 30 juin 2028, 00 h 00 à Kinshasa (UTC+1). */
export const LSO_INDEX_OPENING = new Date("2028-06-30T00:00:00+01:00");

/** Vrai seulement à partir du 30 juin 2028 : avant, seule la répétition est possible. */
export function isLsoPublicationOpen(now: Date = new Date()): boolean {
  return now.getTime() >= LSO_INDEX_OPENING.getTime();
}

/** Motif obligatoire : `min` caractères au moins une fois les espaces de bord retirés. */
export function validateReason(value: string, min = MIN_REASON_LENGTH): string | undefined {
  return value.trim().length < min ? `${min} caractères au moins.` : undefined;
}

// --- Notes d'une grille ---------------------------------------------------------------

export interface ScoredCriterion {
  ref: string;
  maxPoints: string | number;
}

export type ScoreDrafts = Record<string, { score: string }>;

/** Note d'un critère : champ vide accepté (brouillon) ; sinon nombre entre 0 et le maximum du critère. */
export function validateScoreInput(raw: string, maxPoints: string | number): string | undefined {
  if (raw === "") return undefined;
  const n = toNumber(raw);
  const max = toNumber(maxPoints) ?? 0;
  if (n === null || n < 0 || n > max) return `Note entre 0 et ${String(max).replace(".", ",")}.`;
  return undefined;
}

/** Erreurs de barème par référence de critère ; objet vide si tout est conforme. */
export function validateScores(criteria: ScoredCriterion[], drafts: ScoreDrafts): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const c of criteria) {
    const message = validateScoreInput(drafts[c.ref]?.score ?? "", c.maxPoints);
    if (message) errors[c.ref] = message;
  }
  return errors;
}

export function countFilled(criteria: ScoredCriterion[], drafts: ScoreDrafts): number {
  return criteria.filter((c) => (drafts[c.ref]?.score ?? "") !== "").length;
}

export function sumScores(criteria: ScoredCriterion[], drafts: ScoreDrafts): number {
  return criteria.reduce((sum, c) => sum + (toNumber(drafts[c.ref]?.score) ?? 0), 0);
}

/** Une évaluation ne peut être soumise que si tous ses critères sont notés et conformes au barème. */
export function canSubmitScores(criteria: ScoredCriterion[], drafts: ScoreDrafts): boolean {
  return countFilled(criteria, drafts) === criteria.length && Object.keys(validateScores(criteria, drafts)).length === 0;
}

// --- Entité, bénéficiaires, dotation RSE -----------------------------------------------

export function validateEntityName(name: string): string | undefined {
  return name.trim().length < 2 ? "Raison sociale requise." : undefined;
}

export function validateBeneficialOwner(form: { fullName: string; nationality: string; sharePercent: string }): Record<string, string> {
  const errors: Record<string, string> = {};
  if (form.fullName.trim().length < 1) errors.fullName = "Nom complet requis.";
  if (form.nationality.trim().length < 1) errors.nationality = "Nationalité requise.";
  const share = toNumber(form.sharePercent);
  if (share === null || share < 0.01 || share > 100) errors.sharePercent = "Part comprise entre 0,01 et 100 %.";
  return errors;
}

export function validateRseDeclaration(form: {
  period: string;
  amountDue: string;
  dueDate: string;
  amountPaid: string;
  paidAt: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (form.period.trim().length < 4) errors.period = "Période requise (4 caractères au moins).";
  const due = toNumber(form.amountDue);
  if (due === null || due < 0) errors.amountDue = "Montant dû requis (positif ou nul).";
  if (!form.dueDate) errors.dueDate = "Échéance requise.";
  const paid = form.amountPaid === "" ? 0 : toNumber(form.amountPaid);
  if (paid === null || paid < 0) errors.amountPaid = "Montant versé positif ou nul.";
  return errors;
}

// --- Invitation d'auditeur --------------------------------------------------------------

export function validateInvitation(form: { auditorId: string; entityId: string; mission: string; days: string }): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.auditorId) errors.auditorId = "Choisissez l'auditeur.";
  if (!form.entityId) errors.entityId = "Choisissez l'entité à auditer.";
  if (form.mission.trim().length < MIN_REASON_LENGTH) errors.mission = "Décrivez la mission (10 caractères au moins).";
  const days = toNumber(form.days);
  if (days === null || !Number.isInteger(days) || days < 1 || days > 180) errors.days = "Durée de 1 à 180 jours.";
  return errors;
}

// --- Doléances, avis d'audit, dossier LSO ------------------------------------------------

export const GRIEVANCE_CLOSED_STATUSES = ["RESOLVED", "REJECTED"];

/** Clore un signalement (résolu / rejeté) exige une réponse motivée. */
export function validateGrievanceResponse(status: string, response: string): string | undefined {
  if (GRIEVANCE_CLOSED_STATUSES.includes(status) && response.trim().length < MIN_REASON_LENGTH) {
    return "Une réponse motivée (10 caractères au moins) est requise pour clore.";
  }
  return undefined;
}

export function validateAuditReport(report: string): string | undefined {
  return report.trim().length < MIN_AUDIT_REPORT_LENGTH ? "Le rapport doit compter 20 caractères au moins." : undefined;
}

/** Note d'un pilier LSO : entier de 0 à 20 ; vide accepté (brouillon). */
export function validatePillarNote(raw: string): string | undefined {
  if (raw === "") return undefined;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 20 ? undefined : "Entier de 0 à 20.";
}

export function pillarNotesComplete(pillars: string[]): boolean {
  return pillars.length === 5 && pillars.every((p) => p !== "" && validatePillarNote(p) === undefined);
}

/** Note totale du dossier LSO ; null tant que les cinq piliers ne sont pas tous saisis. */
export function lsoTotal(pillars: string[]): number | null {
  return pillarNotesComplete(pillars) ? pillars.reduce((sum, p) => sum + Number(p), 0) : null;
}
