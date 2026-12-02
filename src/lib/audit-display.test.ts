import { describe, expect, it } from "vitest";
import { auditActionLabel, auditResourceLabel, checkHashChain, shortHash, shortId } from "./audit-display";

describe("auditActionLabel", () => {
  it("traduit le verbe connu et garde le reste lisible", () => {
    expect(auditActionLabel("USER_LOGIN")).toBe("Connexion · utilisateur");
    expect(auditActionLabel("candidature.update")).toBe("Modification · candidature");
    expect(auditActionLabel("export")).toBe("Export");
  });
  it("rend un code inconnu en mots lisibles", () => {
    expect(auditActionLabel("MFA_ENABLED")).toBe("Mfa enabled");
    expect(auditActionLabel("")).toBe("Action inconnue");
  });
});

describe("auditResourceLabel", () => {
  it("traduit un type connu et humanise les autres", () => {
    expect(auditResourceLabel("User")).toBe("Utilisateur");
    expect(auditResourceLabel("FinanceTranche")).toBe("Finance tranche");
  });
});

describe("shortId / shortHash", () => {
  it("raccourcit sans casser les valeurs courtes", () => {
    expect(shortId("0123456789abcdef")).toBe("01234567…");
    expect(shortId("abc")).toBe("abc");
    expect(shortId(null)).toBe("-");
    expect(shortHash("a".repeat(64))).toBe("aaaaaaaa…aaaa");
  });
});

describe("checkHashChain", () => {
  const e = (id: string, createdAt: string, hash: string | null, previousHash: string | null | undefined) => ({ id, createdAt, hash, previousHash });
  it("signale l'absence d'empreintes", () => {
    expect(checkHashChain([e("1", "2026-01-01", null, undefined)]).state).toBe("none");
  });
  it("valide une chaîne continue", () => {
    const r = checkHashChain([e("2", "2026-01-02", "h2", "h1"), e("1", "2026-01-01", "h1", null)]);
    expect(r).toEqual({ state: "ok", checked: 1, brokenIds: [] });
  });
  it("repère une rupture", () => {
    const r = checkHashChain([e("2", "2026-01-02", "h2", "zz"), e("1", "2026-01-01", "h1", null)]);
    expect(r.state).toBe("broken");
    expect(r.brokenIds).toEqual(["2"]);
  });
  it("reste prudent si des empreintes manquent", () => {
    expect(checkHashChain([e("2", "2026-01-02", "h2", "h1"), e("1", "2026-01-01", null, undefined)]).state).toBe("partial");
  });
});
