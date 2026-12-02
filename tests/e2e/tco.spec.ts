import { test, expect } from "@playwright/test";
import { createArbitrageAccounts, sessionFor } from "../support/arbitrage-accounts";
import { newIsolatedSession } from "../support/context";
import { createValidatedStudent } from "../support/kyu";
import { createDossier, fr, readDossier, saveVersion, sessionForEmail, submitDossier } from "../support/tco";

/**
 * Calculateurs TCO (docs/tco/moteur-tco.md) : le front rend le formulaire du serveur et affiche
 * les resultats calcules par le moteur Python. Les montants attendus sont ceux des exemples des
 * prototypes fournis par le Programme (fixtures dorees du backend).
 */

const DO_BASE = "/tableau-de-bord/donneur-ordre/tco";
const PME_BASE = "/tableau-de-bord/pme/tco";

test("donneur d'ordre : versions, historique, exports, signature, correction du Jury, acceptation et vérification publique", async ({ browser }) => {
  test.setTimeout(240_000);
  const [principal, jury] = createArbitrageAccounts(["PRINCIPAL", "JURY"], "tco");
  const owner = await sessionFor(browser, principal!);
  const page = owner.page;
  const title = `Pompes de process E2E ${Date.now()}`;

  // Dossier Equipement, exemple du prototype : l'atelier local l'emporte a 1 041 361 USD.
  const id = await createDossier(page, DO_BASE, title, "Équipement");
  await expect(page.getByTestId("tco-version-number")).toHaveText("Aucune version enregistrée");
  await page.getByRole("button", { name: "Charger l'exemple" }).click();
  await expect(page.getByTestId("tco-verdict").first()).toContainText(fr("Atelier A présente le coût complet le plus bas sur 7 ans : 1 041 361 USD"));
  await expect(page.getByTestId("tco-dirty")).toBeVisible();
  await saveVersion(page, 1, "Exemple du calculateur");

  // Une modification = une nouvelle version ; l'historique garde l'ancienne valeur.
  const arret = page.getByLabel("Coût d'une heure d'arrêt", { exact: true });
  await expect(arret).toHaveValue("800");
  await arret.fill("1200");
  await expect(page.getByTestId("tco-dirty")).toBeVisible();
  await expect(page.getByTestId("tco-live-params-version")).toBeVisible();
  await saveVersion(page, 2);
  await page.getByRole("tab", { name: "Historique" }).click();
  const change = page.getByTestId("tco-history").getByRole("row").filter({ hasText: "Coût d'une heure d'arrêt" });
  await expect(change).toContainText("800");
  await expect(change).toContainText(fr("→ 1 200"));
  await expect(change).toContainText("v2");
  await page.getByRole("tab", { name: "Hypothèses et résultats" }).click();

  // Exports CSV et PDF de la version 2 (pieces jointes) ; le CSV porte l'empreinte.
  const v2 = await readDossier(page, id);
  expect(v2.latestVersion?.number).toBe(2);
  const fingerprint2 = v2.latestVersion!.fingerprint;
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Exporter la version 2 en CSV" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.csv$/);
  const csv = await page.request.get(`/api/v1/tco/dossiers/${id}/versions/2/export.csv`);
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const csvText = await csv.text();
  expect(csvText.length).toBeGreaterThan(500);
  expect(csvText).toContain(fingerprint2);
  const pdf = await page.request.get(`/api/v1/tco/dossiers/${id}/versions/2/export.pdf`);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  const pdfBody = await pdf.body();
  expect(pdfBody.length).toBeGreaterThan(10_000);
  expect(pdfBody.subarray(0, 4).toString()).toBe("%PDF");

  // Signature et soumission : le dossier est fige.
  await submitDossier(page, /^E2E PRINCIPAL \d+$/);
  await expect(page.getByRole("button", { name: "Enregistrer une version" })).toHaveCount(0);

  // Jury Special : commentaire sur un champ, puis demande de correction motivee.
  const reviewer = await sessionFor(browser, jury!);
  await reviewer.page.goto("/jury/dossiers");
  await reviewer.page.getByRole("link", { name: title }).click();
  await reviewer.page.waitForURL(new RegExp(`/jury/dossiers/${id}$`));
  await expect(reviewer.page.getByTestId("tco-status")).toHaveText("Soumis au Jury Spécial");
  // Le Jury lit les resultats enregistres avec la version soumise (cout d'arret 1 200 USD/h).
  await expect(reviewer.page.getByTestId("tco-verdict").first()).toContainText(fr("1 138 498"));
  await reviewer.page.getByRole("tab", { name: "Échanges" }).click();
  await reviewer.page.getByRole("button", { name: "Ajouter un commentaire" }).click();
  await reviewer.page.getByLabel("Votre commentaire").fill("Le coût horaire d'arrêt a doublé entre les versions 1 et 2 : sur quelle base ?");
  await reviewer.page.getByLabel("Hypothèse concernée (facultatif)").selectOption("hypotheses.settings.arret");
  await reviewer.page.getByRole("button", { name: "Publier le commentaire" }).click();
  await expect(reviewer.page.getByTestId("tco-comments")).toContainText("À propos de : Coût d'une heure d'arrêt");
  await reviewer.page.getByRole("button", { name: "Demander une correction" }).click();
  const decision = reviewer.page.getByLabel("Motif ou observations");
  const send = reviewer.page.getByRole("button", { name: "Envoyer la demande de correction" });
  await decision.fill("Incomplet");
  await expect(send).toBeDisabled();
  await decision.fill("Justifiez le coût d'une heure d'arrêt par les données de production de l'usine.");
  await send.click();
  await expect(reviewer.page.getByTestId("tco-status")).toHaveText("Correction demandée");

  // Le porteur voit la demande, corrige, enregistre la version 3 et soumet a nouveau.
  await page.reload();
  await expect(page.getByTestId("tco-status")).toHaveText("Correction demandée");
  await expect(page.getByTestId("tco-review-comment")).toContainText("données de production de l'usine");
  await page.getByRole("tab", { name: "Échanges" }).click();
  await expect(page.getByTestId("tco-comments")).toContainText("sur quelle base ?");
  await page.getByRole("tab", { name: "Hypothèses et résultats" }).click();
  await page.getByLabel("Coût d'une heure d'arrêt", { exact: true }).fill("900");
  await saveVersion(page, 3, "Coût d'arrêt issu du rapport de production 2026");
  await submitDossier(page);

  // Le Jury accepte ; la verification publique confirme la signature de la version 3.
  await reviewer.page.reload();
  await expect(reviewer.page.getByTestId("tco-status")).toHaveText("Soumis au Jury Spécial");
  await reviewer.page.getByRole("button", { name: "Accepter le dossier" }).click();
  await reviewer.page.getByRole("button", { name: "Confirmer l'acceptation" }).click();
  await expect(reviewer.page.getByTestId("tco-status")).toHaveText("Accepté");

  const final = await readDossier(page, id);
  expect(final.status).toBe("ACCEPTED");
  const visitor = await newIsolatedSession(browser);
  await visitor.page.goto(`/tco/verification/${final.latestVersion!.fingerprint}`);
  const result = visitor.page.getByTestId("tco-verification-result");
  await expect(result).toContainText("Version enregistrée et signée");
  await expect(result).toContainText("Version 3");
  await expect(result).toContainText("Accepté");
  await expect(visitor.page.getByTestId("tco-verification-signer")).toContainText(/E2E PRINCIPAL/);
  // L'empreinte d'une version anterieure non signee est reconnue, mais signalee comme non signee.
  await visitor.page.goto(`/tco/verification/${fingerprint2}`);
  await expect(visitor.page.getByTestId("tco-verification-result")).toContainText("Version 2");

  await Promise.all([owner.context.close(), reviewer.context.close(), visitor.context.close()]);
});

test("exemples des onglets MPME importatrice, intrant et service", async ({ browser }) => {
  test.setTimeout(180_000);
  const [sme] = createArbitrageAccounts(["SME"], "tco-pme");
  const { context, page } = await sessionFor(browser, sme!);
  const report = page.getByTestId("tco-report");

  await createDossier(page, PME_BASE, `Importatrice E2E ${Date.now()}`, "MPME importatrice");
  await page.getByRole("button", { name: "Charger l'exemple" }).click();
  for (const value of ["5 128", "4 900", "4 988"]) await expect(report).toContainText(fr(`${value} USD`));

  await createDossier(page, PME_BASE, `Intrant E2E ${Date.now()}`, "Intrant ou fourniture récurrente");
  await page.getByRole("button", { name: "Charger l'exemple" }).click();
  for (const value of ["3 804", "5 538"]) await expect(report).toContainText(fr(`${value} USD`));

  await createDossier(page, PME_BASE, `Service E2E ${Date.now()}`, "Service ou consultance");
  await page.getByRole("button", { name: "Charger l'exemple" }).click();
  for (const value of ["37 417", "132 066"]) await expect(report).toContainText(fr(`${value} USD`));
  // Saisie en CDF (taux BCC du seed de demonstration) : montants convertis, resultats inchanges, en USD.
  await page.getByLabel("Devise de saisie des montants").selectOption("CDF");
  await expect(page.getByTestId("tco-rate")).toContainText("CDF pour 1 USD, taux BCC du");
  await expect(page.getByLabel("Tarif journalier : Votre offre", { exact: true })).not.toHaveValue("550");
  await expect(page.getByTestId("tco-live-params-version")).toBeVisible();
  for (const value of ["37 417", "132 066"]) await expect(report).toContainText(fr(`${value} USD`));
  await context.close();
});

test("fiche de viabilité du chercheur : exemple « bien importé »", async ({ browser }) => {
  test.setTimeout(120_000);
  const [researcher] = createArbitrageAccounts(["RESEARCHER"], "tco-etu");
  const { context, page } = await sessionFor(browser, researcher!);
  await createDossier(page, "/chercheur/viabilite", `Viabilité E2E ${Date.now()}`);
  await page.getByRole("button", { name: /^Exemple : bien/ }).click();
  await expect(page.getByTestId("tco-report")).toContainText(fr("3 648 USD"));
  // Variante service : la section du prestataire etranger remplace celle des surcouts d'importation.
  await page.getByRole("button", { name: /^Exemple : service/ }).click();
  await expect(page.getByLabel("Honoraires du prestataire étranger", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Prix FOB de l'importé", { exact: true })).toHaveCount(0);
  await context.close();
});

test("paramètres de référence : une nouvelle version s'applique aux nouveaux calculs, pas aux versions enregistrées", async ({ browser }) => {
  test.setTimeout(180_000);
  const [principal, admin] = createArbitrageAccounts(["PRINCIPAL", "ADMIN"], "tco-params");
  const owner = await sessionFor(browser, principal!);
  const page = owner.page;
  const id = await createDossier(page, DO_BASE, `Paramètres E2E ${Date.now()}`, "Intrant ou fourniture récurrente");
  await page.getByRole("button", { name: "Charger l'exemple" }).click();
  await saveVersion(page, 1);
  const before = (await readDossier(page, id)).latestVersion!.paramsVersion;
  await expect(page.getByTestId("tco-params-version")).toHaveText(`Paramètres de référence v${before}`);

  // L'administration republie les memes valeurs (seule la note change) : aucun montant ne bouge.
  const adminSession = await sessionFor(browser, admin!);
  await adminSession.page.goto("/admin/tco/parametres");
  const active = adminSession.page.getByTestId("tco-active-params-version");
  await expect(active).toHaveText(/^v\d+$/);
  const current = Number((await active.textContent())!.slice(1));
  expect(current).toBeGreaterThanOrEqual(before);
  await adminSession.page.getByRole("button", { name: "Publier une nouvelle version" }).click();
  // Modale à étapes : surcoûts, risques locaux, valeurs de référence, puis motif.
  for (let step = 0; step < 3; step++) await adminSession.page.getByRole("button", { name: "Suivant" }).click();
  await adminSession.page.getByLabel("Motif de la nouvelle version (obligatoire)").fill("Recette E2E : republication à valeurs identiques");
  await adminSession.page.getByRole("button", { name: `Publier la version ${current + 1}` }).click();
  await expect(active).toHaveText(`v${current + 1}`);
  await expect(adminSession.page.getByTestId("tco-params-history")).toContainText("Aucune valeur modifiée par rapport à la version précédente.");

  // La version 1 garde sa version de parametres ; le calcul en direct utilise la nouvelle.
  await page.reload();
  await expect(page.getByTestId("tco-params-version")).toHaveText(`Paramètres de référence v${before}`);
  await page.getByLabel("Prix local rendu site", { exact: true }).fill("5100");
  await expect(page.getByTestId("tco-live-params-version")).toContainText(`paramètres de référence v${current + 1}`);
  await saveVersion(page, 2);
  await expect(page.getByTestId("tco-params-version")).toHaveText(`Paramètres de référence v${current + 1}`);
  await page.getByRole("tab", { name: /^Versions/ }).click();
  await page.getByRole("listitem").filter({ hasText: "Version 1" }).getByRole("button", { name: "Consulter" }).click();
  await expect(page.getByText(`Calculés à l'enregistrement de la version 1, paramètres de référence v${before}`)).toBeVisible();
  await Promise.all([owner.context.close(), adminSession.context.close()]);
});

test("un étudiant ou un chercheur n'ouvre pas le calculateur des donneurs d'ordre", async ({ browser }) => {
  test.setTimeout(120_000);
  const student = createValidatedStudent("tco-etu-refus");
  const studentSession = await sessionForEmail(browser, student.email);
  // Audit F2 : la garde des espaces redirige l'etudiant hors de l'espace donneur d'ordres avant tout rendu.
  await studentSession.page.goto(DO_BASE);
  await expect(studentSession.page).not.toHaveURL(new RegExp(DO_BASE));
  await expect(studentSession.page.getByRole("button", { name: "Nouveau dossier" })).toHaveCount(0);
  // L'API refuse aussi le calcul (403), quel que soit l'affichage.
  const calc = await studentSession.page.request.post("/api/v1/tco/calcul", {
    data: { tool: "DO", tab: "equip", hypotheses: {} },
  });
  expect(calc.status()).toBe(403);

  const [researcher] = createArbitrageAccounts(["RESEARCHER"], "tco-refus");
  const researcherSession = await sessionFor(browser, researcher!);
  await researcherSession.page.goto(`${DO_BASE}/00000000-0000-0000-0000-000000000000`);
  await expect(researcherSession.page).not.toHaveURL(new RegExp(DO_BASE));
  await Promise.all([studentSession.context.close(), researcherSession.context.close()]);
});

test("éditeur sur téléphone (375 px) : aucune barre de défilement horizontale, une offre à la fois", async ({ browser }) => {
  test.setTimeout(120_000);
  const [principal] = createArbitrageAccounts(["PRINCIPAL"], "tco-mobile");
  const { context, page } = await sessionFor(browser, principal!);
  await page.setViewportSize({ width: 375, height: 800 });
  await createDossier(page, DO_BASE, `Mobile E2E ${Date.now()}`, "Équipement");
  await page.getByRole("button", { name: "Charger l'exemple" }).click();
  await expect(page.getByTestId("tco-verdict").first()).toContainText(fr("1 041 361"));
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(await overflow()).toBeLessThanOrEqual(1);
  // Matrice des offres : un selecteur de colonne, une seule offre affichee.
  await expect(page.getByLabel("Prix d'achat : Offre 1", { exact: true })).toHaveValue("182000");
  await expect(page.getByLabel("Prix d'achat : Offre 2", { exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: "Offre 2" }).click();
  await expect(page.getByLabel("Prix d'achat : Offre 2", { exact: true })).toHaveValue("165000");
  expect(await overflow()).toBeLessThanOrEqual(1);

  // Connexion perdue : la saisie continue, les resultats attendent le retour du reseau.
  await context.setOffline(true);
  await page.getByLabel("Prix d'achat : Offre 2", { exact: true }).fill("150000");
  await expect(page.getByTestId("tco-calc-error")).toContainText("Hors connexion : vos saisies sont conservées sur cet appareil");
  await expect(page.getByTestId("tco-verdict").first()).toContainText(fr("1 041 361"));
  await context.setOffline(false);
  await expect(page.getByTestId("tco-calc-error")).toHaveCount(0);
  // Brouillon local : propose a la reouverture du dossier.
  await page.waitForTimeout(600);
  await page.reload();
  await page.getByRole("button", { name: "Restaurer ces saisies" }).click();
  await page.getByRole("tab", { name: "Offre 2" }).click();
  await expect(page.getByLabel("Prix d'achat : Offre 2", { exact: true })).toHaveValue("150000");
  await context.close();
});

test("concurrence optimiste : une version enregistrée ailleurs entre-temps est signalée (409)", async ({ browser }) => {
  test.setTimeout(120_000);
  const [principal] = createArbitrageAccounts(["PRINCIPAL"], "tco-409");
  const { context, page } = await sessionFor(browser, principal!);
  const id = await createDossier(page, DO_BASE, `Concurrence E2E ${Date.now()}`, "Service ou consultance");
  await page.getByRole("button", { name: "Charger l'exemple" }).click();
  await saveVersion(page, 1);

  // Un second onglet enregistre la version 2 pendant que le premier modifie encore la version 1.
  const other = await context.newPage();
  await other.goto(`${DO_BASE}/${id}`);
  await other.getByLabel("Coût d'une semaine d'attente", { exact: true }).fill("7000");
  await saveVersion(other, 2);

  await page.getByLabel("Coût d'une journée du personnel interne", { exact: true }).fill("250");
  await page.getByRole("button", { name: "Enregistrer une version" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer", exact: true }).click();
  const conflict = page.getByRole("dialog", { name: "Une version plus récente existe" });
  await expect(conflict).toContainText("La version 2 a été enregistrée entre-temps");
  await conflict.getByRole("button", { name: "Enregistrer mes saisies comme version 3" }).click();
  await expect(page.getByTestId("tco-version-number")).toHaveText("Version 3 sur 3");
  await context.close();
});
