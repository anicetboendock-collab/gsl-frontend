"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, ApiClientError } from "@/lib/api-client";
import type {
  CampaignDetail,
  Campaign,
  Decision,
  Entity,
  EntityDetail,
  EvaluationDetail,
  Grid,
  GridCode,
  IndexActivationState,
  Invitation,
  LsoDecision,
  LsoStage,
  PublicAttestation,
  ThresholdSet,
} from "@/lib/arbitrage";

/** Requetes react-query du moteur d'arbitrage ; les cles commencent toutes par "arbitrage" pour une invalidation groupee. */

export function useGrids() {
  return useQuery({
    queryKey: ["arbitrage", "grilles"],
    queryFn: async () => (await apiClient.get<Grid[]>("/arbitrage/grilles")).data ?? [],
    staleTime: 5 * 60_000,
  });
}

/** Grille publiee, ou une version precise (`version`) : une evaluation s'affiche toujours contre sa propre version. */
export function useGrid(code: GridCode | undefined, version?: number) {
  return useQuery({
    queryKey: ["arbitrage", "grilles", code, version ?? "publiee"],
    queryFn: async () =>
      (await apiClient.get<Grid>(`/arbitrage/grilles/${code}${version ? `?version=${version}` : ""}`)).data ?? null,
    enabled: !!code,
    staleTime: 5 * 60_000,
  });
}

export function useThresholds() {
  return useQuery({
    queryKey: ["arbitrage", "seuils"],
    queryFn: async () =>
      (await apiClient.get<{ active: ThresholdSet; history: ThresholdSet[] }>("/arbitrage/seuils")).data ?? null,
    staleTime: 5 * 60_000,
  });
}

export function useEntities() {
  return useQuery({
    queryKey: ["arbitrage", "entites"],
    queryFn: async () => (await apiClient.get<Entity[]>("/arbitrage/entites")).data ?? [],
  });
}

export function useEntity(id: string | undefined) {
  return useQuery({
    queryKey: ["arbitrage", "entites", id],
    queryFn: async () => (await apiClient.get<EntityDetail>(`/arbitrage/entites/${id}`)).data ?? null,
    enabled: !!id,
  });
}

/** Premiere entite du compte (MPME ou donneur d'ordre) avec son detail. */
export function useOwnEntity(kind: Entity["kind"]) {
  const list = useEntities();
  const own = list.data?.find((e) => e.kind === kind);
  const detail = useEntity(own?.id);
  return {
    isLoading: list.isLoading || (!!own && detail.isLoading),
    entity: detail.data ?? null,
    summary: own ?? null,
    error: list.error ?? detail.error,
  };
}

export function useEvaluation(id: string | undefined) {
  return useQuery({
    queryKey: ["arbitrage", "evaluations", id],
    queryFn: async () => (await apiClient.get<EvaluationDetail>(`/arbitrage/evaluations/${id}`)).data ?? null,
    enabled: !!id,
  });
}

export function useDecision(id: string | undefined) {
  return useQuery({
    queryKey: ["arbitrage", "decisions", id],
    queryFn: async () => (await apiClient.get<LsoDecision>(`/arbitrage/decisions/${id}`)).data ?? null,
    enabled: !!id,
  });
}

export function useInvitations() {
  return useQuery({
    queryKey: ["arbitrage", "invitations"],
    queryFn: async () => (await apiClient.get<Invitation[]>("/arbitrage/auditeurs/invitations")).data ?? [],
  });
}

export function useCampaigns() {
  return useQuery({
    queryKey: ["arbitrage", "campagnes"],
    queryFn: async () => (await apiClient.get<Campaign[]>("/collecte/campagnes")).data ?? [],
  });
}

export function useCampaign(id: string | undefined) {
  return useQuery({
    queryKey: ["arbitrage", "campagnes", id],
    queryFn: async () => (await apiClient.get<CampaignDetail>(`/collecte/campagnes/${id}`)).data ?? null,
    enabled: !!id,
  });
}

/** Etat de l'index public LSO, demande en attente et journal (Coordination Generale). */
export function useIndexActivation() {
  return useQuery({
    queryKey: ["arbitrage", "index", "activation"],
    queryFn: async () => (await apiClient.get<IndexActivationState>("/arbitrage/index/activation")).data ?? null,
    refetchInterval: 15_000,
  });
}

/** Apercu interne pendant une repetition (rien n'est publie). */
export function useIndexPreview(enabled: boolean) {
  return useQuery({
    queryKey: ["arbitrage", "index", "apercu"],
    queryFn: async () => (await apiClient.get<{ items: PublicAttestation[]; rehearsal: boolean }>("/arbitrage/index/apercu")).data ?? null,
    enabled,
  });
}

export function useLsoDecisions(stage?: LsoStage) {
  return useQuery({
    queryKey: ["arbitrage", "decisions", "liste", stage ?? "toutes"],
    queryFn: async () => (await apiClient.get<Decision[]>(`/arbitrage/decisions${stage ? `?etape=${stage}` : ""}`)).data ?? [],
  });
}

export function useInvalidateArbitrage() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["arbitrage"] });
}

export function errorMessage(error: unknown, fallback = "Une erreur est survenue."): string {
  return error instanceof ApiClientError ? error.message : fallback;
}

/**
 * Demande un lien de telechargement signe (15 min) puis declenche le
 * telechargement : la reponse porte `Content-Disposition: attachment`, la page
 * courante reste donc affichee. Pas de `window.open` apres un appel asynchrone
 * (bloque par les navigateurs comme fenetre surgissante).
 */
export async function downloadSignedLink(path: string): Promise<string | null> {
  const res = await apiClient.post<{ url: string }>(path);
  const url = res.data?.url;
  if (url) window.location.assign(url);
  return url ?? null;
}
