import { describe, expect, it } from "vitest";
import {
  ANY_AUTHENTICATED,
  PROTECTED_PREFIXES,
  ROLE_DASHBOARD,
  canAccessPath,
  deniedRedirectPath,
  isProtectedPath,
  spaceAccessForPath,
} from "./role-routes";
import type { SessionRole } from "@/hooks/use-session";

type Role = SessionRole["role"];
const ROLES = Object.keys(ROLE_DASHBOARD) as Role[];

describe("garde de role des espaces (audit F2)", () => {
  it("chaque prefixe protege a une entree dans SPACE_ACCESS", () => {
    for (const prefix of PROTECTED_PREFIXES) {
      expect(spaceAccessForPath(prefix), prefix).toBeDefined();
    }
  });

  it("chaque role entre dans son propre espace (pas de boucle de redirection)", () => {
    for (const role of ROLES) {
      const home = ROLE_DASHBOARD[role];
      expect(isProtectedPath(home), home).toBe(true);
      expect(canAccessPath(home, [role]), `${role} -> ${home}`).toBe(true);
    }
  });

  it("un etudiant ne voit ni /admin ni les autres espaces", () => {
    for (const path of ["/admin", "/admin/utilisateurs", "/entreprise", "/finances", "/suivi-memoire", "/kyu-revue", "/api-docs", "/tableau-de-bord/pme"]) {
      expect(canAccessPath(path, ["STUDENT"]), path).toBe(false);
    }
    expect(canAccessPath("/etudiant/candidatures", ["STUDENT"])).toBe(true);
    expect(canAccessPath("/kyu/statut", ["STUDENT"])).toBe(true);
  });

  it("un partenaire est refuse sur /entreprise", () => {
    expect(canAccessPath("/entreprise", ["PARTNER"])).toBe(false);
    expect(deniedRedirectPath("/entreprise", ["PARTNER"])).toBe("/partenaire");
  });

  it("refus par defaut d'un chemin protege sans entree", () => {
    expect(spaceAccessForPath("/tableau-de-bord/inconnu")).toBeUndefined();
    expect(canAccessPath("/tableau-de-bord/inconnu", ROLES)).toBe(false);
    expect(canAccessPath("/tableau-de-bord", ["SME"])).toBe(true);
  });

  it("espaces relationnels ouverts a tout compte authentifie", () => {
    expect(spaceAccessForPath("/espace-jury/sessions/1")).toBe(ANY_AUTHENTICATED);
    expect(canAccessPath("/espace-jury", ["PROFESSOR"])).toBe(true);
    expect(canAccessPath("/foi-et-prosperite/communaute/x", ["STUDENT"])).toBe(true);
    expect(canAccessPath("/foi-et-prosperite/gcl", ["STUDENT"])).toBe(false);
  });

  it("le prefixe le plus long l'emporte et la comparaison se fait par segment", () => {
    expect(canAccessPath("/admin/sujets/suivi", ["FOLLOWUP_OFFICER"])).toBe(true);
    expect(canAccessPath("/admin/sujets", ["FOLLOWUP_OFFICER"])).toBe(false);
    expect(isProtectedPath("/entreprises")).toBe(false);
    expect(isProtectedPath("/kyu-revue")).toBe(true);
    expect(canAccessPath("/kyu-revue", ["STUDENT"])).toBe(false);
  });

  it("une page miroir renvoie vers la meme page de l'espace du compte", () => {
    expect(deniedRedirectPath("/etudiant/problematiques/42", ["RESEARCHER"])).toBe("/chercheur/problematiques/42");
    expect(deniedRedirectPath("/entreprise/sujets/S-01", ["INSTITUTION"])).toBe("/institution/sujets/S-01");
    expect(deniedRedirectPath("/entreprise/sujets/S-01", ["PRINCIPAL"])).toBe("/tableau-de-bord/donneur-ordre/sujets/S-01");
    expect(deniedRedirectPath("/entreprise/profil", ["PRINCIPAL"])).toBe("/tableau-de-bord/donneur-ordre");
  });
});
