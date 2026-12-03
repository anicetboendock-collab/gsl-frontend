import { afterEach, describe, expect, it, vi } from "vitest";
import { audienceAllowed, isCookieConsentChoice, readCookieConsent, writeCookieConsent } from "./cookie-consent";

describe("choix du bandeau cookies", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("n'admet que « accepted » et « refused »", () => {
    expect(isCookieConsentChoice("accepted")).toBe(true);
    expect(isCookieConsentChoice("refused")).toBe(true);
    expect(isCookieConsentChoice("yes")).toBe(false);
    expect(isCookieConsentChoice(null)).toBe(false);
  });

  it("aucun choix côté serveur", () => {
    expect(readCookieConsent()).toBeNull();
    expect(audienceAllowed()).toBe(false);
  });

  it("la mesure d'audience exige une acceptation explicite", () => {
    for (const [cookie, allowed] of [
      ["", false],
      ["gcl_cookie_consent=refused", false],
      ["gcl_cookie_consent=autre", false],
      ["a=1; gcl_cookie_consent=accepted", true],
    ] as const) {
      vi.stubGlobal("document", { cookie });
      expect(audienceAllowed(), cookie).toBe(allowed);
    }
  });

  it("écrit un cookie interne, Secure en HTTPS seulement", () => {
    const doc = { cookie: "" };
    vi.stubGlobal("document", doc);
    vi.stubGlobal("window", { location: { protocol: "https:" } });
    writeCookieConsent("refused");
    expect(doc.cookie).toContain("gcl_cookie_consent=refused");
    expect(doc.cookie).toContain("SameSite=Lax; Secure");
    vi.stubGlobal("window", { location: { protocol: "http:" } });
    writeCookieConsent("accepted");
    expect(doc.cookie).not.toContain("Secure");
  });
});
