import type { RegisterInput } from "@/modules/auth/schemas";
import { normalizePhone } from "@/lib/kyu/validation";
import { ApiClientError } from "@/lib/api-client";

/** Logique pure de l'inscription (profil, retour demande, etapes, corps des requetes). */

export type RegisterRole = RegisterInput["role"];

/** `?profil=` : les pages publiques renvoient vers l'inscription avec le profil preselectionne. */
const PROFILE_PARAM: Record<string, RegisterRole> = {
  etudiant: "STUDENT",
  chercheur: "RESEARCHER",
  // Note NS-GCL-PORTAIL-ACCUEIL-2026 : « Chercheurs indépendants », « Encadreurs scientifiques »,
  // « Entreprises & Donneurs d'Ordres » (fiches FE-GCL-ETUDIANT/ENCADREUR/DONNEUR-ORDRES-2026).
  "chercheur-independant": "RESEARCHER",
  encadreur: "PROFESSOR",
  "donneur-ordres": "PRINCIPAL",
  professeur: "PROFESSOR",
  expert: "EXPERT",
  entreprise: "COMPANY",
  investisseur: "INVESTOR",
  partenaire: "PARTNER",
  pme: "SME",
  "donneur-ordre": "PRINCIPAL",
  particulier: "PARTICULIER",
  detenteur: "TECH_HOLDER",
  laboratoire: "RESEARCH_CENTER",
  ingenieur: "RESERVE_ENGINEER",
  "reserve-ingenieurs": "RESERVE_ENGINEER",
};

export function roleFromProfileParam(value: string | null | undefined): RegisterRole {
  return (value && PROFILE_PARAM[value.trim().toLowerCase()]) || "STUDENT";
}

/** Chemin `path`, complete de `?next=` seulement si le retour demande est une adresse interne. */
export function withNext(path: "/connexion" | "/inscription", next: string | null | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? `${path}?next=${encodeURIComponent(next)}` : path;
}

/** Champs controles avant de quitter chaque etape de l'inscription (hors profil etudiant). */
export const STANDARD_STEP_FIELDS = {
  identite: ["fullName", "email", "phone", "organization", "organizationAcronym", "holderType", "country"],
  securite: ["password", "acceptTerms", "acceptPolicies"],
} as const;

/** Champs controles avant de quitter chaque etape de l'inscription etudiante (KYU, etape 1). */
export const KYU_STEP_FIELDS = {
  coordonnees: ["email", "phone"],
  securite: ["password", "acceptDataPolicy", "acceptTerms", "acceptPolicies"],
} as const;

export const LAB_NAME_REQUIRED = "Indiquez le nom du laboratoire ou du centre.";

/** Laboratoire ou centre : nom obligatoire (verifie au formulaire, le schema le laisse facultatif). */
export function isLabNameMissing(role: RegisterRole, organization: string | null | undefined): boolean {
  return role === "RESEARCH_CENTER" && (organization?.trim() ?? "").length < 2;
}

/** Corps de `POST /auth/register` (hors preuve ALTCHA). */
export function registerBody(values: RegisterInput) {
  const isHolder = values.role === "TECH_HOLDER";
  const isLab = values.role === "RESEARCH_CENTER";
  const organization = values.organization?.trim() ?? "";
  // Champs d'organisation : uniquement pour les profils concernes, jamais vides (l'API refuse une chaine vide).
  const extra: Record<string, string> = {};
  if ((isHolder || isLab) && organization) extra.organization = organization;
  if (isLab && values.organizationAcronym?.trim()) extra.organizationAcronym = values.organizationAcronym.trim();
  if (isHolder && values.holderType) extra.holderType = values.holderType;
  if (isHolder && values.country?.trim()) extra.country = values.country.trim();
  return {
    email: values.email,
    password: values.password,
    fullName: values.fullName,
    ...(values.phone ? { phone: values.phone } : {}),
    role: values.role,
    acceptTerms: true,
    acceptPolicies: true,
    ...extra,
  };
}

export interface InvitationValues {
  fullName: string;
  organization: string;
  email: string;
  phone: string;
  password: string;
  acceptTerms: boolean;
  acceptPolicies: boolean;
}

export type InvitationStep = "identite" | "securite";
export type InvitationErrors = Partial<Record<keyof InvitationValues, string>>;

/** Conditions minimales d'une inscription sur invitation, etape par etape (le serveur reste juge). */
export function invitationErrors(step: InvitationStep, values: InvitationValues, isInstitution: boolean): InvitationErrors {
  const errors: InvitationErrors = {};
  if (step === "identite") {
    if (isInstitution && values.organization.trim().length < 2) errors.organization = "Indiquez le nom de l'institution.";
    if (values.fullName.trim().length < 2) errors.fullName = "Saisissez votre nom complet (2 caractères au moins).";
    if (!values.email.trim()) errors.email = "Saisissez votre adresse e-mail.";
    return errors;
  }
  if (values.password.length < 12) errors.password = "Le mot de passe doit contenir au moins 12 caractères.";
  if (!values.acceptTerms) errors.acceptTerms = "Vous devez accepter les Conditions d'utilisation et la Politique de confidentialité.";
  if (!values.acceptPolicies) errors.acceptPolicies = "Vous devez accepter la Politique anticorruption et la Politique de tolérance zéro.";
  return errors;
}

/**
 * Lecture d'une invitation en échec : refus de l'API (lien inconnu, utilisé ou expiré) ou simple panne ? Réseau coupé,
 * erreur serveur, délai dépassé ou limite de débit ne disent rien du lien.
 */
export function isInvitationRefused(error: unknown): boolean {
  return error instanceof ApiClientError && error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429;
}

/** Corps de `POST /auth/register` par lien d'invitation (hors preuve ALTCHA). */
export function invitationBody(values: InvitationValues, token: string, isInstitution: boolean) {
  return {
    email: values.email.trim().toLowerCase(),
    password: values.password,
    fullName: values.fullName.trim(),
    ...(values.phone.trim() ? { phone: values.phone.trim() } : {}),
    ...(isInstitution && values.organization.trim() ? { organization: values.organization.trim() } : {}),
    invitationToken: token,
    acceptTerms: true,
    acceptPolicies: true,
  };
}

/** Corps de `POST /kyu/inscription` (hors preuve ALTCHA). */
export function kyuRegisterBody(values: { email: string; phone: string; password: string }) {
  return {
    email: values.email,
    phone: normalizePhone(values.phone),
    password: values.password,
    acceptDataPolicy: true,
    acceptTerms: true,
    acceptPolicies: true,
  };
}
