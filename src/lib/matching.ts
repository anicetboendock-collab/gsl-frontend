"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

/** Matching explicable (API /matching) : chaque suggestion porte un score sur 100 et ses raisons. */

export interface MatchingReason {
  code: string;
  label: string;
  points: number;
}

export interface MatchingDomainSet {
  principal: string | null;
  principalLabel: string;
  others: string[];
  othersLabels: string[];
  source: string;
}

export interface MatchingProfessor {
  id: string;
  fullName: string;
  title: string;
  organization: string;
  domains: string[];
  capacity: number;
  capacityDeclared: boolean;
  currentLoad: number;
  score?: number;
  reasons: MatchingReason[];
}

export interface MatchingProblem {
  id: string;
  title: string;
  isAnonymous: boolean;
  company: { name: string };
  guichet: { id: string; code: string; name: string };
  deadline: string | null;
  requiredSkills: string[];
  score: number;
  reasons: MatchingReason[];
}

export interface MatchingGuichet {
  id: string;
  code: string;
  name: string;
  slug: string;
  callStatus: string;
  domains: string[];
  score: number;
  reasons: MatchingReason[];
}

export interface CandidateRecommendations {
  profile: { domains: MatchingDomainSet; university: string; filiere: string; level: string; missing: string[]; ficheHref: string };
  referents: MatchingProfessor[];
  professors: MatchingProfessor[];
  problems: MatchingProblem[];
  guichets: MatchingGuichet[];
  method: string;
}

export interface MatchingStudent {
  id: string;
  fullName: string;
  profileType: "STUDENT" | "RESEARCHER";
  university: string;
  filiere: string;
  level: string;
  domains: string[];
  target: string;
  interestSent: boolean;
  score: number;
  reasons: MatchingReason[];
}

export interface ProfessorSuggestions {
  profile: { domains: MatchingDomainSet; capacity: number; capacityDeclared: boolean; currentLoad: number; missing: string[]; ficheHref: string };
  students: MatchingStudent[];
  problems: MatchingProblem[];
  method: string;
}

export function useCandidateRecommendations() {
  return useQuery({
    queryKey: ["matching", "candidat"],
    queryFn: async () => (await apiClient.get<CandidateRecommendations>("/matching/recommandations")).data ?? null,
    staleTime: 60_000,
  });
}

export function useProfessorSuggestions() {
  return useQuery({
    queryKey: ["matching", "professeur"],
    queryFn: async () => (await apiClient.get<ProfessorSuggestions>("/matching/professeur")).data ?? null,
    staleTime: 60_000,
  });
}

export const LEVEL_LABELS: Record<string, string> = { LICENCE: "Licence", MASTER: "Master", DOCTORAT: "Doctorat" };
