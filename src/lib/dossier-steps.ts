/**
 * Contrôles de format par étape des dossiers longs (Elle Fournit 2027, Réserve des ingénieurs) avant « Suivant ».
 * Un brouillon peut rester incomplet : seules les valeurs saisies et manifestement fausses bloquent. La complétude
 * reste jugée par le serveur (liste « À compléter »). Logique pure, couverte par `dossier-steps.test.ts`.
 */
export type DossierAnswers = Record<string, unknown>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const text = (value: unknown) => (value === undefined || value === null ? "" : String(value).trim());

function emailError(answers: DossierAnswers, key: string, label: string): string[] {
  const value = text(answers[key]);
  return value && !EMAIL.test(value) ? [`${label} : adresse électronique invalide.`] : [];
}

function birthDateError(answers: DossierAnswers, today: string): string[] {
  const value = text(answers.date_naissance);
  return value && value > today ? ["Date de naissance : elle ne peut pas être dans le futur."] : [];
}

function rangeError(answers: DossierAnswers, key: string, label: string, min: number, max: number): string[] {
  const value = text(answers[key]);
  if (!value) return [];
  const n = Number(value);
  if (Number.isInteger(n) && n >= min && n <= max) return [];
  return [`${label} : nombre entier de ${min} à ${max}.`];
}

function percentError(answers: DossierAnswers, key: string, label: string): string[] {
  const value = text(answers[key]);
  if (!value) return [];
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? [] : [`${label} : pourcentage de 0 à 100.`];
}

export function elleFournitStepErrors(step: number, answers: DossierAnswers, today = new Date().toISOString().slice(0, 10)): string[] {
  if (step === 2) return [...birthDateError(answers, today), ...emailError(answers, "email", "Adresse électronique")];
  if (step === 3) {
    const errors = [
      ...rangeError(answers, "employes_total", "Effectif", 0, 1_000_000),
      ...rangeError(answers, "employes_femmes", "Dont femmes", 0, 1_000_000),
    ];
    const total = text(answers.employes_total);
    if (!errors.length && total && Number(text(answers.employes_femmes)) > Number(total)) {
      errors.push("Dont femmes : ce nombre dépasse l'effectif.");
    }
    return errors;
  }
  if (step === 4) {
    return [
      ...percentError(answers, "part_capital_femmes", "Part du capital détenue par des femmes"),
      ...percentError(answers, "part_votes_femmes", "Part des droits de vote détenue par des femmes"),
    ];
  }
  return [];
}

export function engineerStepErrors(step: number, answers: DossierAnswers, today = new Date().toISOString().slice(0, 10)): string[] {
  if (step === 1) return [...birthDateError(answers, today), ...emailError(answers, "email", "Courriel")];
  if (step === 2) return rangeError(answers, "diplome_annee", "Année d'obtention", 1950, 2100);
  if (step === 6) return emailError(answers, "pme_email", "Courriel de la PME");
  return [];
}

/** Formulaire « partenaire / acheteur » Elle Fournit : champs de chacune des trois étapes de la modale. */
const PARTNER_STEPS = [
  ["organization", "sector", "organizationType"],
  ["contactName", "contactFunction", "phone", "whatsapp", "email"],
  ["formula", "activity", "message", "consent"],
];

export const PARTNER_STEP_COUNT = PARTNER_STEPS.length;

/** Erreurs (clés « ef-<champ> ») appartenant à une étape. */
export function partnerStepErrors(step: number, errors: Record<string, string>): Record<string, string> {
  const fields = new Set((PARTNER_STEPS[step] ?? []).map((f) => `ef-${f}`));
  return Object.fromEntries(Object.entries(errors).filter(([key]) => fields.has(key)));
}

/** Première étape contenant une erreur (0 si aucune). */
export function firstPartnerErrorStep(errors: Record<string, string>): number {
  const found = PARTNER_STEPS.findIndex((_, i) => Object.keys(partnerStepErrors(i, errors)).length > 0);
  return Math.max(0, found);
}
