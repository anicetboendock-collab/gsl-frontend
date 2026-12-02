import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ANY_AUTHENTICATED,
  PROTECTED_PREFIXES,
  ROLE_DASHBOARD,
  canAccessPath,
  deniedRedirectPath,
  isProtectedPath,
  postLoginPath,
  spaceAccessForPath,
} from "./role-routes";
import { PLAN_AFFAIRES_HREF } from "./dcl";
import { ELLE_FOURNIT_FORM_PATH } from "./elle-fournit";
import { ENGINEER_DATA_PATH, ENGINEER_FORM_PATH, ENGINEER_SPACE_PATH } from "./reserve-ingenieurs";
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

/**
 * Droits attendus, ecrits a la main (ne pas les deduire de `SPACE_ACCESS`) : tout changement de droit et
 * tout nouvel espace doivent etre decides ici aussi. Le prefixe le plus long l'emporte.
 */
const EXPECTED: Record<string, readonly Role[] | typeof ANY_AUTHENTICATED> = {
  "/etudiant": ["STUDENT"],
  "/professeur": ["PROFESSOR", "EXPERT"],
  "/chercheur": ["RESEARCHER"],
  "/entreprise": ["COMPANY"],
  "/investisseur": ["INVESTOR"],
  "/partenaire": ["PARTNER", "ADMIN"],
  "/admin": ["ADMIN"],
  "/admin/sujets/suivi": ["ADMIN", "FOLLOWUP_OFFICER", "COORDINATOR", "TECH_COMMITTEE"],
  // Page d'aiguillage seule (`/tableau-de-bord`) : ses sous-dossiers doivent tous etre declares.
  "/tableau-de-bord": ANY_AUTHENTICATED,
  "/tableau-de-bord/pme": ["SME"],
  "/tableau-de-bord/donneur-ordre": ["PRINCIPAL"],
  "/tableau-de-bord/regulateur": ["REGULATOR", "LSO_COMMITTEE"],
  "/tableau-de-bord/auditeur": ["AUDITOR"],
  "/tableau-de-bord/brigade": ["FIELD_SURVEYOR"],
  "/kyu": ["STUDENT"],
  "/kyu-revue": ["KYU_VERIFIER", "KYU_SUPERVISOR"],
  "/centre-recherche": ["RESEARCH_CENTER"],
  "/jury": ["JURY"],
  "/espace-jury": ANY_AUTHENTICATED,
  "/detenteur": ["TECH_HOLDER"],
  "/institution": ["INSTITUTION", "PUBLIC_BUYER"],
  "/suivi-memoire": ["FOLLOWUP_OFFICER", "ADMIN"],
  "/suivi-pme": ["PME_OFFICER", "ADMIN"],
  "/suivi-jurys": ["JURY_OFFICER", "ADMIN"],
  "/finances": ["FINANCE_MANAGER"],
  "/chef-projet": ["PROJECT_MANAGER"],
  "/validation-depenses": ["FINANCE_VALIDATOR"],
  "/coordination": ["COORDINATOR"],
  "/audit-financier": ["FINANCE_AUDITOR"],
  "/registre": ["REGISTRY_AGENT", "REGISTRY_MANAGER", "APPEALS_COMMITTEE"],
  "/espace-ecoute": ["LISTENING_TEAM"],
  "/cellule-ethique": ["ETHICS_CELL"],
  "/cellule-anticorruption": ["ANTICORRUPTION_CELL"],
  "/particulier": ["PARTICULIER"],
  "/parrain": ["PARRAIN"],
  "/foi-et-prosperite/espace": ANY_AUTHENTICATED,
  "/foi-et-prosperite/communaute": ANY_AUTHENTICATED,
  "/foi-et-prosperite/gcl": ["DCL_OFFICER", "DCL_RELIGIOUS_VALIDATOR", "ADMIN"],
  "/foi-et-prosperite/jury": ["DCL_JURY", "DCL_OFFICER", "ADMIN"],
  "/economiste-en-chef": ["CHIEF_ECONOMIST", "ADMIN"],
  "/comite-technique": ["TECH_COMMITTEE", "ADMIN"],
  "/comite-lso": ["LSO_COMMITTEE"],
  "/api-docs": ["ADMIN"],
  "/candidatures": ANY_AUTHENTICATED,
  "/ingenieur": ["RESERVE_ENGINEER"],
  "/documentaire": ["SECRETARIAT_GENERAL", "IT_ADMIN"],
  "/documentaire/journal": ["IT_ADMIN", "DATA_PROTECTION_OFFICER", "INTERNAL_AUDITOR"],
  "/espace-administrateurs": ["BOARD_MEMBER", "SECRETARIAT_GENERAL"],
  "/elle-fournit-espace": ["ELLE_FOURNIT"],
  "/notifications": ANY_AUTHENTICATED,
};

const APP = fileURLToPath(new URL("../app", import.meta.url));

/** Fichiers `name` sous `src/app/dir`, chemins relatifs a `src/app` (separateur « / »). */
function files(dir: string, name: string): string[] {
  return readdirSync(`${APP}/${dir}`, { withFileTypes: true }).flatMap((entry) => {
    const path = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return files(path, name);
    return entry.name === name ? [path] : [];
  });
}

/** Adresse servie par un fichier de `src/app` : sans groupes de routes, segments dynamiques conserves. */
const routeOf = (file: string) =>
  "/" +
  file
    .split("/")
    .slice(0, -1)
    .filter((segment) => !segment.startsWith("("))
    .join("/");

const concrete = (route: string) => route.replace(/\[[^\]]+\]/g, "x");

const expectedPrefix = (path: string) =>
  Object.keys(EXPECTED)
    .filter((prefix) => path === prefix || (prefix !== "/tableau-de-bord" && path.startsWith(`${prefix}/`)))
    .sort((a, b) => b.length - a.length)[0];

const expectedAccess = (path: string) => EXPECTED[expectedPrefix(path) ?? ""];

const PAGES = files("", "page.tsx");
const PRIVATE_PAGES = PAGES.filter((f) => f.startsWith("(dashboard)/") || f.startsWith("api-docs/")).map((f) => concrete(routeOf(f)));

describe("refus par role, page par page (C-18)", () => {
  it("aucun groupe de routes ni dossier de premier niveau inconnu sous src/app", () => {
    const dirs = readdirSync(APP, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name);
    expect(dirs.sort()).toEqual(["(auth)", "(dashboard)", "(public)", "api-docs"]);
  });

  it("chaque page privee est protegee et declaree dans les droits attendus", () => {
    expect(PRIVATE_PAGES.length).toBeGreaterThan(300);
    for (const page of PRIVATE_PAGES) {
      expect(isProtectedPath(page), `${page} absent de PROTECTED_PREFIXES`).toBe(true);
      expect(spaceAccessForPath(page), `${page} absent de SPACE_ACCESS`).toBeDefined();
      expect(expectedAccess(page), `${page} absent de EXPECTED`).toBeDefined();
    }
  });

  it("aucune page publique ou de connexion n'est prise dans un espace prive", () => {
    for (const file of PAGES.filter((f) => f.startsWith("(public)/") || f.startsWith("(auth)/"))) {
      expect(isProtectedPath(concrete(routeOf(file))), file).toBe(false);
    }
  });

  it("chaque prefixe protege correspond a une page, et chaque droit attendu a un prefixe protege", () => {
    for (const prefix of PROTECTED_PREFIXES) {
      expect(
        PRIVATE_PAGES.some((page) => page === prefix || page.startsWith(`${prefix}/`)),
        prefix,
      ).toBe(true);
    }
    for (const prefix of Object.keys(EXPECTED)) expect(isProtectedPath(prefix), prefix).toBe(true);
  });

  it.each(ROLES)("%s : admis uniquement dans les espaces prevus", (role) => {
    for (const page of [...PRIVATE_PAGES, ...Object.keys(EXPECTED)]) {
      const access = expectedAccess(page)!;
      const expected = access === ANY_AUTHENTICATED || access.includes(role);
      expect(canAccessPath(page, [role]), `${role} -> ${page}`).toBe(expected);
    }
  });

  it("un compte sans role (ou au role inconnu) n'entre que dans les espaces ouverts a tout compte", () => {
    for (const roles of [[], ["ROLE_INCONNU" as Role]]) {
      for (const page of PRIVATE_PAGES) {
        expect(canAccessPath(page, roles), page).toBe(expectedAccess(page) === ANY_AUTHENTICATED);
      }
      expect(deniedRedirectPath("/admin", roles)).toBe("/");
    }
  });

  it("le refus renvoie toujours vers une page accessible (pas de boucle)", () => {
    for (const role of ROLES) {
      for (const page of PRIVATE_PAGES.filter((p) => !canAccessPath(p, [role]))) {
        const target = deniedRedirectPath(page, [role]);
        expect(canAccessPath(target, [role]), `${role} : ${page} -> ${target}`).toBe(true);
      }
    }
  });
});

const LAYOUTS = files("(dashboard)", "layout.tsx").map((file) => ({
  space: routeOf(file),
  source: readFileSync(`${APP}/${file}`, "utf8"),
}));

const ROUTE_PATTERNS = PAGES.map(
  (f) => new RegExp(`^${routeOf(f).replace(/\[\.\.\.[^\]]+\]/g, ".+").replace(/\[[^\]]+\]/g, "[^/]+")}$`),
);
const pageExists = (path: string) => ROUTE_PATTERNS.some((pattern) => pattern.test(path));

/** Entrees affichees sous condition de role par leur layout : seuls les roles cites les voient. */
const CONDITIONAL_LINKS: Record<string, Record<string, Role[]>> = {
  "/documentaire": {
    "/documentaire": ["SECRETARIAT_GENERAL", "IT_ADMIN"],
    "/documentaire/journal": ["IT_ADMIN", "DATA_PROTECTION_OFFICER", "INTERNAL_AUDITOR"],
    "/espace-administrateurs": ["SECRETARIAT_GENERAL"],
  },
  "/espace-administrateurs": { "/documentaire": ["SECRETARIAT_GENERAL"] },
  "/tableau-de-bord/regulateur": { "/comite-lso": ["LSO_COMMITTEE"] },
};

describe("coherence des menus et des droits (C-18)", () => {
  it("chaque lien de menu mene a une page existante, ouverte aux roles de l'espace", () => {
    let checked = 0;
    for (const { space, source } of LAYOUTS) {
      const access = expectedAccess(space);
      if (!access) continue;
      const roles = access === ANY_AUTHENTICATED ? ROLES : access;
      for (const match of source.matchAll(/href: "(\/[^"]*)"/g)) {
        const href = match[1]!.split("?")[0]!;
        const only = CONDITIONAL_LINKS[space]?.[href];
        expect(pageExists(href), `${space} : ${href} sans page`).toBe(true);
        for (const role of roles.filter((r) => !only || only.includes(r))) {
          expect(canAccessPath(href, [role]), `menu ${space} : ${role} -> ${href}`).toBe(true);
        }
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(150);
  });

  it("les liens de menu ecrits en constantes sont ouverts a leurs destinataires", () => {
    for (const role of ["COMPANY", "SME", "PARTICULIER"] as Role[]) {
      expect(canAccessPath(ELLE_FOURNIT_FORM_PATH, [role]), role).toBe(true);
    }
    for (const href of [ENGINEER_SPACE_PATH, ENGINEER_FORM_PATH, ENGINEER_DATA_PATH]) {
      expect(canAccessPath(href, ["RESERVE_ENGINEER"]), href).toBe(true);
    }
    expect(canAccessPath(PLAN_AFFAIRES_HREF, ["FIDELE"])).toBe(true);
  });

  it("la garde d'affichage des layouts reprend exactement les roles de l'espace", () => {
    let checked = 0;
    for (const { space, source } of LAYOUTS) {
      const literal = source.match(/allowedRoles=\{\[([^\]]*)\]\}/);
      if (!literal) continue;
      const roles = [...literal[1]!.matchAll(/"([A-Z_]+)"/g)].map((m) => m[1]!);
      expect([...roles].sort(), space).toEqual([...(EXPECTED[space] as Role[])].sort());
      checked++;
    }
    expect(checked).toBeGreaterThan(5);
  });
});

describe("destination apres connexion", () => {
  const student = { roles: [{ role: "STUDENT" as const, guichetId: null }] };

  it("suit un chemin interne", () => {
    expect(postLoginPath(student, "/etudiant/profil?x=1")).toBe("/etudiant/profil?x=1");
  });

  it("ignore toute adresse externe deguisee (redirection ouverte)", () => {
    const unsafe = ["https://exemple.test", "//exemple.test", "/\\exemple.test", "/\t/exemple.test", "/\n/exemple.test", "javascript:alert(1)"];
    for (const next of unsafe) {
      expect(postLoginPath(student, next), JSON.stringify(next)).toBe("/etudiant");
      expect(postLoginPath({ ...student, kyu: { required: true } }, next), JSON.stringify(next)).toBe("/kyu");
    }
  });
});
