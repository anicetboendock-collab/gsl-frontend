/**
 * Lot 3a (module Sujets) : comité technique et engagement de l'apport.
 * Routes : `/comite-technique/*` et `/admin/sujets-apport*` (voir backend/sujets/api_comite.py).
 */
"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

export const MENTION_LIMITE = "dans la limite des ressources de l'exercice";

export interface Plafond {
  sujetsFinances: number;
  programmeFinances: number;
  programmeEnAttente: number;
  part: number;
  partProjetee: number;
  plafond: number;
  alerte: number;
  marge: number;
  peutValider: boolean;
}

export interface Consultation {
  premiereInvitationLe: string | null;
  source: "CAMPAGNE" | "RELANCE" | "PUBLICATION" | null;
  echeanceLe: string | null;
  echu: boolean;
  joursRestants: number | null;
}

export interface SujetFile {
  code: string;
  titre: string;
  guichetCode: string;
  niveau: string;
  apportUsd: number;
  province: string | null;
  statut: string;
  statutLabel: string;
  consultation: Consultation;
  reponses: number;
  reponsesNegatives: number;
  preuves: number;
  ajourne: boolean;
}

export interface FileComite {
  items: SujetFile[];
  total: number;
  delaiJours: number;
  plafond: Plafond;
  peutDecider: boolean;
}

export interface Preuve {
  id: string;
  type: string;
  typeLabel: string;
  description: string;
  nom: string;
  taille: number;
  empreinte: string;
  utilisable: boolean;
  deposePar: string;
  creeLe: string;
}

export interface Decision {
  id: string;
  numero: string;
  sujet: string;
  titre: string;
  decision: "VALIDE_PROGRAMME" | "NON_CONFIRME" | "AJOURNE";
  decisionLabel: string;
  motif: string;
  statutAvant: string;
  statutApres: string;
  version: string | null;
  membres: { id: string; nom: string }[];
  empreinte: string;
  decidePar: string;
  creeLe: string;
}

export interface ValidationComite {
  id: string;
  numero: string;
  type: string;
  avis: string;
  avisLabel: string;
  version: string;
  statutVerification: string;
  creeLe: string;
  reponses: Record<string, unknown>;
  confidentiel: Record<string, unknown> | null;
  confidentielMasque: boolean;
  valideur: { fullName: string; organisation: string } | null;
}

export interface Engagement {
  id: string;
  sujet: { code: string; titre: string; statut: string; statutLabel: string; niveau: string; guichetCode: string };
  statut: "PROPOSE" | "EN_FILE" | "CONFIRME" | "ANNULE";
  statutLabel: string;
  exercice: number | null;
  apportUsd: string;
  cofinancementUsd: string;
  cofinancementSource: string;
  montantUsd: string;
  payeUsd: string;
  resteReserveUsd: string;
  valideLe: string;
  dateLimiteCandidature: string | null;
}

export interface DossierSujet {
  code: string;
  titre: string;
  statut: string;
  statutLabel: string;
  guichetCode: string;
  niveau: string;
  apportUsd: number;
  province: string | null;
  cahier: Record<string, string> | null;
  versions: { numero: string; empreinte: string; creeLe: string }[];
  validations: ValidationComite[];
  preuves: Preuve[];
  decisions: Decision[];
  historique: { id: string; evenement: string; deStatut: string | null; versStatut: string; acteur: string | null; motif: string; creeLe: string }[];
  consultation: Consultation;
  engagement: Engagement | null;
  plafond: Plafond;
  peutDecider: boolean;
  peutDeposer: boolean;
}

export interface Situation {
  annee: number;
  enveloppeUsd: string;
  engageUsd: string;
  engagementsConfirmes: number;
  consommeUsd: string;
  reserveNonConsommeeUsd: string;
  depassementsUsd: string;
  depensesHorsSujetsUsd: string;
  disponibleUsd: string;
  fileAttente: number;
  fileAttenteUsd: string;
  proposes: number;
  proposesUsd: string;
  mention: string;
}

export interface Exercice {
  id: string;
  annee: number;
  enveloppeUsd: string;
  ouvert: boolean;
  notes: string;
  budgetLine: { id: string; code: string; label: string } | null;
  situation: Situation;
}

export interface TableauApport {
  exercice: Exercice | null;
  enveloppeSaisie: boolean;
  mention: string;
  peutSaisirEnveloppe: boolean;
  peutEngager: boolean;
  fileAttente: Engagement[];
  proposes: Engagement[];
}

/** Libellés des pièces (doc 2 §7.4). */
export const TYPES_PREUVE: { value: string; label: string }[] = [
  { value: "DONNEES_IMPORTATION", label: "Données d'importation" },
  { value: "AVIS_EXPERT", label: "Avis d'experts" },
  { value: "ETUDE_MARCHE", label: "Étude de marché" },
  { value: "AUTRE", label: "Autre pièce" },
];

export const DECISIONS: { value: Decision["decision"]; label: string; hint: string }[] = [
  { value: "VALIDE_PROGRAMME", label: "Validé par le Programme", hint: "Sur preuves ; limité à 20 % des sujets financés." },
  { value: "NON_CONFIRME", label: "Non confirmé", hint: "Le besoin n'est pas établi ; le sujet est revu, fusionné ou retiré." },
  { value: "AJOURNE", label: "Ajourné", hint: "Examen reporté ; le sujet reste à valider." },
];

export const usd = (value: string | number) =>
  `${Number(value).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} USD`;
export const pct = (value: number) => `${(value * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
export const dateFr = (value: string | null | undefined) => (value ? new Date(value).toLocaleDateString("fr-FR") : "");

export function useFileComite(tous: boolean) {
  return useQuery({
    queryKey: ["sujets-comite", "file", tous],
    queryFn: async () => (await apiClient.get<FileComite>(`/comite-technique/file${tous ? "?tous=true" : ""}`)).data,
  });
}

export function useDossier(code: string) {
  return useQuery({
    queryKey: ["sujets-comite", "dossier", code],
    queryFn: async () => (await apiClient.get<{ sujet: DossierSujet }>(`/comite-technique/sujets/${encodeURIComponent(code)}`)).data?.sujet,
  });
}

export function useDecisions() {
  return useQuery({
    queryKey: ["sujets-comite", "decisions"],
    queryFn: async () => ((await apiClient.get<{ decision: Decision }[]>("/comite-technique/decisions")).data ?? []).map((d) => d.decision),
  });
}

export function useTableauApport() {
  return useQuery({
    queryKey: ["sujets-apport", "tableau"],
    queryFn: async () => (await apiClient.get<{ apport: TableauApport }>("/admin/sujets-apport")).data?.apport,
  });
}

/** Téléchargement sans URL directe vers l'API dans le DOM (SEC-07). */
export async function telecharger(path: string, filename: string) {
  const { blob } = await apiClient.getBlob(path);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
