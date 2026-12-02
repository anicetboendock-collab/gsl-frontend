/**
 * Logique pure des formulaires en modale des jurys (suivi des jurys, espace des membres) : validation par étape
 * et préparation de l'affichage. Aucun appel d'API ici : les requêtes et leurs formats ne changent pas.
 */

import { hasErrors, validateReason, type FieldErrors } from "@/lib/admin-programme";
import type { Criterion } from "@/lib/juries";

export { hasErrors, validateReason };
export type { FieldErrors };

/** Motif minimal (côté interface) d'une annulation, d'un retrait ou d'une délibération. */
export const MIN_JURY_REASON = 10;

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export interface SessionForm {
  title: string;
  scheduledAt: string;
  endsAt?: string;
  mode: "PRESENTIEL" | "VISIO";
  place: string;
  videoLink: string;
}

/** Étape « Type et intitulé » de la création d'une session. */
export function validateSessionIdentity(form: Pick<SessionForm, "title">): FieldErrors {
  const errors: FieldErrors = {};
  const title = form.title.trim();
  if (!title) errors.title = "Intitulé : champ obligatoire.";
  else if (title.length < 3) errors.title = "Intitulé : 3 caractères minimum.";
  return errors;
}

/** Étape « Date et lieu » (création et replanification). */
export function validateSessionSchedule(form: Pick<SessionForm, "scheduledAt" | "endsAt" | "mode" | "videoLink">): FieldErrors {
  const errors: FieldErrors = {};
  const start = form.scheduledAt ? new Date(form.scheduledAt) : null;
  if (!form.scheduledAt) errors.scheduledAt = "Date et heure : champ obligatoire.";
  else if (!start || Number.isNaN(start.getTime())) errors.scheduledAt = "Date et heure invalides.";
  if (form.endsAt) {
    const end = new Date(form.endsAt);
    if (Number.isNaN(end.getTime())) errors.endsAt = "Heure de fin invalide.";
    else if (start && !Number.isNaN(start.getTime()) && end <= start) errors.endsAt = "La fin doit être postérieure au début.";
  }
  if (form.mode === "VISIO" && form.videoLink.trim() && !isHttpUrl(form.videoLink)) {
    errors.videoLink = "Lien invalide : il doit commencer par https://.";
  }
  return errors;
}

export function validateSessionForm(form: SessionForm): FieldErrors {
  return { ...validateSessionIdentity(form), ...validateSessionSchedule(form) };
}

/** Retrait d'un membre : motif obligatoire dès que la convocation est partie. */
export function validateWithdrawal(reason: string, convocationSent: boolean): string | undefined {
  if (!convocationSent && reason.trim() === "") return undefined;
  return validateReason(reason, MIN_JURY_REASON);
}

export function validateCancellation(reason: string): string | undefined {
  return validateReason(reason, MIN_JURY_REASON);
}

/** Choix du membre à ajouter : une personne doit être sélectionnée dans la liste trouvée. */
export function validateMemberPick(pickedId: string | null | undefined): string | undefined {
  return pickedId ? undefined : "Choisissez une personne dans la liste des résultats.";
}

export function validateDossierChoice(kind: string, value: { choice: string; title: string }): string | undefined {
  if (kind === "BOOTCAMP_NMVF") return value.title.trim() ? undefined : "Indiquez le nom ou le libellé du participant.";
  return value.choice ? undefined : "Choisissez un dossier prêt à être évalué.";
}

export interface DeliberationForm {
  outcome: string;
  motivation: string;
  votesFor: string;
  votesAgainst: string;
  abstentions: string;
}

/** Décision du jury : issue, motivation (10 caractères au moins) et décompte facultatif des voix. */
export function validateDeliberation(form: DeliberationForm, quorum?: { evaluations: number; quorum: number }): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.outcome) errors.outcome = "Choisissez la décision du jury.";
  const motivation = validateReason(form.motivation, MIN_JURY_REASON);
  if (motivation) errors.motivation = motivation;
  for (const key of ["votesFor", "votesAgainst", "abstentions"] as const) {
    const raw = form[key].trim();
    if (raw !== "" && !/^\d+$/.test(raw)) errors[key] = "Nombre entier positif attendu.";
  }
  if (quorum && quorum.evaluations < quorum.quorum) {
    errors.quorum = `Quorum non atteint : ${quorum.evaluations} évaluation(s) sur ${quorum.quorum} requises.`;
  }
  return errors;
}

/** Notation d'un dossier : un entier entre 0 et le maximum du critère, pour chaque critère. */
export function validateScores(criteria: Criterion[], values: Record<string, string>): FieldErrors {
  const errors: FieldErrors = {};
  for (const c of criteria) {
    const raw = (values[c.code] ?? "").trim();
    if (raw === "") errors[c.code] = "Note obligatoire.";
    else if (!/^\d+$/.test(raw)) errors[c.code] = "Entier positif attendu.";
    else if (Number(raw) > c.max) errors[c.code] = `Maximum ${c.max}.`;
  }
  return errors;
}

/** Somme brute saisie (aide à la relecture, la moyenne officielle est calculée par l'API). */
export function scoresSummary(criteria: Criterion[], values: Record<string, string>): { total: number; max: number } {
  let total = 0;
  let max = 0;
  for (const c of criteria) {
    max += c.max;
    const raw = values[c.code];
    if (raw !== undefined && raw !== "" && Number.isFinite(Number(raw))) total += Number(raw);
  }
  return { total, max };
}

/** Déclaration de conflits d'intérêts : une nature lisible par conflit déclaré. */
export function validateConflictNatures(natures: Record<string, string>): FieldErrors {
  const errors: FieldErrors = {};
  for (const [id, nature] of Object.entries(natures)) {
    const t = nature.trim();
    if (t !== "" && t.length < 3) errors[id] = "Précisez la nature du conflit (3 caractères minimum).";
  }
  return errors;
}

export function validateAttestation(checked: boolean, label = "l'attestation sur l'honneur"): string | undefined {
  return checked ? undefined : `Cochez ${label} pour continuer.`;
}

export function declaredConflicts(natures: Record<string, string>): { dossierId: string; nature: string }[] {
  return Object.entries(natures)
    .filter(([, nature]) => nature.trim())
    .map(([dossierId, nature]) => ({ dossierId, nature }));
}

export interface CertificationForm {
  firm: string;
  dueDate: string;
}

export function validateCertification(form: CertificationForm, file: { type: string; size: number } | null): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.firm.trim()) errors.firm = "Cabinet : champ obligatoire.";
  if (form.dueDate && Number.isNaN(new Date(form.dueDate).getTime())) errors.dueDate = "Échéance invalide.";
  if (file) {
    if (file.type !== "application/pdf") errors.file = "Le rapport doit être un fichier PDF.";
    else if (file.size > 10 * 1024 * 1024) errors.file = "Fichier trop volumineux (10 Mo maximum).";
  }
  return errors;
}

export function validateReportPeriod(period: { periodStart: string; periodEnd: string }): FieldErrors {
  const errors: FieldErrors = {};
  if (!period.periodStart) errors.periodStart = "Date de début obligatoire.";
  if (!period.periodEnd) errors.periodEnd = "Date de fin obligatoire.";
  if (period.periodStart && period.periodEnd && period.periodEnd < period.periodStart) {
    errors.periodEnd = "La fin doit être postérieure au début.";
  }
  return errors;
}

/** Cibles annuelles : nombres positifs ; les cases vides sont ignorées à l'envoi. */
export function validateTargets(targets: Record<string, string>): FieldErrors {
  const errors: FieldErrors = {};
  for (const [code, value] of Object.entries(targets)) {
    const t = value.trim();
    if (t !== "" && !(Number.isFinite(Number(t)) && Number(t) >= 0)) errors[code] = "Nombre positif attendu.";
  }
  return errors;
}

/** Un membre ne signe ni le procès-verbal qu'il a préparé, ni deux fois. */
export function canSignMinutes(minutes: { canSign: boolean; isPreparer: boolean; mySignatureAt: string | null }): boolean {
  return minutes.canSign && !minutes.isPreparer && !minutes.mySignatureAt;
}
