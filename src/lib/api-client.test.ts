import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError, NetworkError, apiClient, errorMessage } from "./api-client";

const respond = (body: BodyInit | null, status: number, type?: string) =>
  vi.fn().mockResolvedValue(new Response(body, { status, headers: type ? { "content-type": type } : {} }));

const failure = async (promise: Promise<unknown>) => promise.then(
  () => {
    throw new Error("la requête aurait dû échouer");
  },
  (error: unknown) => error,
);

describe("apiClient : erreurs", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("réseau coupé : message français, et toujours un TypeError", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    for (const call of [apiClient.get("/guichets"), apiClient.getBlob("/guichets")]) {
      const error = await failure(call);
      expect(error).toBeInstanceOf(NetworkError);
      expect(error).toBeInstanceOf(TypeError);
      expect(error).not.toBeInstanceOf(ApiClientError);
      expect(errorMessage(error)).toBe("Connexion impossible. Vérifiez votre réseau puis réessayez.");
    }
  });

  it("annulation : l'erreur d'origine est relancée", async () => {
    const abort = new DOMException("Annulé.", "AbortError");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abort));
    expect(await failure(apiClient.post("/tco/calculs", {}))).toBe(abort);
  });

  it("erreur non JSON (page d'un proxy) : message français selon le statut, code inchangé", async () => {
    vi.stubGlobal("fetch", respond("<html>Bad Gateway</html>", 502, "text/html"));
    const error = await failure(apiClient.get("/guichets"));
    expect(error).toMatchObject({ status: 502, code: "UNKNOWN", message: "Le service est momentanément indisponible. Réessayez dans quelques instants." });
  });

  it("erreur annoncée en JSON mais illisible : pas de message d'analyse en anglais", async () => {
    vi.stubGlobal("fetch", respond("oops", 500, "application/json"));
    expect(await failure(apiClient.get("/guichets"))).toMatchObject({ status: 500, code: "UNKNOWN", message: "Une erreur est survenue." });
  });

  it("enveloppe d'erreur de l'API : transmise telle quelle", async () => {
    vi.stubGlobal("fetch", respond(JSON.stringify({ error: { code: "NOT_FOUND", message: "Ressource introuvable." } }), 404, "application/json"));
    expect(await failure(apiClient.getBlob("/documents/x"))).toMatchObject({ status: 404, code: "NOT_FOUND", message: "Ressource introuvable." });
  });

  it("succès illisible ou page HTML : refusé", async () => {
    for (const [body, type] of [["<html></html>", "text/html; charset=utf-8"], ["{", "application/json"]] as const) {
      vi.stubGlobal("fetch", respond(body, 200, type));
      expect(await failure(apiClient.get("/guichets"))).toMatchObject({ status: 200, code: "INVALID_RESPONSE" });
    }
  });

  it("succès JSON et réponse sans contenu : inchangés", async () => {
    vi.stubGlobal("fetch", respond(JSON.stringify({ data: [1] }), 200, "application/json"));
    await expect(apiClient.get("/guichets")).resolves.toEqual({ data: [1] });
    vi.stubGlobal("fetch", respond(null, 204));
    await expect(apiClient.delete("/guichets/1")).resolves.toBeUndefined();
  });

  it("la requête envoyée ne change pas", async () => {
    const fetchMock = respond(JSON.stringify({}), 200, "application/json");
    vi.stubGlobal("fetch", fetchMock);
    await apiClient.post("/contact", { a: 1 });
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/contact", {
      method: "POST",
      body: '{"a":1}',
      signal: undefined,
      credentials: "include",
      headers: { "Content-Type": "application/json" },
    });
  });
});
