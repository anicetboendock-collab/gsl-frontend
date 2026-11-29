"use client";

import { useQuery } from "@tanstack/react-query";
import { ApiClientError, apiClient } from "@/lib/api-client";

/**
 * Module Sujets, Lot 2b : espace MPME et start-up (API /pme/sujets, /binomes, /sujets/{code}/suivi).
 * Types locaux au lot (les types communs du module sont dans src/lib/sujets.ts, Lot 1b).
 */

export const MPME_SUJETS_BASE = "/tableau-de-bord/pme/sujets";

export type Niveau = "LEGER" | "MOYEN" | "LOURD";
export type StatutMpme = "A_VALIDER" | "VALIDE" | "OUVERT" | "ATTRIBUE" | "NON_CONFIRME";
export type InvitationStatut = "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED";

export interface Routage {
  source: "DECLARATION" | "FICHE_ENTREPRISE" | "AUCUNE";
  domaines: string[];
  guichets: string[];
  provinces: string[];
}

export interface Piece {
  id: string;
  name: string;
}

export interface Manifestation {
  id: string;
  sujetCode: string;
  nature: "REALISATION" | "ACCUEIL";
  entrepriseNom: string;
  description: string;
  equipements: string;
  personnel: string;
  references: string;
  accordTransmission: boolean;
  statut: "ACTIVE" | "RETIREE";
  createdAt: string;
  updatedAt: string;
  pieces?: Piece[];
}

export interface ActionsMpme {
  realiser: boolean;
  accueillir: boolean;
  retirer: boolean;
  inviter: boolean;
  candidater: boolean;
  valider: boolean;
}

export interface SujetMpme {
  id: string;
  code: string;
  titre: string;
  filiere: string | null;
  filiereLabel: string | null;
  guichetCode: string;
  guichet: { id: string; code: string; name: string; isSensitive: boolean } | null;
  province: string | null;
  nature: string;
  niveau: Niveau;
  apportUsd: number;
  porteursCode: string;
  horsLigne: boolean;
  statut: string;
  statutLabel: string;
  statutMpme: StatutMpme;
  statutMpmeLabel: string;
  entrepriseAccueil: boolean;
  porteursMpme: boolean;
  entreprisesCapables: number;
  maCapacite: Manifestation | null;
  maCandidature: { id: string; status: string } | null;
  actionsMpme: ActionsMpme;
}

export interface SujetMpmeList {
  items: SujetMpme[];
  total: number;
  page: number;
  pageSize: number;
  elargi: boolean;
  routage: Routage;
}

export interface ChercheurResume {
  id: string;
  fullName: string;
  profil: string;
  niveau: string | null;
  filiere: string | null;
  domaines: string[];
  invitation?: InvitationStatut | null;
}

export interface InvitationBinome {
  id: string;
  sujet: { code: string; titre: string; niveau: Niveau; statut: string };
  entreprise: { id: string; nom: string };
  chercheur: ChercheurResume | { id: string; fullName: string };
  message: string;
  statut: InvitationStatut;
  conversationId: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export interface Cahier {
  numero: string;
  empreinte: string;
  titre: string;
  verrou: string;
  specifications: string;
  criteresTrl: string;
  nomenclatureBom: string;
  protocoleEssai: string;
  problematique: string;
  livrable: string;
  methodeTerrain: string;
  profilCandidats: string;
  porteursAdmis: string;
}

export interface SujetMpmeDetail extends SujetMpme {
  fiche: { cahier: Cahier | null; acheteurs: string; competences: string[]; recueilLibelle: string; recueilPage: number | null };
  mesInvitations: InvitationBinome[];
  messageCapacite: string;
}

export interface ProfilCapacite {
  declare: boolean;
  domaines: string[];
  guichets: string[];
  provinces: string[];
  services: string;
  equipements: string;
  effectif: number | null;
  references: string;
  updatedAt: string | null;
  routage: Routage;
  entreprise: { nom: string; secteur: string; territoire: string; rccm: string };
}

export interface CandidatureEntreprise {
  id: string;
  sujet: { code: string; titre: string };
  guichet: { code: string; name: string };
  status: string;
  submittedAt: string | null;
  decisionComment: string | null;
  entrepriseNom: string;
  rccm: string;
  siege: string;
  capitauxCongolais: boolean;
  implantationProvince: string | null;
  capaciteTechnique: string;
  programmeTravail: string;
  laboratoireEssai: string;
  jeunesChercheurs: { id: string; fullName: string }[];
  piecesReferences: Piece[];
  confidentielVisible: boolean;
  participation: {
    montant: string | null;
    nature: "NUMERAIRE" | "NATURE" | null;
    tresorerie: string | null;
    piecesTresorerie: Piece[];
    mention: string;
  } | null;
}

export interface MesSujets {
  capacites: (Manifestation & { sujetTitre: string; sujetStatut: string })[];
  candidatures: { id: string; sujetCode: string; sujetTitre: string; status: string; submittedAt: string | null }[];
  invitations: InvitationBinome[];
  donneurOrdre: { peutValider: boolean; lien: string | null };
}

export interface Referentiels {
  domaines: { value: string; label: string }[];
  guichets: { value: string; label: string; isSensitive: boolean }[];
  provinces: string[];
}

export const NIVEAU_LABELS: Record<Niveau, string> = { LEGER: "Léger", MOYEN: "Moyen", LOURD: "Lourd" };
export const INVITATION_LABELS: Record<InvitationStatut, string> = {
  PENDING: "En attente de réponse",
  ACCEPTED: "Acceptée",
  DECLINED: "Refusée",
  CANCELLED: "Annulée",
};
export const APPLICATION_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Brouillon",
  SUBMITTED: "Soumise",
  UNDER_REVIEW: "En cours d'évaluation",
  INCOMPLETE: "Incomplète",
  VALIDATED: "Retenue",
  REJECTED: "Non retenue",
};

/** Texte de doc 2 §9.5 (manifestation d'intérêt d'une MPME), sans tiret long. */
export const MESSAGE_PARTICIPATION = "Ce champ est facultatif. Il n'est pas pris en compte dans la sélection.";

export function formatUsd(value: number) {
  return `${new Intl.NumberFormat("fr-FR").format(value)} USD`;
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "";
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(new Date(value));
}

export function useSujetsMpme(params: Record<string, string>) {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "")).toString();
  return useQuery({
    queryKey: ["sujets-mpme", "liste", query],
    queryFn: async () => (await apiClient.get<SujetMpmeList>(`/pme/sujets${query ? `?${query}` : ""}`)).data!,
  });
}

export function useSujetMpme(code: string) {
  return useQuery({
    queryKey: ["sujets-mpme", "sujet", code],
    queryFn: async () => (await apiClient.get<SujetMpmeDetail>(`/pme/sujets/${encodeURIComponent(code)}`)).data!,
    enabled: !!code,
  });
}

export function useProfilCapacite() {
  return useQuery({
    queryKey: ["sujets-mpme", "profil"],
    queryFn: async () => (await apiClient.get<ProfilCapacite>("/pme/sujets/profil")).data!,
  });
}

export function useReferentiels() {
  return useQuery({
    queryKey: ["sujets", "referentiels"],
    queryFn: async () => (await apiClient.get<Referentiels>("/sujets/referentiels")).data!,
    staleTime: 60 * 60 * 1000,
  });
}

export function useChercheurs(code: string, enabled: boolean) {
  return useQuery({
    queryKey: ["sujets-mpme", "chercheurs", code],
    queryFn: async () => (await apiClient.get<ChercheurResume[]>(`/pme/sujets/${encodeURIComponent(code)}/chercheurs`)).data ?? [],
    enabled,
  });
}

export function useMaCandidature(code: string) {
  return useQuery({
    queryKey: ["sujets-mpme", "candidature", code],
    queryFn: async () => (await apiClient.get<CandidatureEntreprise | null>(`/pme/sujets/${encodeURIComponent(code)}/candidature`)).data ?? null,
    enabled: !!code,
  });
}

export function useMesSujets() {
  return useQuery({
    queryKey: ["sujets-mpme", "mes-sujets"],
    queryFn: async () => (await apiClient.get<MesSujets>("/pme/sujets/mes-sujets")).data!,
  });
}

export function useInvitationsRecues(enabled = true) {
  return useQuery({
    queryKey: ["sujets-mpme", "invitations-recues"],
    queryFn: async () => (await apiClient.get<InvitationBinome[]>("/binomes/invitations")).data ?? [],
    enabled,
    retry: false,
  });
}

/** Rubrique visible seulement si le module est ouvert (404 `SUJETS_DISABLED` sinon). */
export function useSujetsMpmeEnabled() {
  const { data } = useQuery({
    queryKey: ["sujets-mpme", "ouvert"],
    queryFn: async () => {
      try {
        await apiClient.get<ProfilCapacite>("/pme/sujets/profil");
        return true;
      } catch (e) {
        if (e instanceof ApiClientError && e.status === 404) return false;
        return true;
      }
    },
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  return data === true;
}

export async function uploadPiece(file: File): Promise<Piece> {
  const form = new FormData();
  form.append("file", file);
  form.append("confidentiality", "CONFIDENTIAL");
  const res = await apiClient.upload<{ id: string; originalName?: string }>("/documents", form);
  return { id: res.data!.id, name: res.data!.originalName ?? file.name };
}
