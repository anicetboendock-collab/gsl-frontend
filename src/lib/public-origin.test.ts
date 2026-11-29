import { describe, expect, it } from "vitest";
import { publicOrigin, publicUrl } from "./public-origin";
import { adminRequestAllowed, ipMatches } from "./admin-access";

const INTERNAL = "http://localhost:3000";
const h = (init: Record<string, string>) => new Headers(init);

describe("origine publique des redirections (audit F6)", () => {
  it("APP_URL l'emporte sur l'adresse interne", () => {
    const url = publicUrl("/connexion?next=%2Fentreprise", h({ host: "localhost:3000" }), INTERNAL, { APP_URL: "https://gcl.cd" });
    expect(url.toString()).toBe("https://gcl.cd/connexion?next=%2Fentreprise");
    expect(url.toString()).not.toContain("localhost");
  });

  it("un X-Forwarded-Host arbitraire est ignore quand APP_URL est pose", () => {
    expect(publicOrigin(h({ "x-forwarded-host": "evil.example" }), INTERNAL, { APP_URL: "https://gcl.cd" })).toBe("https://gcl.cd");
  });

  it("le sous-domaine d'administration declare reste sur lui-meme", () => {
    const env = { APP_URL: "https://gcl.cd", ADMIN_HOSTS: "admin.gcl.cd" };
    expect(publicOrigin(h({ "x-forwarded-host": "admin.gcl.cd" }), INTERNAL, env)).toBe("https://admin.gcl.cd");
  });

  it("sans APP_URL : en-tetes de Nginx, sinon origine de la requete", () => {
    expect(publicOrigin(h({ "x-forwarded-host": "gcl.cd", "x-forwarded-proto": "https" }), INTERNAL, {})).toBe("https://gcl.cd");
    expect(publicOrigin(h({ "x-forwarded-host": "bad host/x" }), INTERNAL, {})).toBe(INTERNAL);
    expect(publicOrigin(h({}), INTERNAL, {})).toBe(INTERNAL);
  });
});

describe("isolement du back-office", () => {
  it("desactive sans ADMIN_HOSTS", () => {
    expect(adminRequestAllowed(h({ host: "gcl.cd" }), {})).toBe(true);
  });

  it("hote d'administration exige", () => {
    const env = { ADMIN_HOSTS: "admin.gcl.cd" };
    expect(adminRequestAllowed(h({ "x-forwarded-host": "gcl.cd" }), env)).toBe(false);
    expect(adminRequestAllowed(h({ "x-forwarded-host": "admin.gcl.cd:443" }), env)).toBe(true);
  });

  it("liste d'adresses (exactes ou CIDR IPv4)", () => {
    const env = { ADMIN_HOSTS: "admin.gcl.cd", ADMIN_ALLOWED_IPS: "41.243.0.10, 10.0.0.0/8" };
    const req = (ip: string) => h({ "x-forwarded-host": "admin.gcl.cd", "x-real-ip": ip });
    expect(adminRequestAllowed(req("41.243.0.10"), env)).toBe(true);
    expect(adminRequestAllowed(req("10.20.30.40"), env)).toBe(true);
    expect(adminRequestAllowed(req("11.0.0.1"), env)).toBe(false);
    expect(adminRequestAllowed(h({ "x-forwarded-host": "admin.gcl.cd" }), env)).toBe(false);
  });

  it("correspondance CIDR", () => {
    expect(ipMatches("192.168.1.77", "192.168.1.0/24")).toBe(true);
    expect(ipMatches("192.168.2.1", "192.168.1.0/24")).toBe(false);
    expect(ipMatches("::ffff:192.168.1.5", "192.168.1.0/24")).toBe(true);
    expect(ipMatches("8.8.8.8", "0.0.0.0/0")).toBe(true);
    expect(ipMatches("1.2.3.4", "1.2.3.4/32")).toBe(true);
    expect(ipMatches("1.2.3.5", "1.2.3.4/32")).toBe(false);
    expect(ipMatches("2001:db8::1", "2001:DB8::1")).toBe(true);
    expect(ipMatches("1.2.3.4", "1.2.3.0/33")).toBe(false);
  });
});
