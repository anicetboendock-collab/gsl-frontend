/**
 * Logique pure des pages « gestion du programme » de l'administration (guichets, institutions, parrains, équipe,
 * événements, actualités, bibliothèque, centres, partenaires, particuliers, appels d'offres) : validation des
 * formulaires en modale et libellés des statuts. Aucun appel d'API ici : les requêtes et leurs formats ne changent pas.
 */

export type FieldErrors = Record<string, string>;

export const MIN_REASON_LENGTH = 10;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** Motif d'une décision de revue : obligatoire, au moins 10 caractères utiles. */
export function validateReason(text: string, min = MIN_REASON_LENGTH): string | undefined {
  const length = text.trim().length;
  if (length === 0) return "Indiquez le motif de votre décision.";
  if (length < min) return `Le motif doit comporter au moins ${min} caractères (${length} saisi${length > 1 ? "s" : ""}).`;
  return undefined;
}

function required(errors: FieldErrors, key: string, value: string, min: number, label: string) {
  const length = value.trim().length;
  if (length === 0) errors[key] = `${label} : champ obligatoire.`;
  else if (length < min) errors[key] = `${label} : ${min} caractères minimum.`;
}

export function validateInstitutionInvite(form: { organizationName: string; contactName: string; email: string }): FieldErrors {
  const errors: FieldErrors = {};
  required(errors, "organizationName", form.organizationName, 2, "Nom de l'institution");
  required(errors, "contactName", form.contactName, 2, "Nom du contact");
  if (!form.email.trim()) errors.email = "Adresse e-mail : champ obligatoire.";
  else if (!isEmail(form.email)) errors.email = "Adresse e-mail invalide.";
  return errors;
}

export interface ParrainInviteForm {
  title: string;
  fullName: string;
  email: string;
  designationDate: string;
  startDate: string;
  endDate: string;
  fronts: string;
}

export function validateParrainIdentity(form: ParrainInviteForm): FieldErrors {
  const errors: FieldErrors = {};
  required(errors, "title", form.title, 2, "Titre");
  required(errors, "fullName", form.fullName, 2, "Nom");
  if (!form.email.trim()) errors.email = "Adresse e-mail : champ obligatoire.";
  else if (!isEmail(form.email)) errors.email = "Adresse e-mail invalide.";
  return errors;
}

export function validateParrainMandate(form: ParrainInviteForm): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.designationDate) errors.designationDate = "Date de désignation : champ obligatoire.";
  if (!form.startDate) errors.startDate = "Début du mandat : champ obligatoire.";
  if (!form.endDate) errors.endDate = "Fin du mandat : champ obligatoire.";
  if (form.startDate && form.endDate && form.endDate < form.startDate) errors.endDate = "La fin du mandat précède son début.";
  return errors;
}

export function validateMeeting(form: { title: string; startsAt: string; location: string }): FieldErrors {
  const errors: FieldErrors = {};
  required(errors, "title", form.title, 2, "Titre");
  if (!form.startsAt) errors.startsAt = "Date et heure : champ obligatoire.";
  required(errors, "location", form.location, 2, "Lieu");
  return errors;
}

export function validateCollegeDocument(form: { title: string }, file: File | null): FieldErrors {
  const errors: FieldErrors = {};
  required(errors, "title", form.title, 2, "Titre");
  if (!file) errors.file = "Choisissez le fichier à publier (PDF).";
  return errors;
}

export function validateCenter(form: { name: string; responsibleName: string; responsibleEmail: string }): FieldErrors {
  const errors: FieldErrors = {};
  required(errors, "name", form.name, 2, "Nom du centre");
  const hasName = form.responsibleName.trim().length > 0;
  const hasEmail = form.responsibleEmail.trim().length > 0;
  if (hasEmail && !isEmail(form.responsibleEmail)) errors.responsibleEmail = "Adresse e-mail invalide.";
  // Le responsable n'est transmis que si le nom ET l'adresse sont renseignés : on évite une saisie silencieusement ignorée.
  if (hasName && !hasEmail) errors.responsibleEmail = "Indiquez aussi l'adresse e-mail du responsable, ou videz son nom.";
  if (hasEmail && !hasName) errors.responsibleName = "Indiquez aussi le nom du responsable, ou videz son adresse.";
  return errors;
}

export function validateTeamFiche(form: { fonction: string; accordEcritRecu: boolean; accordEcritDate: string }): FieldErrors {
  const errors: FieldErrors = {};
  required(errors, "fonction", form.fonction, 2, "Fonction");
  if (form.accordEcritRecu && !form.accordEcritDate) errors.accordEcritDate = "Indiquez la date de l'accord écrit.";
  return errors;
}

export function validateLibraryDocument(form: { title: string }, file: File | null): FieldErrors {
  const errors: FieldErrors = {};
  required(errors, "title", form.title, 2, "Intitulé");
  if (!file) errors.file = "Choisissez le fichier (PDF ou Word).";
  return errors;
}

export function validateGuichetResource(title: string, file: File | null): FieldErrors {
  const errors: FieldErrors = {};
  required(errors, "title", title, 3, "Titre affiché");
  if (!file) errors.file = "Choisissez le fichier à ajouter.";
  return errors;
}

export function validateEventStep(
  step: "general" | "publics" | "publication",
  form: { name: string; start: string; end: string; isPublished: boolean },
): FieldErrors {
  const errors: FieldErrors = {};
  if (step === "general") {
    required(errors, "name", form.name, 3, "Intitulé");
    if (form.start && form.end && form.end < form.start) errors.end = "La fin précède le début.";
  }
  if (step === "publication" && form.isPublished && !form.start) {
    errors.isPublished = "Un événement ne peut être publié sans date de début confirmée.";
  }
  return errors;
}

export function validateAppelStep(
  step: "publication" | "calendrier",
  form: { reference: string; objet: string; dateLimiteQuestions: string; dateLimiteDepot: string; rubrique: string },
): FieldErrors {
  const errors: FieldErrors = {};
  if (step === "publication") {
    required(errors, "reference", form.reference, 3, "Référence");
    required(errors, "objet", form.objet, 5, "Objet");
  } else if (form.rubrique === "ACHATS" && form.dateLimiteQuestions && form.dateLimiteDepot && form.dateLimiteDepot < form.dateLimiteQuestions) {
    errors.dateLimiteDepot = "Le dépôt doit être postérieur à la date limite des questions.";
  }
  return errors;
}

export function validateQuestionAnswer(question: string, reponse: string): FieldErrors {
  const errors: FieldErrors = {};
  required(errors, "question", question, 5, "Question");
  required(errors, "reponse", reponse, 2, "Réponse");
  return errors;
}

/**
 * Décision sur une fiche partenaire : la recevabilité est obligatoire, et la « Suite donnée » (champ existant du
 * cadre réservé, déjà transmis à l'API) sert de motif : il faut l'expliquer.
 */
export function validatePartnerDecision(form: { admissibility: string; followUp: string; reputationCheck: string; reputationReserves: string }): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.admissibility) errors.admissibility = "Choisissez la recevabilité.";
  const reason = validateReason(form.followUp);
  if (reason) errors.followUp = reason;
  if (form.reputationCheck === "RESERVES" && form.reputationReserves.trim().length < 3) errors.reputationReserves = "Précisez les réserves.";
  return errors;
}

// --- Libellés de statut en clair ------------------------------------------------------------------------------------

type Tone = "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted";
export type StatusInfo = { label: string; tone: Tone };

const UNKNOWN: StatusInfo = { label: "Statut non reconnu", tone: "muted" };

export function statusInfo(map: Record<string, StatusInfo>, value: string | null | undefined): StatusInfo {
  if (!value) return { label: "Non précisé", tone: "muted" };
  return map[value] ?? UNKNOWN;
}

export const GUICHET_STATUS_LABELS: Record<string, StatusInfo> = {
  DRAFT: { label: "Brouillon", tone: "muted" },
  ACTIVE: { label: "Actif", tone: "success" },
  INACTIVE: { label: "Inactif", tone: "warning" },
  ARCHIVED: { label: "Archivé", tone: "muted" },
};

export const ARTICLE_STATUS_LABELS: Record<string, StatusInfo> = {
  DRAFT: { label: "Brouillon", tone: "muted" },
  SUBMITTED: { label: "Soumis", tone: "primary" },
  MODERATION: { label: "En modération", tone: "accent" },
  PUBLISHED: { label: "Publié", tone: "success" },
  ARCHIVED: { label: "Archivé", tone: "muted" },
};

export const PARRAIN_INVITATION_LABELS: Record<string, StatusInfo> = {
  PENDING: { label: "En attente", tone: "warning" },
  ACCEPTED: { label: "Acceptée", tone: "success" },
  EXPIRED: { label: "Expirée", tone: "muted" },
  REVOKED: { label: "Révoquée", tone: "danger" },
};

export const MENTOR_OFFER_STATUS_LABELS: Record<string, StatusInfo> = {
  PENDING: { label: "En examen", tone: "warning" },
  SUBMITTED: { label: "En examen", tone: "warning" },
  ACCEPTED: { label: "Retenue", tone: "success" },
  DECLINED: { label: "Non retenue", tone: "muted" },
};

export const PARENTAL_AUTH_STATUS_LABELS: Record<string, StatusInfo> = {
  PENDING: { label: "À vérifier", tone: "warning" },
  SUBMITTED: { label: "À vérifier", tone: "warning" },
  VALIDATED: { label: "Validée", tone: "success" },
  CORRECTION: { label: "À corriger", tone: "accent" },
};

/** Confidentialité d'un document téléversé par l'administration, en clair (jamais « INTERNAL » brut). */
export const DOCUMENT_CONFIDENTIALITY_LABELS: Record<string, string> = {
  PUBLIC: "Public",
  INTERNAL: "Interne au Programme",
  RESTRICTED: "Restreint",
  CONFIDENTIAL: "Confidentiel",
};

export function documentConfidentialityLabel(value: string | null | undefined): string {
  if (!value) return "Non précisée";
  return DOCUMENT_CONFIDENTIALITY_LABELS[value] ?? "Non précisée";
}

export function parseFronts(value: string): string[] {
  return value
    .split(",")
    .map((f) => f.trim())
    .filter(Boolean);
}
