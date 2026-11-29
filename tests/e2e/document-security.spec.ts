import { test, expect } from "@playwright/test";
import { registerAndLogin } from "../support/auth";
import { newIsolatedSession, BASE_URL } from "../support/context";
import { makeValidPdf } from "../support/pdf";

/**
 * Securite documentaire : jetons de telechargement a duree de vie limitee et
 * cloisonnement par proprietaire (BOLA sur /api/v1/documents).
 */
test.describe("document security", () => {
  test("upload, download-link, and token validation behave correctly for the owner", async ({ page }) => {
    // Le throttling volontaire de tests/support/rate-limit.ts peut inserer
    // une attente allant jusqu'a ~65s avant un appel de register/login.
    test.setTimeout(180_000);

    await registerAndLogin(page, "STUDENT", "docsec-owner");

    const pdfBuffer = await makeValidPdf("Document proprietaire");
    const uploadResponse = await page.request.post("/api/v1/documents", {
      multipart: {
        file: { name: "owner-doc.pdf", mimeType: "application/pdf", buffer: pdfBuffer },
        confidentiality: "INTERNAL",
      },
    });
    expect(uploadResponse.status()).toBe(201);
    const uploadBody = await uploadResponse.json();
    const documentId: string = uploadBody.data.id;
    expect(documentId).toBeTruthy();

    // Le proprietaire peut generer un lien de telechargement et l'utiliser.
    const linkResponse = await page.request.post(`/api/v1/documents/${documentId}/download-link`);
    expect(linkResponse.status()).toBe(200);
    const linkBody = await linkResponse.json();
    expect(linkBody.data.url).toContain("/api/v1/documents/download?token=");
    expect(typeof linkBody.data.expiresInSeconds).toBe("number");

    const downloadResponse = await page.request.get(`${BASE_URL}${linkBody.data.url}`);
    expect(downloadResponse.status()).toBe(200);
    expect(downloadResponse.headers()["content-type"]).toContain("application/pdf");

    // Jeton manquant -> 401 propre.
    const missingTokenResponse = await page.request.get("/api/v1/documents/download");
    expect(missingTokenResponse.status()).toBe(401);

    // Jeton invalide/corrompu -> doit aussi etre rejete proprement en 401,
    // et non planter en 500 (defense en profondeur attendue de
    // resolveDownload/verifyDocumentDownloadToken).
    const garbageTokenResponse = await page.request.get("/api/v1/documents/download?token=not-a-real-jwt");
    expect(
      garbageTokenResponse.status(),
      "un jeton de telechargement invalide doit etre rejete en 401, pas provoquer une erreur serveur",
    ).toBe(401);
  });

  test("a document uploaded by student A cannot be downloaded by student B", async ({ browser }) => {
    // Deux inscriptions/connexions (A puis B) : peut declencher deux attentes
    // de throttling successives (voir tests/support/rate-limit.ts).
    test.setTimeout(240_000);

    const studentA = await newIsolatedSession(browser);
    await registerAndLogin(studentA.page, "STUDENT", "docsec-a");

    const pdfBuffer = await makeValidPdf("Document de A");
    const uploadResponse = await studentA.page.request.post(`${BASE_URL}/api/v1/documents`, {
      multipart: {
        file: { name: "a-doc.pdf", mimeType: "application/pdf", buffer: pdfBuffer },
        confidentiality: "INTERNAL",
      },
    });
    expect(uploadResponse.status()).toBe(201);
    const uploadBody = await uploadResponse.json();
    const documentId: string = uploadBody.data.id;

    await studentA.context.close();

    const studentB = await newIsolatedSession(browser);
    await registerAndLogin(studentB.page, "STUDENT", "docsec-b");

    const crossLinkResponse = await studentB.page.request.post(`${BASE_URL}/api/v1/documents/${documentId}/download-link`);
    expect([403, 404]).toContain(crossLinkResponse.status());
    expect(crossLinkResponse.status()).not.toBe(200);

    await studentB.context.close();
  });
});
