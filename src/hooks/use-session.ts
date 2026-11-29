"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

export interface SessionRole {
  role:
    | "STUDENT"
    | "PROFESSOR"
    | "EXPERT"
    | "COMPANY"
    | "INVESTOR"
    | "PARTNER"
    | "ADMIN"
    // Moteur d'arbitrage (MoU §13.1)
    | "SME"
    | "PRINCIPAL"
    | "REGULATOR"
    | "AUDITOR"
    | "FIELD_SURVEYOR"
    // Agents de verification KYU (specification KYU, section 2) : roles inactifs tant qu'un superviseur ne les a pas approuves.
    | "KYU_VERIFIER"
    | "KYU_SUPERVISOR"
    // Parcours memoire : chercheur (profil distinct de l'etudiant), centre de recherche, Jury Special.
    | "RESEARCHER"
    | "RESEARCH_CENTER"
    | "JURY"
    | "TECH_HOLDER"
    | "INSTITUTION"
    | "FOLLOWUP_OFFICER"
    | "PME_OFFICER"
    | "JURY_OFFICER"
    | "FINANCE_MANAGER"
    | "PROJECT_MANAGER"
    | "FINANCE_VALIDATOR"
    | "COORDINATOR"
    | "FINANCE_AUDITOR"
    // Registre GCL de la propriete reelle (Partie F) : Cellule, Responsable, Comite de recours.
    | "REGISTRY_AGENT"
    | "REGISTRY_MANAGER"
    | "APPEALS_COMMITTEE"
    // Dossier v7.5 : ecoute et soutien, organes du RUP, Particuliers, Parrains, acheteurs publics.
    | "LISTENING_TEAM"
    | "ETHICS_CELL"
    | "ANTICORRUPTION_CELL"
    | "PARTICULIER"
    | "PARRAIN"
    | "PUBLIC_BUYER"
    // Module « Foi et Prospérité » : fidele, communaute de foi, equipe GCL, validateur religieux, jury du Prix.
    | "FIDELE"
    | "DCL_COMMUNITY"
    | "DCL_OFFICER"
    | "DCL_RELIGIOUS_VALIDATOR"
    | "DCL_JURY"
    // Economiste en chef du projet : modele economique interne (compte interne, double authentification obligatoire).
    | "CHIEF_ECONOMIST"
    // Module Sujets : comite technique (compte interne, double authentification obligatoire).
    | "TECH_COMMITTEE"
    // Index public LSO : Comite d'evaluation LSO du Programme (compte interne, double authentification obligatoire).
    | "LSO_COMMITTEE"
    // Reserve des ingenieurs du transfert technologique (note GCL-SITE-2026-11-RIT) : inscription libre.
    | "RESERVE_ENGINEER"
    // Module Documents (note GCL-SITE-2026-11-DOC) : comptes internes, double authentification obligatoire.
    | "SECRETARIAT_GENERAL"
    | "BOARD_MEMBER"
    | "IT_ADMIN"
    | "DATA_PROTECTION_OFFICER"
    | "INTERNAL_AUDITOR"
    // Parcours Elle Fournit 2027 (note GCL-SITE-2026-11-EF) : candidate et participante au Bootcamp.
    | "ELLE_FOURNIT";
  guichetId: string | null;
}

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  mfaEnabled: boolean;
  emailVerifiedAt: string | null;
  roles: SessionRole[];
  studentProfile: Record<string, unknown> | null;
  mentorProfile: Record<string, unknown> | null;
  companyProfile: Record<string, unknown> | null;
  investorProfile: Record<string, unknown> | null;
  partnerProfile: Record<string, unknown> | null;
  /** Profil chercheur (role RESEARCHER) : affiliation et parcours, distinct du profil etudiant. */
  researcherProfile?: Record<string, unknown> | null;
  /** Etat KYU (contrat KYU §3) : `required` vrai => seuls le parcours `/kyu` et le statut sont accessibles. */
  kyu?: SessionKyu;
  /** Serveur de demonstration : exemples fictifs des calculateurs proposes (jamais pour un utilisateur reel). */
  demoFeaturesEnabled?: boolean;
}

export interface SessionKyu {
  required: boolean;
  status: string | null;
  dossierId: string | null;
  approvedAgentRoles: ("KYU_VERIFIER" | "KYU_SUPERVISOR")[];
}

/**
 * Session lue sur /auth/me. Audit F2 : ces roles viennent d'un corps de reponse que le navigateur
 * peut reecrire ; ils ne servent qu'au confort d'interface (menus, libelles, page d'arrivee). La garde
 * des espaces est `src/middleware.ts`, sur les roles du jeton d'acces signe ; l'autorisation reelle
 * reste celle de l'API.
 */
export function useSession() {
  const query = useQuery({
    queryKey: ["session"],
    queryFn: async () => {
      try {
        const res = await apiClient.get<SessionUser>("/auth/me");
        return res.data ?? null;
      } catch {
        return null;
      }
    },
    staleTime: 60_000,
    retry: false,
  });

  const roles = query.data?.roles.map((r) => r.role) ?? [];

  return {
    user: query.data ?? null,
    isLoading: query.isLoading,
    isAuthenticated: !!query.data,
    roles,
    hasRole: (role: SessionRole["role"]) => roles.includes(role),
    primaryRole: roles[0],
    /** Compte etudiant dont le dossier KYU n'est pas encore valide (KYU-INS-11). */
    kyuRequired: !!query.data?.kyu?.required,
  };
}

export function useInvalidateSession() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["session"] });
}
