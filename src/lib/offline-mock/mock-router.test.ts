import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { handleMockApiRequest } from "./mock-router";
import { findMockProfile } from "./profiles";

async function call(path: string, role = "STUDENT", init: { method?: string; body?: string } = {}) {
  const req = new NextRequest(`http://localhost:3000/api/v1${path}`);
  const res = handleMockApiRequest(req.nextUrl.pathname, init.method ?? "GET", req, findMockProfile(role), init.body);
  return { res, body: (await res.json()) as { data?: any; error?: { code: string } } }; // eslint-disable-line @typescript-eslint/no-explicit-any
}

describe("mode hors ligne : formes des réponses", () => {
  it("module Sujets fermé : 404 SUJETS_DISABLED", async () => {
    for (const path of ["/sujets/referentiels", "/sujets-routage/etudiant", "/admin/sujets", "/pme/sujets/profil"]) {
      const { res, body } = await call(path, "ADMIN");
      expect(res.status).toBe(404);
      expect(body.error?.code).toBe("SUJETS_DISABLED");
    }
  });

  it("paramètres TCO en liste, empreintes de 64 caractères vérifiables", async () => {
    expect(Array.isArray((await call("/tco/parametres", "ADMIN")).body.data)).toBe(true);
    const detail = (await call("/tco/dossiers/11111111-1111-4111-8111-111111111102", "SME")).body.data;
    const fingerprint: string = detail.latestVersion.fingerprint;
    expect(fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect((await call(`/tco/verification/${fingerprint}`)).body.data.signed).toBe(true);
    expect((await call(`/tco/verification/${"0".repeat(64)}`)).res.status).toBe(404);
  });

  it("droits TCO cohérents : le Jury Spécial décide d'un dossier soumis sans le modifier, le porteur ne modifie qu'un brouillon", async () => {
    const submitted = "/tco/dossiers/11111111-1111-4111-8111-111111111102";
    expect((await call(submitted, "JURY")).body.data).toMatchObject({ canDecide: true, canEdit: false, canSubmit: false });
    expect((await call(submitted, "SME")).body.data).toMatchObject({ canDecide: false, canEdit: false, canShare: true });
    expect((await call("/tco/dossiers/11111111-1111-4111-8111-111111111101", "STUDENT")).body.data).toMatchObject({ canEdit: true, canDecide: false });
    expect((await call("/tco/dossiers?scope=jury", "STUDENT")).res.status).toBe(403);
  });

  it("Foi et Prospérité : listes en tableaux, route inconnue introuvable", async () => {
    expect((await call("/dcl/mes-communautes", "DCL_COMMUNITY")).body.data.length).toBeGreaterThan(0);
    expect((await call("/dcl/eglises/egl-ex-1/membres", "DCL_COMMUNITY")).body.data.membresValides).toBeDefined();
    expect((await call("/dcl/inconnue", "FIDELE")).res.status).toBe(404);
  });

  it("Documents du Programme : forme réelle (code unique, disponibilité), aucun fichier en démonstration", async () => {
    const docs: { code: string; available: boolean; href: string | null }[] = (await call("/documents-du-programme", "INVESTOR")).body.data;
    expect(docs.length).toBeGreaterThan(0);
    expect(new Set(docs.map((d) => d.code)).size).toBe(docs.length);
    for (const doc of docs) {
      expect(doc.code).toBeTruthy();
      expect(doc.available).toBe(false);
      expect(doc.href).toBeNull();
    }
  });

  it("Accord de confidentialité du détenteur : version en vigueur, acceptation et historique", async () => {
    const data = (await call("/detenteur/accord-confidentialite", "TECHNOLOGY_HOLDER")).body.data;
    expect(data.current.title).toBeTruthy();
    expect(data.current.version).toBeTypeOf("number");
    expect(data.accepted).toBe(true);
    expect(data.acceptance.signatureName).toBeTruthy();
    expect(Array.isArray(data.history)).toBe(true);
  });

  it("Comité Elle Fournit : la liste a toutes les parties que l'écran parcourt", async () => {
    const data = (await call("/comite/elle-fournit/2027/candidatures", "JURY_OFFICER")).body.data;
    expect(Array.isArray(data.counts.byCategorySite)).toBe(true);
    expect(typeof data.counts.byStatus).toBe("object");
    expect(typeof data.counts.inclusion).toBe("object");
    expect(data.statuses.length).toBeGreaterThan(0);
    expect(data.window.phase).toBeTruthy();
    expect(Array.isArray(data.items)).toBe(true);
  });

  it("le changement de profil garde le compte choisi, pas seulement son rôle", async () => {
    const { res } = await call("/auth/switch-profile", "ADMIN", { method: "POST", body: JSON.stringify({ id: "mock-student-2" }) });
    expect(res.cookies.get("gcl_mock_profile")?.value).toBe("mock-student-2");
    expect(findMockProfile("mock-student-2").id).toBe("mock-student-2");
  });
});
