import { afterEach, describe, expect, it, vi } from "vitest";
import { clearStoredCanal, formatBytes, normalizeCanal, readStoredCanal, statusTone, storeCanal, withCanal } from "./reserve-ingenieurs";

function stubStorage() {
  const values = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => values.get(k) ?? null,
      setItem: (k: string, v: string) => void values.set(k, v),
      removeItem: (k: string) => void values.delete(k),
    },
  });
}

describe("Réserve des ingénieurs", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("signale les dossiers suspendus ou exclus", () => {
    expect(statusTone("DRAFT")).toBe("muted");
    expect(statusTone("INSCRIT")).toBe("primary");
    expect(statusTone("SUSPENDU")).toBe("danger");
    expect(statusTone("EXCLU")).toBe("danger");
  });

  it("n'accepte qu'un canal bien formé", () => {
    expect(normalizeCanal(" qr_01 ")).toBe("QR_01");
    expect(normalizeCanal("a".repeat(17))).toBeNull();
    expect(withCanal("/inscription", "<script>")).toBe("/inscription");
    expect(withCanal("/inscription", "aff")).toBe("/inscription?canal=AFF");
  });

  it("garde, relit puis efface le canal ; un canal invalide n'écrase rien", () => {
    stubStorage();
    storeCanal("aff");
    storeCanal("pas un code!");
    expect(readStoredCanal()).toBe("AFF");
    clearStoredCanal();
    expect(readStoredCanal()).toBeNull();
  });

  it("supporte un stockage indisponible", () => {
    vi.stubGlobal("window", {});
    expect(() => storeCanal("aff")).not.toThrow();
    expect(readStoredCanal()).toBeNull();
    expect(() => clearStoredCanal()).not.toThrow();
  });

  it("donne une taille lisible", () => {
    expect(formatBytes(10)).toBe("1 Ko");
    expect(formatBytes(1.5 * 1024 * 1024)).toBe("1,5 Mo");
  });
});
