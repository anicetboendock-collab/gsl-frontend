import { expect, test } from "@playwright/test";

/**
 * Agenda et événements (note GCL-SITE-2026-11-TRA, section 6, et message du client du 13 novembre 2026) :
 * cinq rendez-vous programmés, pages à adresse stable (QR codes des affiches), renommages, documents par code
 * (/ressources/<code>). Lecture seule : rejouable sans état.
 */

test("agenda : les cinq rendez-vous programmés, « à préciser », sans lancement sectoriel ni « Forum »", async ({ page }) => {
  await page.goto("/agenda");
  const upcoming = page.locator("#a-venir");
  for (const key of [
    "cap-contenu-local-2027",
    "elle-fournit-2027-kolwezi",
    "elle-fournit-2027-kinshasa",
    "conference-financement-participatif-recherche-sante-2028",
    "local-content-share-award-2028",
  ]) {
    await expect(upcoming.locator(`[data-agenda-event='${key}']`)).toHaveCount(1);
  }
  await expect(upcoming.locator("[data-agenda-event='cap-contenu-local-2027'] a")).toHaveAttribute("href", "/agenda/cap-contenu-local-2027");
  await expect(upcoming.locator("[data-agenda-event='elle-fournit-2027-kolwezi'] a")).toHaveAttribute("href", "/agenda/elle-fournit-2027#kolwezi");
  await expect(upcoming.locator("[data-agenda-event='elle-fournit-2027-kinshasa'] a")).toHaveAttribute("href", "/agenda/elle-fournit-2027#kinshasa");
  await expect(
    upcoming.locator("[data-agenda-event='conference-financement-participatif-recherche-sante-2028'] a"),
  ).toHaveAttribute("href", "/is-sante#conference-financement-participatif");
  await expect(upcoming.locator("[data-agenda-event='local-content-share-award-2028'] a")).toHaveAttribute(
    "href",
    "/agenda/local-content-share-award-2028",
  );
  await expect(upcoming).toContainText("Mardi 29 décembre 2026");
  await expect(upcoming).toContainText("Kinshasa (salle à préciser)");
  await expect(upcoming).toContainText("Février 2028 (jours à préciser)");
  await expect(upcoming).toContainText("Lubumbashi (salle à préciser)");

  const main = page.locator("main");
  // Renommages de « Nos rendez-vous ».
  await expect(main.getByRole("heading", { name: "Conférence Nationale du Financement Participatif de la Recherche en Santé", exact: true })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Local Content Share Award — Trophées du Contenu Local", exact: true })).toBeVisible();
  await expect(main).not.toContainText(/forum/i);
  await expect(main).not.toContainText("Local Content Awards");
  // Lancement sectoriel du 19 décembre 2026 non publié ; aucun « Point à valider », aucun TDR.
  await expect(main).not.toContainText("19 décembre 2026");
  await expect(main).not.toContainText(/point à valider/i);
  await expect(main.locator("a[href*='TDR_']")).toHaveCount(0);

  // Filtres : la ville et le public s'appliquent aussi aux rendez-vous programmés.
  await page.goto("/agenda?ville=Lubumbashi#a-venir");
  await expect(page.locator("#a-venir [data-agenda-event='cap-contenu-local-2027']")).toHaveCount(0);
  await expect(page.locator("#a-venir [data-agenda-event='conference-financement-participatif-recherche-sante-2028']")).toBeVisible();
});

test("page Elle Fournit 2027 : présentation, éditions, critères, affiches, candidature et documents", async ({ page, request }) => {
  await page.goto("/agenda/elle-fournit-2027");
  const main = page.locator("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Bootcamp Elle Fournit 2027");
  await expect(main).toContainText("Du 8 au 12 mars 2027 à Kolwezi");
  await expect(main).toContainText("(ARSP)");
  // L'ARMP ne s'affiche qu'après confirmation de sa participation (interrupteur fermé par défaut).
  await expect(main).not.toContainText("ARMP");
  await expect(page.locator("#kolwezi")).toContainText("Kolwezi, Lualaba (salle à préciser)");
  await expect(page.locator("#kinshasa")).toContainText("Du lundi 29 au mercredi 31 mars 2027");
  await expect(page.locator("#categories")).toContainText("A. Entreprises de femmes");
  await expect(page.locator("#selection")).toContainText("Capacité réelle à fournir");
  await expect(page.locator("#pieces")).toContainText("Quitus fiscal en cours de validité");
  await expect(page.locator("#calendrier")).toContainText("Vendredi 5 février 2027, 23 h 59");
  await expect(main).not.toContainText(/point à valider|nombre total de places|version de travail/i);
  await expect(main).not.toContainText("—");

  // Candidature : bouton pendant la période (20 novembre 2026 au 5 février 2027), sinon mention des dates.
  const state = await page.locator("[data-candidature]").first().getAttribute("data-candidature");
  const candidater = main.getByRole("link", { name: "Candidater" });
  if (state === "ouvert") await expect(candidater.first()).toHaveAttribute("href", "/candidatures/elle-fournit-2027");
  else await expect(candidater).toHaveCount(0);
  await expect(main.getByRole("link", { name: "Télécharger l'appel" }).first()).toHaveAttribute("href", "/ressources/GCL-EF-2027-AC");
  await expect(main.getByRole("link", { name: "Télécharger le modèle de formulaire" }).first()).toHaveAttribute(
    "href",
    "/ressources/GCL-EF-2027-FC",
  );

  // Affiches : PNG web affiché, PNG et PDF A3 téléchargeables.
  for (const poster of ["kolwezi", "kinshasa", "trilingue"]) {
    const figure = page.locator(`[data-poster='${poster}']`);
    const src = await figure.locator("img").getAttribute("src");
    expect((await request.get(src!)).status()).toBe(200);
    const pdf = await figure.getByRole("link", { name: /PDF/ }).getAttribute("href");
    expect((await request.get(pdf!)).status()).toBe(200);
  }
});

test("pages Cap Contenu Local 2027 et Trophées 2028 : inscriptions fermées, partenaires masqués", async ({ page }) => {
  await page.goto("/agenda/cap-contenu-local-2027");
  let main = page.locator("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Cap Contenu Local 2027");
  await expect(main).toContainText("Mardi 29 décembre 2026");
  await expect(main).toContainText("De 8 h 30 à 17 h 00");
  await expect(main).toContainText("Kinshasa (salle à préciser)");
  await expect(main).toContainText("réunit décideurs publics et entreprises.");
  // Noms de l'ARSP et de l'ARMP masqués tant que leur accord n'est pas reçu.
  await expect(main).not.toContainText(/ARSP|ARMP/);
  // Inscriptions fermées par défaut (aucun événement « Cap Contenu Local » publié dans l'administration).
  const open = await main.getByRole("link", { name: "S'inscrire" }).count();
  if (open === 0) await expect(main.locator("[data-inscription='fermee']")).toBeVisible();

  await page.goto("/agenda/local-content-share-award-2028");
  main = page.locator("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Local Content Share Award — Trophées du Contenu Local 2028");
  await expect(main).toContainText("30 juin 2028");
  await expect(main).toContainText("premier Index public des Licences Sociales d'Opérer");
  await expect(main.locator("[data-inscription='fermee']")).toBeVisible();
  await expect(main.getByRole("link", { name: "Index public des Licences Sociales d'Opérer" })).toHaveAttribute("href", "/index-lso");

  // Conférence santé : texte 6.2 sur IS-Santé, sans « Forum », sans inscription.
  await page.goto("/is-sante#conference-financement-participatif");
  const conference = page.locator("#conference-financement-participatif");
  await expect(conference.getByRole("heading", { level: 2 })).toHaveText(
    "Conférence Nationale du Financement Participatif de la Recherche en Santé",
  );
  await expect(conference).toContainText("Première édition en février 2028, à Lubumbashi.");
  await expect(conference).toContainText("Février 2028 (jours à préciser)");
  await expect(page.locator("main")).not.toContainText(/forum/i);
});

test("ressources par code : fichiers publiés, pages d'attente sans PDF, adresse canonique", async ({ page, request }) => {
  // Modèle de formulaire : PDF et Word publiés.
  await page.goto("/ressources/GCL-EF-2027-FC");
  let main = page.locator("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Modèle de formulaire Elle Fournit 2027");
  const files = main.locator("a[download]");
  await expect(files).toHaveCount(2);
  for (const href of await files.evaluateAll((els) => els.map((el) => el.getAttribute("href")!))) {
    expect((await request.get(href)).status(), href).toBe(200);
  }

  // Appel et guide du bien-être : version définitive attendue, aucun fichier.
  for (const code of ["GCL-EF-2027-AC", "GCL-GUIDE-BE-2026-01"]) {
    await page.goto(`/ressources/${code}`);
    main = page.locator("main");
    await expect(main).toContainText(code);
    await expect(main).toContainText("La version définitive de ce document sera publiée ici prochainement.");
    await expect(main.locator("a[download]")).toHaveCount(0);
    await expect(main).not.toContainText(/point à valider|version de travail/i);
  }
  await page.goto("/ressources/GCL-EF-2027-AC");
  await expect(page.locator("main").getByRole("link", { name: /Lire l'appel en ligne/ })).toHaveAttribute("href", "/agenda/elle-fournit-2027");
  for (const file of ["Appel_a_candidatures_Elle_Fournit_2027_GCL-EF-2027-AC.pdf", "Guide_bien-etre_entrepreneur_chercheur_GCL-GUIDE-BE-2026-01.pdf"]) {
    expect((await request.get(`/telechargements/${file}`)).status()).toBe(404);
  }

  // Documents en attente de validation.
  for (const code of ["GCL-LSO-2026-01", "GCL-TRL-2026-01", "GCL-REF-MPE-2026-01", "GCL-DTI-2026-01", "GCL-DTI-2026-01-NOTE"]) {
    await page.goto(`/ressources/${code}`);
    await expect(page.locator("main")).toContainText("Ce document sera publié ici après sa validation.");
    await expect(page.locator("main a[download]")).toHaveCount(0);
  }

  // Guide de l'étudiant-chercheur, version 3 ; un document déjà publié répond aussi à son code.
  await page.goto("/ressources/GCL-GUIDE-ETU-2026-01");
  await expect(page.locator("main a[download]")).toHaveAttribute("href", "/telechargements/Guide_Etudiant-Chercheur_GCL_Regles_de_participation.pdf");
  await expect(page.locator("main")).toContainText("Version 3");
  await page.goto("/ressources/GCL-GCE-2026-03");
  await expect(page.locator("main a[download]")).toHaveCount(1);

  // Adresse canonique en majuscules ; code inconnu : 404.
  await page.goto("/ressources/gcl-ef-2027-fc");
  await expect(page).toHaveURL(/\/ressources\/GCL-EF-2027-FC$/);
  expect((await request.get("/ressources/GCL-INCONNU-0000")).status()).toBe(404);

  // Appel Foi et Prospérité 2027 publié dans /ressources ; aucun TDR d'événement en ligne.
  expect((await request.get("/telechargements/Appel_a_candidatures_Conference_Foi_et_Prosperite_2027.pdf")).status()).toBe(200);
  for (const tdr of ["TDR_Bootcamp_Elle_Fournit_2027.pdf", "TDR_Cap_Contenu_Local_2027.pdf"]) {
    expect((await request.get(`/telechargements/${tdr}`)).status()).toBe(404);
  }
  await page.goto("/ressources");
  await expect(page.locator('[data-resource-id="appel-conference-foi-prosperite-2027"] a[download]')).toHaveAttribute(
    "href",
    "/telechargements/Appel_a_candidatures_Conference_Foi_et_Prosperite_2027.pdf",
  );
  await expect(page.locator('[data-resource-id="formulaire-elle-fournit-2027"] a[download]')).toHaveCount(2);
});

test("santé mentale : lien vers le Guide du bien-être", async ({ page }) => {
  await page.goto("/ecoute");
  await expect(page.getByRole("link", { name: "Guide du bien-être de l'entrepreneur et du chercheur" })).toHaveAttribute(
    "href",
    "/ressources/GCL-GUIDE-BE-2026-01",
  );
});
