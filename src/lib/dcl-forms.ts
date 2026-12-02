/**
 * Saisies du module « Foi et Prospérité » : schémas Zod par étape de modale et mise en forme des corps de requête.
 * Logique pure (couverte par `dcl-forms.test.ts`). Le serveur reste seul juge ; ces contrôles évitent les envois
 * manifestement incomplets. Les chemins et le format des corps envoyés à `/dcl/*` ne changent pas.
 */
import { z } from "zod";
import { motifError } from "@/lib/admin-motif";

export type Errors = Record<string, string>;

/** Erreurs d'un schéma, une par champ (clé : nom du champ). Objet vide si la saisie est acceptable. */
export function zodErrors(schema: z.ZodTypeAny, value: unknown): Errors {
  const result = schema.safeParse(value);
  if (result.success) return {};
  const errors: Errors = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "form");
    errors[key] ??= issue.message;
  }
  return errors;
}

const REQUIRED = "Ce champ est obligatoire.";
const required = () => z.string().trim().min(1, REQUIRED);
const email = () => z.string().trim().min(1, REQUIRED).email("Adresse de courriel invalide.");

/** « 12,5 » ou « 12.5 » : au plus deux décimales, jamais négatif. */
const AMOUNT = /^\d+(\.\d{1,2})?$/;
const AMOUNT_MESSAGE = "Montant invalide (chiffres sans espaces ; point pour les décimales, deux au plus).";

export function isAmount(value: string, { positive = false } = {}): boolean {
  if (!AMOUNT.test(value)) return false;
  return !positive || Number(value) > 0;
}

const optionalAmount = () => z.string().refine((v) => !v.trim() || isAmount(v), AMOUNT_MESSAGE);

export function isYear(value: string, min = 1900, max = new Date().getFullYear()): boolean {
  if (!/^\d{4}$/.test(value.trim())) return false;
  const year = Number(value);
  return year >= min && year <= max;
}

const year = (message = "Indiquez une année sur quatre chiffres, jamais dans le futur.") =>
  z.string().refine((v) => isYear(v), message);

// --- Inscriptions ------------------------------------------------------------------------------------------------

export const fideleCommunitySchema = z
  .object({ egliseId: z.string(), egliseNonPartenaire: z.string() })
  .superRefine((v, ctx) => {
    if (!v.egliseId && !v.egliseNonPartenaire.trim()) {
      ctx.addIssue({ code: "custom", path: ["egliseNonPartenaire"], message: "Indiquez votre communauté." });
    }
  });

export const fideleProfileSchema = z
  .object({
    nom: required(),
    anneeNaissance: year(),
    membreDepuisAnnee: year(),
    commune: required(),
    ville: required(),
    responsabilite: z.string(),
    responsabiliteAutre: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.responsabilite === "AUTRE" && !v.responsabiliteAutre.trim()) {
      ctx.addIssue({ code: "custom", path: ["responsabiliteAutre"], message: "Précisez votre responsabilité." });
    }
  });

export const phoneSchema = z.object({
  telephone: z.string().trim().min(9, "Indiquez un numéro de téléphone complet."),
  codeSms: z.string().trim().regex(/^\d{4,6}$/, "Saisissez le code de confirmation (chiffres)."),
});

export const passwordSchema = z
  .string()
  .min(12, "12 caractères au moins.")
  .refine((v) => /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v) && /[^A-Za-z0-9]/.test(v), "Ajoutez minuscule, majuscule, chiffre et caractère spécial.");

export const accountSchema = z.object({ email: email(), password: passwordSchema });

export const representativeSchema = z.object({ fullName: required(), email: email(), password: passwordSchema });

export const DATA_CONSENT_MESSAGE = "Le consentement au traitement de vos données est obligatoire.";
export const TERMS_MESSAGE = "Acceptez les conditions d'utilisation.";
export const POLICIES_MESSAGE = "Acceptez la Politique anticorruption et la Politique de tolérance zéro (acte d'engagement individuel).";

const accepted = (message: string) => z.boolean().refine((v) => v, message);

export const dataConsentSchema = z.object({ consent: accepted(DATA_CONSENT_MESSAGE) });
export const accountConsentSchema = z.object({ terms: accepted(TERMS_MESSAGE), policies: accepted(POLICIES_MESSAGE) });

export const communitySchema = z.object({
  nom: required(),
  denomination: required(),
  ville: required(),
  courriel: z.string().refine((v) => !v.trim() || z.string().email().safeParse(v.trim()).success, "Adresse de courriel invalide."),
});

export const changeCommunitySchema = z.object({
  membreDepuisAnnee: year(),
  consent: accepted(DATA_CONSENT_MESSAGE),
});

// --- Projet, messages, désignation -----------------------------------------------------------------------------

export const projectIdeaSchema = z.object({
  titre: z.string().trim().min(1, "Indiquez le titre de votre idée."),
  description: z.string().trim().min(1, "Décrivez votre idée."),
});

export const projectNeedSchema = z.object({ besoinEstimeUsd: optionalAmount() });

export function designationErrors(responsableId: string, reponses: string[]): Errors {
  const errors: Errors = {};
  if (!responsableId) errors.responsableId = "Choisissez votre responsable religieux.";
  reponses.forEach((r, i) => {
    if (!r.trim()) errors[`q${i}`] = "Les trois réponses sont obligatoires.";
  });
  return errors;
}

// --- Communauté ------------------------------------------------------------------------------------------------

export type PvAmounts = Record<string, { USD: string; CDF: string }>;

export function pvErrors(dimancheId: string, amounts: PvAmounts): Errors {
  const errors: Errors = {};
  if (!dimancheId) errors.dimancheId = "Choisissez la levée de fonds.";
  const values = Object.values(amounts).flatMap((v) => [v.USD, v.CDF]).filter((v) => v.trim());
  if (values.some((v) => !isAmount(v))) errors.lignes = AMOUNT_MESSAGE;
  else if (!values.length) errors.lignes = "Saisissez au moins un montant compté.";
  return errors;
}

export function pvLines(amounts: PvAmounts): { projetId: string; devise: "USD" | "CDF"; montant: string }[] {
  return Object.entries(amounts).flatMap(([projetId, v]) =>
    (["USD", "CDF"] as const).filter((devise) => v[devise]).map((devise) => ({ projetId, devise, montant: v[devise] })),
  );
}

export const donationSchema = z.object({
  projetId: z.string().min(1, "Choisissez le projet."),
  montant: z.string().refine((v) => isAmount(v, { positive: true }), "Indiquez le montant reçu (supérieur à zéro)."),
});

export const CHURCH_ROLES = ["PASTEUR", "REFERENT", "TRESORIER", "COMPTEUR_EXTERNE"];

/** Lignes « adresse;RÔLE » : les lignes vides sont ignorées, les lignes fautives sont signalées (jamais écartées en silence). */
export function parseRoles(text: string): { roles: { email: string; role: string }[]; invalid: number[] } {
  const roles: { email: string; role: string }[] = [];
  const invalid: number[] = [];
  text.split("\n").forEach((line, i) => {
    if (!line.trim()) return;
    const [mail = "", role = ""] = line.split(";").map((x) => x.trim());
    const upper = role.toUpperCase();
    if (!z.string().email().safeParse(mail).success || !CHURCH_ROLES.includes(upper)) invalid.push(i + 1);
    else roles.push({ email: mail, role: upper });
  });
  return { roles, invalid };
}

export const QUARTER = /^20\d{2}T[1-4]$/;

// --- Équipe GCL ----------------------------------------------------------------------------------------------

export interface AvisDraft {
  viabilite: string;
  marche: string;
  conformiteLoi: string;
  absencePreteNom: boolean;
  decision: string;
  commentaire: string;
  montantCibleUsd: string;
}

export interface PosteDraft {
  libelle: string;
  montantUsd: string;
}

export interface TrancheDraft {
  rang: number;
  montantUsd: string;
  jalonRequis: string;
  beneficiairePaiement: string;
}

export function avisDecisionErrors(avis: AvisDraft): Errors {
  const errors: Errors = {};
  if (avis.decision === "VALIDE") {
    if (avis.montantCibleUsd.trim() && !isAmount(avis.montantCibleUsd, { positive: true })) errors.montantCibleUsd = AMOUNT_MESSAGE;
  } else {
    const problem = motifError(avis.commentaire);
    if (problem) errors.commentaire = problem;
  }
  return errors;
}

export function avisBudgetErrors(postes: PosteDraft[], tranches: TrancheDraft[]): Errors {
  const errors: Errors = {};
  if (postes.some((p) => p.montantUsd.trim() && !isAmount(p.montantUsd))) errors.postes = `Postes : ${AMOUNT_MESSAGE}`;
  else if (postes.some((p) => !!p.libelle.trim() !== !!p.montantUsd.trim())) errors.postes = "Chaque poste a un libellé et un montant.";
  if (tranches.some((t) => t.montantUsd.trim() && !isAmount(t.montantUsd, { positive: true }))) errors.tranches = `Tranches : ${AMOUNT_MESSAGE}`;
  else if (tranches.some((t) => t.rang > 1 && t.montantUsd.trim() && !t.jalonRequis)) errors.tranches = "Indiquez le jalon requis de chaque tranche après la première.";
  return errors;
}

/** Corps de POST /dcl/projets/{id}/avis. */
export function avisBody(avis: AvisDraft, postes: PosteDraft[], tranches: TrancheDraft[]) {
  return {
    ...avis,
    montantCibleUsd: avis.montantCibleUsd || null,
    postesBudget: postes.filter((p) => p.libelle && p.montantUsd),
    tranches: tranches
      .filter((t) => t.montantUsd)
      .map((t) => ({ ...t, jalonRequis: t.rang === 1 ? null : t.jalonRequis || null })),
  };
}

export function attestationErrors(code: string, attestationGclId: string, commentaire: string): Errors {
  const errors: Errors = {};
  if (code === "M12" && !attestationGclId.trim()) errors.attestationGclId = "L'identifiant de l'Attestation GCL est obligatoire au jalon M12.";
  const problem = motifError(commentaire);
  if (problem) errors.commentaire = problem;
  return errors;
}

export function jobsErrors(periode: string, emplois: string): Errors {
  const errors: Errors = {};
  if (!periode) errors.periode = "Indiquez la date du trimestre.";
  if (!/^\d+$/.test(emplois.trim())) errors.emplois = "Indiquez un nombre entier d'emplois (0 ou plus).";
  return errors;
}

/** Conditions dont la case a changé, au format attendu par PUT /dcl/projets/{id}/maturite. */
export function changedConditions(current: { code: string; remplie: boolean }[], draft: Record<string, boolean>) {
  return current
    .filter((c) => draft[c.code] !== undefined && draft[c.code] !== c.remplie)
    .map((c) => ({ code: c.code, remplie: draft[c.code] as boolean }));
}

const inRange = (value: string, min: number, max: number) => /^\d+$/.test(value.trim()) && Number(value) >= min && Number(value) <= max;

export function planErrors(mois: string, moisCycle: string): Errors {
  const errors: Errors = {};
  if (!inRange(mois, 1, 12)) errors.mois = "Choisissez un mois.";
  if (moisCycle.trim() && !inRange(moisCycle, 1, 12)) errors.moisCycle = "Mois du cycle : de 1 à 12.";
  return errors;
}

export function cycleInvalidMonths(grid: Record<number, string>): number[] {
  return Object.entries(grid)
    .filter(([, v]) => v.trim() && !inRange(v, 1, 12))
    .map(([m]) => Number(m));
}

export function cycleEntries(grid: Record<number, string>, tradition: string, annee: number) {
  return Object.entries(grid)
    .filter(([, v]) => v.trim())
    .map(([mois, v]) => ({ tradition, annee, mois: Number(mois), moisCycle: Number(v) }));
}

export const resourceSchema = z.object({
  code: required(),
  titre: required(),
  moisCycle: z.string().refine((v) => !v.trim() || inRange(v, 1, 12), "Mois du cycle : de 1 à 12."),
});

export type ParamKind = "int" | "bool" | "text" | "choice" | "json";

export function parseParam(kind: ParamKind, raw: string): { ok: true; value: unknown } | { ok: false; error: string } {
  if (kind === "int") {
    return /^-?\d+$/.test(raw.trim()) ? { ok: true, value: Number(raw) } : { ok: false, error: "Indiquez un nombre entier." };
  }
  if (kind === "bool") return { ok: true, value: raw === "true" };
  if (kind === "json") {
    try {
      return { ok: true, value: JSON.parse(raw) as unknown };
    } catch {
      return { ok: false, error: "JSON invalide : rien n'est envoyé." };
    }
  }
  return { ok: true, value: raw };
}

export function surveyErrors(egliseId: string, echantillon: string, nonConfirmes: string): Errors {
  const errors: Errors = {};
  if (!egliseId) errors.egliseId = "Choisissez la communauté.";
  if (!/^\d+$/.test(echantillon.trim()) || Number(echantillon) < 1) errors.echantillon = "Taille de l'échantillon : un entier supérieur à zéro.";
  const unconfirmed = nonConfirmes.trim() || "0";
  if (!/^\d+$/.test(unconfirmed)) errors.nonConfirmes = "Indiquez un nombre entier.";
  else if (!errors.echantillon && Number(unconfirmed) > Number(echantillon)) errors.nonConfirmes = "Les cas non confirmés ne peuvent pas dépasser l'échantillon.";
  return errors;
}
