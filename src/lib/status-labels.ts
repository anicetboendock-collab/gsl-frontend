/**
 * Libelles et couleurs d'affichage pour les enums de statut Prisma
 * (ApplicationStatus, ProjectStatus, ProblemStatus, UserStatus definis dans
 * prisma/schema.prisma). Purement presentation : ces tables doivent rester
 * synchronisees manuellement avec les enums Prisma correspondants (aucun lien
 * de type statique entre les deux car les cles sont ici des `string`
 * generiques pour rester utilisables cote client sans importer le client
 * Prisma complet).
 */
type Tone = "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted";

export const APPLICATION_STATUS_LABELS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: "Brouillon", tone: "muted" },
  SUBMITTED: { label: "Soumise", tone: "primary" },
  UNDER_REVIEW: { label: "En revue", tone: "accent" },
  INCOMPLETE: { label: "Incomplète", tone: "warning" },
  VALIDATED: { label: "Validée", tone: "success" },
  REJECTED: { label: "Rejetée", tone: "danger" },
};

export const PROJECT_STATUS_LABELS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: "Brouillon", tone: "muted" },
  SUBMITTED: { label: "Soumis", tone: "primary" },
  UNDER_REVIEW: { label: "En revue", tone: "accent" },
  SHORTLISTED: { label: "Présélectionné", tone: "accent" },
  IN_MENTORSHIP: { label: "En accompagnement", tone: "primary" },
  PROTOTYPE_IN_PROGRESS: { label: "Prototype en développement", tone: "primary" },
  PROTOTYPE_SUBMITTED: { label: "Prototype soumis", tone: "accent" },
  VALIDATED: { label: "Validé", tone: "success" },
  IN_INCUBATION: { label: "En incubation", tone: "success" },
  SME_FORMALIZING: { label: "MPME en formalisation", tone: "success" },
  SME_CREATED: { label: "MPME créée", tone: "success" },
  SEEKING_FUNDING: { label: "En recherche de financement", tone: "warning" },
  FUNDED: { label: "Financé", tone: "success" },
  IN_OPERATION: { label: "En exploitation", tone: "success" },
  ARCHIVED: { label: "Archivé", tone: "muted" },
  REJECTED: { label: "Rejeté", tone: "danger" },
};

export const PROBLEM_STATUS_LABELS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: "Brouillon", tone: "muted" },
  SUBMITTED: { label: "Soumise", tone: "primary" },
  UNDER_REVIEW: { label: "En revue", tone: "accent" },
  PUBLISHED: { label: "Publiée", tone: "success" },
  CLOSED: { label: "Clôturée", tone: "muted" },
  REJECTED: { label: "Rejetée", tone: "danger" },
};

export const USER_STATUS_LABELS: Record<string, { label: string; tone: Tone }> = {
  PENDING_VERIFICATION: { label: "En attente de vérification", tone: "warning" },
  ACTIVE: { label: "Actif", tone: "success" },
  LOCKED: { label: "Verrouillé", tone: "danger" },
  DISABLED: { label: "Désactivé", tone: "muted" },
};

/** Demandes d'encadrement (ApplicationEndorsement.status) : accord de l'encadreur ou du centre de recherche. */
export const ENDORSEMENT_STATUS_LABELS: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: "En attente", tone: "warning" },
  ACCEPTED: { label: "Accepté", tone: "success" },
  DECLINED: { label: "Refusé", tone: "danger" },
  CANCELLED: { label: "Annulé", tone: "muted" },
};

export const RESEARCH_CENTER_STATUS_LABELS: Record<string, { label: string; tone: Tone }> = {
  ACTIVE: { label: "Vérifié", tone: "success" },
  PENDING: { label: "À vérifier", tone: "warning" },
};

/**
 * Libelles francais des roles (core/enums.py RoleName), dans l'ordre d'affichage des listes :
 * administration des utilisateurs, badges de role. A tenir synchronise avec `SessionRole`.
 */
export const ROLE_OPTIONS = [
  { value: "STUDENT", label: "Étudiant" },
  { value: "RESEARCHER", label: "Chercheur" },
  { value: "PROFESSOR", label: "Professeur (encadreur)" },
  { value: "EXPERT", label: "Expert" },
  { value: "RESEARCH_CENTER", label: "Laboratoire ou centre de recherche" },
  { value: "JURY", label: "Membre du Jury Spécial" },
  { value: "TECH_HOLDER", label: "Détenteur de technologie" },
  { value: "INSTITUTION", label: "Institution publique" },
  { value: "FOLLOWUP_OFFICER", label: "Responsable du suivi du Mémoire-projet" },
  { value: "PME_OFFICER", label: "Responsable du suivi-évaluation du Parcours MPME" },
  { value: "JURY_OFFICER", label: "Responsable du suivi-évaluation et des jurys" },
  { value: "FINANCE_MANAGER", label: "Gestionnaire financier de l'Incubateur" },
  { value: "PROJECT_MANAGER", label: "Chef de projet" },
  { value: "FINANCE_VALIDATOR", label: "Validateur des dépenses" },
  { value: "COORDINATOR", label: "Coordination Générale" },
  { value: "FINANCE_AUDITOR", label: "Auditeur financier" },
  // Registre GCL de la propriete reelle (Partie F) : comptes internes, double authentification obligatoire.
  { value: "REGISTRY_AGENT", label: "Agent de la Cellule de vérification (Registre de la propriété réelle)" },
  { value: "REGISTRY_MANAGER", label: "Responsable du Registre de la propriété réelle" },
  { value: "APPEALS_COMMITTEE", label: "Membre du Comité de recours (Registre de la propriété réelle)" },
  // Modele economique interne : compte interne, double authentification obligatoire.
  { value: "CHIEF_ECONOMIST", label: "Économiste en chef du projet" },
  // Module Sujets : compte interne, double authentification obligatoire.
  { value: "TECH_COMMITTEE", label: "Membre du comité technique (sujets)" },
  // Index public LSO : compte interne, double authentification obligatoire.
  { value: "LSO_COMMITTEE", label: "Membre du Comité d'évaluation LSO" },
  // Dossier v7.5 : comptes nominatifs cloisonnes (incompatibles avec tout autre role, refus 409).
  { value: "LISTENING_TEAM", label: "Équipe d'écoute et de soutien" },
  { value: "ETHICS_CELL", label: "Cellule Éthique et Équité" },
  { value: "ANTICORRUPTION_CELL", label: "Cellule anticorruption" },
  { value: "PARTICULIER", label: "Particulier" },
  // Reserve des ingenieurs du transfert technologique (note GCL-SITE-2026-11-RIT), inscription libre.
  { value: "RESERVE_ENGINEER", label: "Ingénieur (Réserve du transfert)" },
  // Module Documents : comptes internes créés par l'administration, double authentification obligatoire.
  { value: "SECRETARIAT_GENERAL", label: "Secrétariat Général (gestion documentaire)" },
  { value: "BOARD_MEMBER", label: "Administrateur (Conseil d'Administration)" },
  { value: "IT_ADMIN", label: "F4, administrateur technique" },
  { value: "DATA_PROTECTION_OFFICER", label: "Référent protection des données" },
  { value: "INTERNAL_AUDITOR", label: "Audit interne" },
  { value: "PARRAIN", label: "Parrain (Collège des Parrains institutionnels)" },
  { value: "PUBLIC_BUYER", label: "Institution : acheteur public" },
  { value: "COMPANY", label: "Entreprise" },
  { value: "INVESTOR", label: "Investisseur" },
  { value: "PARTNER", label: "Partenaire" },
  { value: "ADMIN", label: "Administrateur GCL" },
  { value: "SME", label: "MPME (arbitrage)" },
  { value: "PRINCIPAL", label: "Donneur d'ordre" },
  { value: "REGULATOR", label: "Régulateur (ARSP / Mines)" },
  { value: "AUDITOR", label: "Auditeur" },
  { value: "FIELD_SURVEYOR", label: "Enquêteur de brigade" },
  // Inactifs jusqu'a l'approbation d'un superviseur KYU ; incompatibles avec ADMIN (refus 409).
  { value: "KYU_VERIFIER", label: "Vérificateur KYU" },
  { value: "KYU_SUPERVISOR", label: "Superviseur KYU" },
  { value: "ELLE_FOURNIT", label: "Candidate / Participante Elle Fournit" },
] as const;

export const ROLE_LABELS: Record<string, string> = Object.fromEntries(ROLE_OPTIONS.map((r) => [r.value, r.label]));
