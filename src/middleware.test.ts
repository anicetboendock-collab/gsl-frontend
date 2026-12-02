import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { middleware } from "./middleware";

// API injoignable dans tous les cas.
vi.mock("@/lib/offline-mock/backend-probe", async (original) => ({
  ...(await original<typeof import("@/lib/offline-mock/backend-probe")>()),
  isBackendReachable: async () => false,
}));

const request = (path: string) =>
  new NextRequest(`http://localhost:3000${path}`, { headers: { cookie: "gcl_mock_profile=ADMIN" } });

describe("middleware : refus par defaut (C-18)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("en production, une API injoignable n'ouvre aucun espace prive (cookie de profil fictif ignore)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    for (const path of ["/admin", "/etudiant", "/finances", "/api-docs", "/cellule-ethique"]) {
      const response = await middleware(request(path));
      const location = new URL(response.headers.get("location") ?? "http://aucune");
      expect(location.pathname, path).toBe("/connexion");
      expect(location.searchParams.get("next")).toBe(path);
    }
  });

  it("en production, l'API n'est jamais remplacee par des donnees fictives", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const response = await middleware(request("/api/v1/health"));
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("x-gcl-backend-offline")).toBeNull();
  });

  it("en production, l'isolement du back-office reste applique quand l'API est injoignable", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_HOSTS", "admin.exemple.test");
    expect((await middleware(request("/admin"))).status).toBe(404);
  });

  it("anonyme (sans jeton) refuse, page publique servie avec la CSP", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const anonymous = await middleware(new NextRequest("http://localhost:3000/parrain"));
    expect(new URL(anonymous.headers.get("location")!).pathname).toBe("/connexion");
    const home = await middleware(new NextRequest("http://localhost:3000/"));
    expect(home.headers.get("Content-Security-Policy")).toContain("'strict-dynamic'");
  });
});
