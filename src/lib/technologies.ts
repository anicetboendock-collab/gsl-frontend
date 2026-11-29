"use client";

/**
 * Guichet international (dossier des contenus v1.8, B3 et Partie C) : types et libelles
 * des routes `/detenteur/*`, `/technologies/*` et `/admin/technologies/*`.
 */
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

type Tone = "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted";

export const FORM_CODE = "FE-GCL-BREVET-2026";

export const TECHNOLOGY_STATUS_LABELS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: "Brouillon", tone: "muted" },
  SUBMITTED: { label: "Soumise", tone: "primary" },
  UNDER_REVIEW: { label: "En cours d'examen", tone: "warning" },
  MATCHED: { label: "Appariée", tone: "success" },
  REJECTED: { label: "Non retenue", tone: "danger" },
};

/** Les six filieres prioritaires du Guichet international (B3). */
export const SECTORS: { value: string; label: string; examples: string }[] = [
  { value: "MINES_METALLURGIE", label: "Mines et métallurgie", examples: "Réactifs de traitement, chaux, pièces d'usure, charpentes métalliques" },
  { value: "AGRO_INDUSTRIE", label: "Agro-industrie", examples: "Transformation, conservation, engrais, emballages" },
  { value: "PECHE_AQUACULTURE", label: "Pêche et aquaculture", examples: "Aliments, équipements, chaîne du froid" },
  { value: "ENERGIE_ENVIRONNEMENT", label: "Énergie et environnement", examples: "Câbles, équipements électriques, traitement de l'eau" },
  { value: "CHIMIE_PROCEDES", label: "Chimie et procédés", examples: "Gaz industriels, emballages, produits de base" },
  { value: "ELECTRONIQUE_AUTOMATISATION", label: "Électronique et automatisation", examples: "Armoires de commande, instrumentation" },
];
export const SECTOR_LABELS: Record<string, string> = Object.fromEntries(SECTORS.map((s) => [s.value, s.label]));

export const HOLDER_TYPES: { value: string; label: string }[] = [
  { value: "INDUSTRIAL_COMPANY", label: "Entreprise industrielle" },
  { value: "INVENTOR", label: "Inventeur ou titulaire de brevet" },
  { value: "FOREIGN_RESEARCH", label: "Université ou centre de recherche étranger" },
  { value: "TRANSFER_AGENCY", label: "Agence de transfert de technologie ou organisme de coopération" },
];
export const HOLDER_TYPE_LABELS: Record<string, string> = Object.fromEntries(HOLDER_TYPES.map((t) => [t.value, t.label]));

export const PATENT_STATUSES: { value: string; label: string }[] = [
  { value: "GRANTED", label: "Brevet délivré" },
  { value: "PENDING", label: "Demande de brevet déposée" },
  { value: "NONE", label: "Pas de brevet (savoir-faire, procédé)" },
];
export const PATENT_STATUS_LABELS: Record<string, string> = Object.fromEntries(PATENT_STATUSES.map((p) => [p.value, p.label]));

export const TRL_LEVELS: { value: number; label: string }[] = [
  { value: 1, label: "TRL 1 : Principes de base observés" },
  { value: 2, label: "TRL 2 : Concept technologique formulé" },
  { value: 3, label: "TRL 3 : Preuve de concept expérimentale" },
  { value: 4, label: "TRL 4 : Validation en laboratoire" },
  { value: 5, label: "TRL 5 : Validation en environnement représentatif" },
  { value: 6, label: "TRL 6 : Démonstration en environnement représentatif" },
  { value: 7, label: "TRL 7 : Démonstration en conditions réelles" },
  { value: 8, label: "TRL 8 : Système complet qualifié" },
  { value: 9, label: "TRL 9 : Exploitation industrielle éprouvée" },
];

export const DOCUMENT_KINDS: { value: string; label: string }[] = [
  { value: "PATENT", label: "Titre ou demande de brevet" },
  { value: "TECHNICAL_SHEET", label: "Fiche technique et preuves de maturité" },
  { value: "LICENCE_TERMS", label: "Conditions de licence envisagées" },
  { value: "COMPANY", label: "Documents de la société" },
  { value: "OTHER", label: "Autre pièce" },
];
export const DOCUMENT_KIND_LABELS: Record<string, string> = Object.fromEntries(DOCUMENT_KINDS.map((k) => [k.value, k.label]));

export const LICENCE_TYPES: { value: string; label: string }[] = [
  { value: "TO_DISCUSS", label: "À définir avec le Programme" },
  { value: "NON_EXCLUSIVE", label: "Licence non exclusive" },
  { value: "EXCLUSIVE", label: "Licence exclusive" },
  { value: "ASSIGNMENT", label: "Cession" },
];
export const LICENCE_TYPE_LABELS: Record<string, string> = Object.fromEntries(LICENCE_TYPES.map((l) => [l.value, l.label]));

export const REVIEW_DECISION_LABELS: Record<string, string> = {
  UNDER_REVIEW: "Mise en examen",
  CHANGES_REQUESTED: "Compléments demandés",
  REJECTED: "Non retenue",
  COMMENT: "Commentaire",
};

export interface HolderProfile {
  id: string;
  userId: string;
  organization: string;
  holderType: string | null;
  country: string | null;
  website: string | null;
  function: string | null;
  description: string | null;
  fullName: string;
  email: string;
  phone: string | null;
}

export interface NdaVersion {
  id: string;
  version: number;
  title: string;
  body: string;
  note: string | null;
  isCurrent: boolean;
  createdAt: string;
}

export interface NdaAcceptance {
  id: string;
  ndaVersionId: string;
  version: number;
  signatureName: string;
  organization: string | null;
  acceptedAt: string;
}

export interface NdaStatus {
  current: NdaVersion;
  accepted: boolean;
  acceptance: NdaAcceptance | null;
  history: NdaAcceptance[];
}

export interface MatchedProblem {
  id: string;
  title: string;
  isAnonymous: boolean;
  company: { name: string };
  status: string;
  guichet: { id: string; name: string; code: string; slug: string };
  description: string;
  challenge: string;
  location: string | null;
  deadline: string | null;
}

export interface TechnologyMatch {
  id: string;
  rationale: string;
  createdAt: string;
  problem: MatchedProblem;
}

export interface MatchReport {
  summary: string | null;
  publishedAt: string | null;
  matches: TechnologyMatch[];
}

export interface LicenceProposal {
  id: string;
  licenceType: string;
  territory: string;
  duration: string;
  upfrontFee: string;
  royalties: string;
  technicalAssistance: string;
  training: string;
  otherConditions: string;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TechnologyDocument {
  id: string;
  kind: string;
  document: { id: string; originalName: string; mimeType: string; sizeBytes: number; scanStatus: string; createdAt: string };
}

export interface TechnologyReview {
  id: string;
  decision: string;
  comment: string;
  createdAt: string;
  reviewerName?: string | null;
}

export interface Technology {
  id: string;
  ownerId: string;
  reference: string | null;
  title: string;
  description: string;
  trl: number | null;
  maturityEvidence: string;
  applications: string;
  sectors: string[];
  industrialReferences: string;
  patentStatus: string | null;
  patentTitle: string | null;
  patentNumber: string | null;
  patentCountries: string[];
  licenceConditions: string;
  transferSupport: string;
  status: string;
  submittedAt: string | null;
  reviewComment: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  formCode: string;
  documents: TechnologyDocument[];
  reviews: TechnologyReview[];
  matchReport: MatchReport | null;
  licenceProposal: LicenceProposal | null;
  missingForSubmission: string[];
}

export interface TechnologyListItem {
  id: string;
  reference: string | null;
  title: string;
  trl: number | null;
  sectors: string[];
  status: string;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
  matchedProblems: number;
}

export interface CompatibleProblem extends TechnologyMatch {
  technology: { id: string; title: string };
}

export interface HolderOverviewData {
  ndaAccepted: boolean;
  profileComplete: boolean;
  technologies: number;
  submitted: number;
  matchedProblems: number;
  latest: TechnologyListItem[];
}

export interface HolderSummary {
  id: string;
  fullName: string;
  email: string;
  organization: string | null;
  holderType: string | null;
  country: string | null;
}

export interface AdminTechnologyItem extends Omit<TechnologyListItem, "matchedProblems" | "createdAt"> {
  holder: HolderSummary;
  matchesCount: number;
  matchPublishedAt: string | null;
}

export interface AdminTechnology extends Technology {
  holder: HolderSummary;
  ndaAcceptance: NdaAcceptance | null;
}

export interface CandidateProblem {
  id: string;
  title: string;
  isAnonymous: boolean;
  company: { name: string };
  guichet: { id: string; name: string; code: string; slug: string };
  description: string;
  alreadyMatched: boolean;
}

export function useNdaStatus() {
  return useQuery({
    queryKey: ["detenteur", "nda"],
    queryFn: async () => (await apiClient.get<NdaStatus>("/detenteur/accord-confidentialite")).data ?? null,
  });
}

export function useHolderProfile() {
  return useQuery({
    queryKey: ["detenteur", "profil"],
    queryFn: async () => (await apiClient.get<HolderProfile>("/detenteur/profil")).data ?? null,
  });
}

export function useMyTechnologies() {
  return useQuery({
    queryKey: ["technologies"],
    queryFn: async () => (await apiClient.get<TechnologyListItem[]>("/technologies")).data ?? [],
  });
}

export function useTechnology(id: string | undefined) {
  return useQuery({
    queryKey: ["technologie", id],
    queryFn: async () => (await apiClient.get<Technology>(`/technologies/${id}`)).data ?? null,
    enabled: !!id,
  });
}

export function formatDate(value: string | null | undefined): string | null {
  return value ? new Date(value).toLocaleDateString("fr-FR") : null;
}

export function formatDateTime(value: string | null | undefined): string | null {
  return value
    ? new Date(value).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : null;
}
