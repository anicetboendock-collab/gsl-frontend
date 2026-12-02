import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isBackendReachable } from "@/lib/offline-mock/backend-probe";
import { serverApi } from "./server-api";

vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => "" }),
  headers: async () => ({ get: () => null }),
}));
vi.mock("@/lib/offline-mock/backend-probe", () => ({ isBackendReachable: vi.fn(async () => false) }));

describe("serverApi et mode hors ligne", () => {
  beforeEach(() => {
    vi.mocked(isBackendReachable).mockClear();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("en production, ne sert jamais de données de démonstration : l'appel échoue", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(serverApi("/guichets")).rejects.toThrow("fetch failed");
    expect(isBackendReachable).not.toHaveBeenCalled();
  });

  it("en développement, backend injoignable : données de démonstration sans appel à l'API", async () => {
    vi.stubEnv("NODE_ENV", "development");
    await expect(serverApi<unknown[]>("/guichets")).resolves.not.toHaveLength(0);
    expect(fetch).not.toHaveBeenCalled();
  });
});
