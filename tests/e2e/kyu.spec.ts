import { test, expect, type Page, type Browser } from "@playwright/test";
import { makeTestUser, registerViaUi, nextRegistrationStep, fillLoginForm, loginViaUi } from "../support/auth";
import { BASE_URL } from "../support/context";
import { makeValidPdf } from "../support/pdf";
import { createArbitrageAccounts, sessionFor } from "../support/arbitrage-accounts";
import { cookieConsentStorageState } from "../support/cookie-consent";
import {
  addSession,
  createAgents,
  createPendingApplicant,
  createSubmittedDossier,
  emailVerificationToken,
  forceComplementRequested,
  freshTotp,
  launchWithCamera,
  openAgentSpace,
  type Applicant,
} from "../support/kyu";

/**
 * Criteres d'acceptation du KYU (spec §13) verifiables dans un navigateur.
 * Camera simulee par Chromium (`--use-file-for-fake-video-capture`, mires
 * generees par ffmpeg dans tests/support/global-setup.ts) ; cle de securite
 * des agents par authentificateur WebAuthn virtuel (CDP).
 */

async function applicantPage(browser: Browser, applicant: Applicant, path = "/kyu"): Promise<Page> {
  const context = await browser.newContext({ baseURL: BASE_URL, storageState: cookieConsentStorageState(BASE_URL) });
  await addSession(context, applicant);
  const page = await context.newPage();
  await page.goto(path);
  return page;
}

async function takePhoto(page: Page, slotTestId: string) {
  const slot = page.getByTestId(slotTestId);
  await slot.getByRole("button", { name: /Prendre en photo|Reprendre la capture/ }).click();
  await slot.getByRole("button", { name: "Activer la caméra" }).click();
  await slot.getByRole("button", { name: "Prendre la photo" }).click({ timeout: 15_000 });
  return slot;
}

async function acceptPhoto(page: Page, slotTestId: string) {
  const slot = await takePhoto(page, slotTestId);
  await slot.getByRole("button", { name: "Utiliser cette photo" }).click();
  await expect(slot.getByText("Enregistrée", { exact: true })).toBeVisible({ timeout: 30_000 });
}

async function recordVideo(page: Page): Promise<string> {
  const video = page.getByTestId("presence-video");
  const challenge = page.waitForResponse((r) => r.url().includes("/kyu/demandeur/video/defi") && r.status() === 201);
  const button = video.getByRole("button", { name: /Activer la caméra frontale|Recommencer \(nouveau geste\)/ });
  await button.click();
  const challengeId = ((await (await challenge).json()) as { data: { challengeId: string } }).data.challengeId;
  // KYU-VID-01 : le geste est affiche AVANT le demarrage de l'enregistrement.
  await expect(video.getByTestId("gesture")).toBeVisible();
  await expect(video).toHaveAttribute("data-state", "ready");
  await video.getByRole("button", { name: /Démarrer l'enregistrement/ }).click();
  await expect(video).toHaveAttribute("data-state", "recording");
  // KYU-VID-02 : arret automatique, sans action de l'utilisateur.
  await expect(video).toHaveAttribute("data-state", "review", { timeout: 10_000 });
  return challengeId;
}

test.describe("KYU — inscription et accès", () => {
  test("e-mail jetable refusé à la saisie ; sans confirmation de l'e-mail, ni connexion ni étape 2", async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto("/inscription");
    await nextRegistrationStep(page); // profil « Étudiant » par defaut
    await page.locator("#email").fill("quelquun@mailinator.com");
    await page.locator("#phone").click();
    await expect(page.getByText("Les adresses e-mail jetables ne sont pas acceptées")).toBeVisible();
    await page.locator("#phone").fill("+243812345678");
    // L'adresse jetable bloque le passage a l'etape suivante : ni mot de passe, ni creation de compte.
    await nextRegistrationStep(page);
    await expect(page.getByText("Les adresses e-mail jetables ne sont pas acceptées")).toBeVisible();
    await expect(page.locator("#password")).toBeHidden();
    await expect(page.getByRole("button", { name: "Créer mon compte" })).toHaveCount(0);
    // Controle a la saisie par la liste locale du serveur (sous-domaines compris).
    const check = await page.request.get("/api/v1/kyu/verification-email?email=x@sub.yopmail.com");
    expect((await check.json()).data.disposable).toBe(true);

    const user = makeTestUser("STUDENT", "kyu-nonconfirme");
    await registerViaUi(page, user);
    await fillLoginForm(page, user.email, user.password);
    await expect(page.getByText("Adresse e-mail non confirmée")).toBeVisible({ timeout: 10_000 });
    // Courriel non branché : pas de renvoi de lien, le recours est le Programme.
    await expect(page.getByRole("link", { name: "Contacter l'équipe du Programme" })).toBeVisible();
    await expect(page).toHaveURL(/\/connexion/);
    // Sans session, l'etape 2 est inaccessible.
    const step2 = await page.request.patch("/api/v1/kyu/demandeur/identite", { data: { lastName: "Test" } });
    expect(step2.status()).toBe(401);
  });

  test("compte en attente : seul le parcours KYU est accessible ; sans TOTP, pas au-delà de l'étape 1", async ({ browser }) => {
    const applicant = createPendingApplicant({ phoneVerified: true, totp: false });
    const page = await applicantPage(browser, applicant, "/etudiant");
    await expect(page).toHaveURL(/\/kyu(\?|$)/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Mon dossier de vérification" })).toBeVisible();
    for (const n of [2, 3, 4, 5, 6, 7]) await expect(page.getByTestId(`step-${n}`)).toBeDisabled();
    await expect(page.getByText("Activer une application d'authentification")).toBeVisible();

    const locked = await page.request.patch("/api/v1/kyu/demandeur/identite", { data: { lastName: "Mbuyi" } });
    expect(locked.status()).toBe(409);
    const body = await locked.json();
    expect(body.error.code).toBe("KYU_STEP_LOCKED");
    expect(body.error.details.missing).toContain("TOTP");

    const other = await page.request.get("/api/v1/candidatures");
    expect(other.status()).toBe(403);
    expect((await other.json()).error.code).toBe("KYU_PENDING");

    for (const path of ["/etudiant/candidatures", "/admin", "/tableau-de-bord/pme"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/kyu(\?|$)|\/connexion/, { timeout: 15_000 });
      expect(new URL(page.url()).pathname).not.toBe(path);
    }
    await page.goto("/kyu/statut");
    await expect(page.getByTestId("kyu-status")).toContainText("Dossier en cours de saisie");
    await page.context().close();
  });
});

test.describe("KYU — capture sur l'appareil", () => {
  test("pas de galerie : aucun sélecteur de fichier pour la pièce, la carte d'étudiant et la vidéo ; photo floue refusée", async () => {
    test.setTimeout(120_000);
    const applicant = createPendingApplicant({ phoneVerified: true, totp: true });
    const browser = await launchWithCamera("blurred");
    try {
      const page = await applicantPage(browser, applicant, "/kyu?etape=3");
      await expect(page.getByTestId("step-panel-3")).toBeVisible();
      await expect(page.locator("input[type=file]")).toHaveCount(0);
      await expect(page.locator("[capture]")).toHaveCount(0);
      const slot = await takePhoto(page, "piece-ID_FRONT-1");
      const rejected = slot.getByTestId("quality-rejected");
      await expect(rejected).toBeVisible();
      await expect(rejected).toContainText("Image floue");
      await expect(slot.getByRole("button", { name: "Utiliser cette photo" })).toHaveCount(0);
      // Reprises illimitees : le bouton reste disponible.
      await expect(slot.getByRole("button", { name: "Prendre la photo" })).toBeEnabled();

      await page.getByTestId("step-4").click();
      await expect(page.getByTestId("presence-video")).toBeVisible();
      await expect(page.locator("input[type=file]")).toHaveCount(0);

      await page.getByTestId("step-6").click();
      const cards = page.getByTestId("student-card-section");
      await expect(cards).toBeVisible();
      await expect(cards.locator("input[type=file]")).toHaveCount(0);
      // Attestation et releves : le PDF est admis (spec §6), seulement eux.
      await expect(page.locator("input[type=file]")).toHaveCount(1);
      await expect(page.locator("input[type=file]")).toHaveAttribute("accept", "application/pdf");
    } finally {
      await browser.close();
    }
  });

  test("photo trop sombre refusée sur l'appareil avec un message d'aide", async () => {
    const applicant = createPendingApplicant({ phoneVerified: true, totp: true });
    const browser = await launchWithCamera("dark");
    try {
      const page = await applicantPage(browser, applicant, "/kyu?etape=3");
      const slot = await takePhoto(page, "piece-ID_BACK-1");
      await expect(slot.getByTestId("quality-rejected")).toContainText("Image trop sombre");
      await expect(slot.getByTestId("quality-rejected")).toContainText("bien éclairée");
    } finally {
      await browser.close();
    }
  });

  test("vidéo : arrêt seul à 5 s, sans piste audio, nouveau geste à chaque tentative", async () => {
    test.setTimeout(120_000);
    const applicant = createPendingApplicant({ phoneVerified: true, totp: true });
    const browser = await launchWithCamera("sharp");
    try {
      const page = await applicantPage(browser, applicant, "/kyu?etape=4");
      const video = page.getByTestId("presence-video");
      const first = await recordVideo(page);
      const duration = Number(await video.getAttribute("data-duration-ms"));
      expect(duration).toBeGreaterThanOrEqual(4500);
      expect(duration).toBeLessThanOrEqual(6500);
      await expect(video).toHaveAttribute("data-audio-tracks", "0");

      const second = await recordVideo(page);
      expect(second).not.toBe(first);
      await video.getByRole("button", { name: "Valider cette vidéo" }).click();
      await expect(page.getByTestId("piece-VIDEO-1").getByText("Enregistrée", { exact: true })).toBeVisible({ timeout: 30_000 });
      // Le serveur a bien recu une video sans audio, liee au dernier geste tire.
      const dossier = await (await page.request.get("/api/v1/kyu/demandeur/dossier")).json();
      const piece = dossier.data.pieces.find((p: { kind: string }) => p.kind === "VIDEO");
      expect(piece.gestureLabel).toBeTruthy();
    } finally {
      await browser.close();
    }
  });
});

test.describe("KYU — parcours complet", () => {
  test("inscription, confirmation, connexion, étapes 1 à 7 et soumission (code OTP de démonstration)", async () => {
    test.setTimeout(420_000);
    const browser = await launchWithCamera("sharp");
    try {
      const context = await browser.newContext({ baseURL: BASE_URL, storageState: cookieConsentStorageState(BASE_URL) });
      const page = await context.newPage();
      const user = makeTestUser("STUDENT", "kyu-parcours");
      await registerViaUi(page, user);
      await page.goto(`/verifier-email/${emailVerificationToken(user.email)}`);
      await expect(page.getByRole("heading", { name: "Email vérifié" })).toBeVisible();
      await loginViaUi(page, user.email, user.password, "/kyu");

      // Etape 1 : telephone (OTP SMS, code renvoye en mode demonstration) puis TOTP.
      await page.getByRole("button", { name: "Recevoir le code" }).click();
      await expect(page.getByTestId("demo-otp")).toContainText("Mode démonstration");
      const otp = (await page.getByTestId("demo-otp-code").innerText()).trim();
      await page.locator("#kyu-otp").fill(otp);
      await page.getByRole("button", { name: "Vérifier le code" }).click();
      await page.getByRole("button", { name: "Configurer l'application" }).click();
      const secret = (await page.getByTestId("totp-secret").innerText()).trim();
      const used = new Set<string>();
      await page.locator("#kyu-totp").fill(await freshTotp(secret, used));
      await page.getByRole("button", { name: "Activer", exact: true }).click();
      // Etape 1 terminee : le parcours passe de lui-meme a l'etape suivante.
      await expect(page.getByTestId("step-1")).toHaveAttribute("data-complete", "true", { timeout: 15_000 });
      await expect(page.getByTestId("step-2")).toBeEnabled();

      // Etape 2 : identite saisie a la main.
      await page.getByTestId("step-2").click();
      await page.locator("#lastName").fill("Mbuyi");
      await page.locator("#firstNames").fill("Esther");
      await page.locator("#sex").selectOption("F");
      await page.locator("#birthDate").fill("2001-05-14");
      await page.locator("#birthPlace").fill("Kinshasa");
      await page.locator("#residence-province").selectOption({ label: "Kinshasa" });
      await page.locator("#residence-city").selectOption({ label: "Kinshasa (ville)" });
      await page.locator("#residence-commune").selectOption({ label: "Gombe" });
      await page.locator("#address").fill("12 avenue de la Justice, Gombe");
      await page.locator("#idType").selectOption("VOTER_CARD");
      await page.locator("#idNumber").fill(`E2E ${Date.now().toString().slice(-9)}`);
      await page.locator("#idIssueDate").fill("2019-03-01");
      await page.locator("#idIssuingAuthority").fill("CENI");
      await page.locator("#idIssuePlace").fill("Kinshasa");
      await page.getByRole("button", { name: "Enregistrer" }).click();
      await expect(page.getByTestId("step-2")).toHaveAttribute("data-complete", "true", { timeout: 15_000 });

      // Etape 3 : recto / verso par la camera. « Suivant » ne passe que si le serveur dit l'etape 2 complete.
      await page.getByRole("button", { name: "Suivant" }).click();
      await expect(page.getByTestId("step-panel-3")).toBeVisible();
      await acceptPhoto(page, "piece-ID_FRONT-1");
      await acceptPhoto(page, "piece-ID_BACK-1");
      await expect(page.getByTestId("step-3")).toHaveAttribute("data-complete", "true", { timeout: 15_000 });

      // Etape 4 : video de presence.
      await page.getByTestId("step-4").click();
      await recordVideo(page);
      await page.getByRole("button", { name: "Valider cette vidéo" }).click();
      await expect(page.getByTestId("step-4")).toHaveAttribute("data-complete", "true", { timeout: 30_000 });

      // Etape 5 : universite du referentiel et parcours.
      await page.getByTestId("step-5").click();
      await page.locator("#university-search").fill("Kinshasa");
      await page.getByRole("button", { name: "Rechercher" }).click();
      await page.getByTestId("university-results").getByRole("button", { name: "Choisir" }).first().click();
      await page.locator("#faculty").fill("Polytechnique");
      await page.locator("#department").fill("Génie informatique");
      await page.locator("#level").selectOption("L3");
      await page.locator("#studentNumber").fill(`MAT-${Date.now().toString().slice(-6)}`);
      await page.getByRole("button", { name: "Enregistrer" }).click();
      await expect(page.getByTestId("step-5")).toHaveAttribute("data-complete", "true", { timeout: 15_000 });

      // Etape 6 : carte (camera), attestation et releves (PDF admis).
      await page.getByRole("button", { name: "Suivant" }).click();
      await expect(page.getByTestId("step-panel-6")).toBeVisible();
      await acceptPhoto(page, "piece-STUDENT_CARD_FRONT-1");
      await acceptPhoto(page, "piece-STUDENT_CARD_BACK-1");
      const pdf = await makeValidPdf("Attestation de fréquentation");
      await page.locator("#pdf-ATTESTATION-1").setInputFiles({ name: "attestation.pdf", mimeType: "application/pdf", buffer: pdf });
      await expect(page.getByTestId("piece-ATTESTATION-1").getByText("Enregistrée", { exact: true })).toBeVisible({ timeout: 30_000 });
      for (const slot of [1, 2]) {
        await page.locator(`#pdf-TRANSCRIPT-${slot}`).setInputFiles({ name: `releve-${slot}.pdf`, mimeType: "application/pdf", buffer: await makeValidPdf(`Relevé ${slot}`) });
        await expect(page.getByTestId(`piece-TRANSCRIPT-${slot}`).getByText("Enregistrée", { exact: true })).toBeVisible({ timeout: 30_000 });
      }
      await expect(page.getByTestId("step-6")).toHaveAttribute("data-complete", "true", { timeout: 15_000 });

      // Etape 7 : recapitulatif, declaration, TOTP, soumission.
      await page.getByTestId("step-7").click();
      await expect(page.getByTestId("dossier-summary")).toContainText("Mbuyi");
      await expect(page.getByTestId("dossier-summary").getByRole("img").first()).toBeVisible();
      await expect(page.getByTestId("declaration-text")).not.toBeEmpty();
      await page.locator("#kyu-declaration").check();
      await page.locator("#kyu-submit-totp").fill(await freshTotp(secret, used));
      await page.getByRole("button", { name: "Soumettre mon dossier" }).click();
      // Action irreversible : modale de confirmation avant l'envoi.
      const confirm = page.getByRole("dialog", { name: "Soumettre votre dossier ?" });
      await expect(confirm).toBeVisible();
      await confirm.getByRole("button", { name: "Confirmer la soumission" }).click();
      await expect(page).toHaveURL(/\/kyu\/statut/, { timeout: 20_000 });
      await expect(page.getByTestId("kyu-status")).toContainText("Dossier soumis, en cours de traitement");
      // Lecture seule : plus de modification possible.
      const locked = await page.request.patch("/api/v1/kyu/demandeur/identite", { data: { lastName: "Autre" } });
      expect(locked.status()).toBe(409);
      await context.close();
    } finally {
      await browser.close();
    }
  });
});

test.describe("KYU — complément demandé", () => {
  test("seules les pièces demandées redeviennent modifiables, avec la date limite", async ({ browser }) => {
    const applicant = createSubmittedDossier("kyu-complement");
    forceComplementRequested(applicant.dossierId, ["ID_FRONT"]);
    const page = await applicantPage(browser, applicant, "/kyu");
    const banner = page.getByTestId("complement-banner");
    await expect(banner).toContainText("Complément demandé");
    await expect(banner).toContainText("Pièce d'identité (recto)");
    await expect(page.getByTestId("piece-ID_FRONT-1")).toBeVisible();
    await expect(page.getByTestId("piece-ID_BACK-1")).toHaveCount(0);
    await expect(page.getByTestId("piece-VIDEO-1")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Envoyer le complément" })).toBeVisible();
    // Le serveur refuse toute autre piece (KYU-REV-09).
    const other = await page.request.post("/api/v1/kyu/demandeur/televersements", {
      data: { kind: "ID_BACK", sizeBytes: 10, sha256: "0".repeat(64), mimeType: "image/jpeg" },
    });
    expect(other.status()).toBe(409);
    await page.goto("/kyu/statut");
    await expect(page.getByTestId("kyu-status")).toContainText("Complément demandé");
    await page.context().close();
  });
});

test.describe("KYU — revue humaine", () => {
  test("le vérificateur prend le dossier, remplit la grille, ne décide pas avant ; le rejet n'est effectif qu'après contre-validation", async ({ browser }) => {
    test.setTimeout(300_000);
    const applicant = createSubmittedDossier();
    const [supervisor, verifier] = createAgents([
      { role: "KYU_SUPERVISOR", name: "Superviseur E2E" },
      { role: "KYU_VERIFIER", name: "Verificateur E2E" },
    ]);

    // Le superviseur reaffecte le dossier de test au verificateur (la file contient d'autres dossiers).
    const sup = await openAgentSpace(browser, supervisor!);
    await sup.page.goto(`/kyu-revue/dossiers/${applicant.dossierId}`);
    await sup.page.getByTestId("reassign").getByRole("button", { name: "Réaffecter" }).click();
    const reassign = sup.page.getByRole("dialog", { name: "Réaffecter le dossier" });
    await reassign.locator("#reassign-agent").selectOption({ label: `${verifier!.fullName} (vérificateur)` });
    await reassign.getByRole("button", { name: "Réaffecter le dossier" }).click();
    await expect(sup.page.getByTestId("dossier-status")).toHaveText("En revue", { timeout: 15_000 });

    // Verificateur : cle de securite, file, dossier verrouille a son nom.
    const ver = await openAgentSpace(browser, verifier!);
    const p = ver.page;
    await expect(p.getByTestId("queue-counters")).toBeVisible();
    await p.getByRole("link", { name: "Reprendre le dossier en cours" }).click();
    await expect(p.getByTestId("review-dossier")).toBeVisible();
    await expect(p.getByText(`Dossier ${applicant.reference}`)).toBeVisible();
    await expect(p.getByTestId("lock-countdown")).toBeVisible();

    // Pieces filigranees en blob:, sans telechargement ni menu contextuel ; video avec filigrane (REV-05).
    const image = p.getByTestId("protected-image").first();
    await expect(image).toBeVisible({ timeout: 20_000 });
    expect(await image.getAttribute("src")).toMatch(/^blob:/);
    await expect(p.locator("a[download]")).toHaveCount(0);
    const prevented = await image.evaluate((el) => {
      const ev = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    expect(prevented).toBe(true);
    await expect(p.getByTestId("video-watermark")).toContainText(verifier!.fullName);
    await expect(p.getByTestId("requested-gesture")).not.toHaveText("-");

    // Pas de decision avant une grille complete (KYU-REV-06).
    await expect(p.getByTestId("decision-blocked")).toBeVisible();
    await expect(p.getByRole("button", { name: "Proposer un rejet" })).toBeDisabled();
    const early = await p.request.post(`/api/v1/kyu/revue/dossiers/${applicant.dossierId}/decision`, { data: { decision: "VALIDATE" } });
    expect(early.status()).toBe(409);
    expect((await early.json()).error.code).toBe("KYU_GRID_INCOMPLETE");

    // Alertes eventuelles examinees (G8).
    const alerts = p.getByTestId("alert");
    for (let i = 0; i < (await alerts.count()); i++) {
      const alert = alerts.nth(i);
      await alert.getByRole("button", { name: "Maintenir l'alerte" }).click();
      const examen = p.getByRole("dialog", { name: "Maintenir l'alerte" });
      // Motif obligatoire : 10 caracteres au moins.
      await examen.getByLabel("Commentaire d'examen de l'alerte").fill("Court");
      await examen.getByRole("button", { name: "Enregistrer le maintien" }).click();
      await expect(examen.getByText("au moins 10 caractères")).toBeVisible();
      await examen.getByLabel("Commentaire d'examen de l'alerte").fill("Examinée lors du test de bout en bout.");
      await examen.getByRole("button", { name: "Enregistrer le maintien" }).click();
      await expect(alert.getByText("Maintenue")).toBeVisible({ timeout: 10_000 });
    }

    // Grille : un Non conforme exige un commentaire.
    for (const point of ["G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8"]) {
      await p.getByTestId(`grid-${point}`).getByRole("button", { name: `Renseigner ${point}` }).click();
      // La grille se renseigne en modale (portail : hors de la carte du point).
      const entry = p.getByRole("dialog", { name: new RegExp(`^Grille ${point}`) });
      if (point === "G2") {
        await entry.getByLabel("Non conforme").check();
        await expect(entry.getByRole("button", { name: `Enregistrer ${point}` })).toBeDisabled();
        await entry.getByRole("textbox").fill("Numéro de pièce illisible sur la photo du recto.");
      } else {
        await entry.getByLabel("Conforme", { exact: true }).check();
      }
      await entry.getByRole("button", { name: `Enregistrer ${point}` }).click();
      await expect(p.getByTestId(`grid-${point}`)).toHaveAttribute("data-verdict", point === "G2" ? "NON_CONFORME" : "CONFORME", { timeout: 10_000 });
    }
    await expect(p.getByTestId("decision-blocked")).toHaveCount(0);
    await expect(p.getByRole("button", { name: /Proposer la validation|Valider le dossier/ })).toBeDisabled();

    // Proposition de rejet : motif code + commentaire.
    await p.getByRole("button", { name: "Proposer un rejet" }).click();
    const rejet = p.getByRole("dialog", { name: "Proposer le rejet du dossier" });
    // Sans motif code ni commentaire de 10 caracteres, rien n'est envoye.
    await rejet.getByRole("button", { name: "Proposer le rejet" }).click();
    await expect(rejet.getByText("Choisissez le motif interne du rejet.")).toBeVisible();
    await p.locator("#reject-reason").selectOption("INVALID_DOCUMENT");
    await p.getByLabel("Commentaire du rejet").fill("Pièce d'identité illisible, numéro non vérifiable.");
    await rejet.getByRole("button", { name: "Proposer le rejet" }).click();
    await expect(p).toHaveURL(/\/kyu-revue$/, { timeout: 15_000 });

    // Le demandeur ne voit toujours que « soumis » : le rejet n'est pas effectif.
    const appCtx = await browser.newContext({ baseURL: BASE_URL, storageState: cookieConsentStorageState(BASE_URL) });
    await addSession(appCtx, applicant);
    const appPage = await appCtx.newPage();
    await appPage.goto("/kyu/statut");
    await expect(appPage.getByTestId("kyu-status")).toContainText("Dossier soumis, en cours de traitement");

    // Contre-validation par un superviseur different de l'instructeur.
    await sup.page.goto("/kyu-revue/supervision");
    const row = sup.page.getByTestId("counter-validation-list").getByRole("row", { name: new RegExp(applicant.reference) });
    await row.getByRole("link", { name: "Ouvrir" }).click();
    await expect(sup.page.getByTestId("counter-validation")).toContainText("Rejet");
    await expect(sup.page.getByTestId("same-agent")).toHaveCount(0);
    await sup.page.getByTestId("counter-validation").getByRole("button", { name: "Confirmer" }).click();
    const contre = sup.page.getByRole("dialog", { name: "Confirmer la décision proposée" });
    await contre.getByLabel("Commentaire de contre-validation").fill("Rejet confirmé après relecture du dossier.");
    await contre.getByRole("button", { name: "Confirmer la décision" }).click();
    await expect(sup.page.getByTestId("dossier-status")).toHaveText("Rejeté", { timeout: 15_000 });

    // Message generique, sans motif ; recours possible.
    await appPage.reload();
    await expect(appPage.getByTestId("kyu-status")).toContainText("Votre dossier n'a pas pu être validé.");
    await expect(appPage.getByText("Pièce invalide")).toHaveCount(0);
    await expect(appPage.getByText("illisible")).toHaveCount(0);
    await expect(appPage.getByRole("heading", { name: "Déposer un recours" })).toBeVisible();

    await Promise.all([sup.context.close(), ver.context.close(), appCtx.close()]);
  });

  test("agent non approuvé : en attente ; administrateur : ni pièce, ni décision", async ({ browser }) => {
    test.setTimeout(120_000);
    const applicant = createSubmittedDossier("kyu-admin");
    const [pending] = createAgents([{ role: "KYU_VERIFIER", name: "Agent en attente", approved: false }]);
    const ctx = await browser.newContext({ baseURL: BASE_URL, storageState: cookieConsentStorageState(BASE_URL) });
    await addSession(ctx, pending!);
    const pendingPage = await ctx.newPage();
    await pendingPage.goto("/kyu-revue");
    await expect(pendingPage.getByTestId("agent-not-approved")).toBeVisible();
    await ctx.close();

    const [admin] = createArbitrageAccounts(["ADMIN"], "kyu-admin");
    const { context, page } = await sessionFor(browser, admin!);
    // Audit F2 : la garde des espaces redirige l'administrateur avant tout rendu de l'espace des agents.
    await page.goto("/kyu-revue");
    await expect(page).not.toHaveURL(/\/kyu-revue/);
    // Refus des le controle du role (FORBIDDEN), et KYU_ACCESS_DENIED meme si un role KYU lui etait ajoute.
    const detail = await page.request.get(`/api/v1/kyu/revue/dossiers/${applicant.dossierId}`);
    expect(detail.status()).toBe(403);
    expect(["FORBIDDEN", "KYU_ACCESS_DENIED"]).toContain((await detail.json()).error.code);
    const decision = await page.request.post(`/api/v1/kyu/revue/dossiers/${applicant.dossierId}/decision`, { data: { decision: "VALIDATE" } });
    expect(decision.status()).toBe(403);

    for (const path of ["/admin/kyu", "/admin/kyu/agents", "/admin/kyu/universites", "/admin/kyu/tableau-de-bord"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Vérification KYU des étudiants" })).toBeVisible();
      await expect(page.getByTestId("protected-image")).toHaveCount(0);
      await expect(page.getByRole("button", { name: /Valider|Rejeter|Confirmer/ })).toHaveCount(0);
    }
    await expect(page.getByTestId("sla-dashboard")).toBeVisible();
    await context.close();
  });
});
