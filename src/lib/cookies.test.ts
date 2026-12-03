import { afterEach, describe, expect, it, vi } from "vitest";

/** `COOKIE_SECURE` est lu au chargement du module : on le recharge pour chaque réglage. */
async function load(secure: "true" | "false") {
  vi.stubEnv("COOKIE_SECURE", secure);
  vi.resetModules();
  return import("./cookies");
}

describe("cookies de session (WEB-06)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("en HTTPS : préfixe __Host-, HttpOnly, Secure, SameSite=Strict", async () => {
    const c = await load("true");
    expect(c.ACCESS_TOKEN_COOKIE_NAME).toBe("__Host-gcl_access_token");
    expect(c.REFRESH_TOKEN_COOKIE_NAME).toBe("__Host-gcl_refresh_token");
    expect(c.sessionCookieOptions({ name: "n", value: "v", maxAgeSeconds: 60 })).toEqual({
      name: "n",
      value: "v",
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
      maxAge: 60,
    });
  });

  it("en développement sans HTTPS : pas de préfixe", async () => {
    const c = await load("false");
    expect(c.ACCESS_TOKEN_COOKIE_NAME).toBe("gcl_access_token");
    expect(c.sessionCookieOptions({ name: "n", value: "v", maxAgeSeconds: 60 }).secure).toBe(false);
  });

  it("l'expiration vide la valeur", async () => {
    const c = await load("true");
    expect(c.expiredCookieOptions("n")).toMatchObject({ value: "", maxAge: 0, httpOnly: true });
  });
});
