import { test, expect, type Page } from "@playwright/test";
import { loginViaUi, ADMIN_CREDENTIALS } from "../support/auth";
import { BASE_URL } from "../support/context";
import { newIsolatedSession } from "../support/context";
import { registerAndLogin } from "../support/auth";
import { createResearchCenterAccount, createSupervisionRequest, sessionWithTokens } from "../support/encadrement";
import { createArbitrageAccounts, sessionFor } from "../support/arbitrage-accounts";
import { sessionForEmail } from "../support/tco";
import { cookieConsentStorageState } from "../support/cookie-consent";
import {
  addSession,
  createAgents,
  createPendingApplicant,
  createSubmittedDossier,
  createValidatedStudent,
  openAgentSpace,
} from "../support/kyu";

/**
 * Garde-fou responsive : aucune page ne doit defiler horizontalement sur
 * telephone (375 px) ni sur tablette (768 px). Un debordement vient presque
 * toujours d'un element de grille qui ne peut pas retrecir (texte tronque sans
 * `min-w-0`) ou d'un tableau sans presentation mobile (`table-stack`).
 */
const WIDTHS = [375, 768];
const DEMO_PASSWORD = "Decouverte!2026#GCL";

const PUBLIC_PAGES = [
  "/",
  "/guichets",
  "/guichets/gcl-mvcs",
  "/guichets/gcl-dsec",
  "/appels-d-offres",
  "/campus-tour",
  "/gouvernance",
  "/a-propos",
  // Pages du site public (fiches B1 a B18 du dossier des contenus v1.8)
  "/guichet-international",
  "/en/international-desk",
  "/bootcamps",
  "/piliers",
  "/commande-ferme",
  "/cash-flow-direct",
  "/is-sante",
  "/etudiants-chercheurs",
  "/pme",
  "/entreprises",
  "/investisseurs",
  "/agenda",
  "/agenda?periode=passes",
  // Dossier des contenus v3.1 : fiches B19, B20 et B21
  "/transparence",
  "/universites-laboratoires",
  "/ressources",
  "/verrous",
  "/mentions-legales",
  "/confidentialite",
  "/conditions-utilisation",
  "/charte-confidentialite",
  "/connexion",
  "/inscription",
  "/barometre",
  "/barometre/faire-entendre-votre-voix",
  "/barometre/donner-votre-avis",
  "/barometre/resultats",
  "/barometre/suivi",
  "/index-lso",
  "/inscription?invitation=0000000000000000000000000000000000000000000000000000000000000000",
  "/tco/verification",
  "/tco/verification/0000000000000000000000000000000000000000000000000000000000000000",
  // Formulaires publics (dossier des contenus v1.8)
  "/contact",
  "/contact?objet=abus",
  "/formulaires/newsletter?liste=actualites",
  "/formulaires/newsletter?liste=agenda",
  "/formulaires/newsletter/confirmation?jeton=x",
  "/formulaires/newsletter/desinscription?jeton=x",
  "/formulaires/pack-maturite",
  "/formulaires/demande-presentation",
  "/formulaires/diagnostic",
  "/formulaires/rendez-vous-investisseur",
  "/formulaires/presentation-programme",
  "/formulaires/campus-tour",
  "/formulaires/ambassadeur",
  "/formulaires/nmvf",
  "/formulaires/partenariat",
  // Fiches Contributeur santé et Partenaire/Sponsor (octobre 2026).
  "/formulaires/contribution-sante",
  "/formulaires/partenaire-sponsor",
  "/formulaires/pieces?jeton=x",
  "/formulaires/demande-invitation?evenement=00000000-0000-0000-0000-000000000000",
];

const ADMIN_PAGES = [
  "/admin",
  "/admin/guichets",
  "/admin/candidatures",
  "/admin/problematiques",
  "/admin/utilisateurs",
  "/admin/audit",
  "/admin/actualites",
  "/admin/arbitrage",
  "/admin/arbitrage/grilles",
  "/admin/arbitrage/grilles/PCL",
  "/admin/arbitrage/seuils",
  "/admin/arbitrage/campagnes",
  "/admin/kyu",
  "/admin/kyu/divisions",
  "/admin/kyu/universites",
  "/admin/kyu/agents",
  "/admin/kyu/tableau-de-bord",
  "/admin/centres-recherche",
  // Fiches d'enregistrement des profils (Cadre reserve a GCL).
  "/admin/fiches-enregistrement",
  "/admin/institutions",
  "/admin/tco",
  "/admin/tco/parametres",
  "/admin/tco/taux-change",
  // Guichet international : fiches technologie et accord de confidentialite.
  "/admin/technologies",
  "/admin/accords-confidentialite",
  // Espace « Mes documents » (Partie C) : pieces deposees, documents officiels, bibliotheque.
  "/admin/documents-deposes",
  "/admin/documents-officiels",
  "/admin/bibliotheque",
  "/admin/contributeurs-sante",
  "/admin/partenaires-sponsors",
];

const PRINCIPAL_PAGES = [
  "/tableau-de-bord/donneur-ordre",
  "/tableau-de-bord/donneur-ordre/profil",
  "/tableau-de-bord/donneur-ordre/evaluations",
  "/tableau-de-bord/donneur-ordre/decisions",
  "/tableau-de-bord/donneur-ordre/problematiques",
  "/tableau-de-bord/donneur-ordre/problematiques/nouvelle",
  "/tableau-de-bord/donneur-ordre/doleances",
  "/tableau-de-bord/donneur-ordre/tco",
  "/tableau-de-bord/donneur-ordre/documents",
  "/tableau-de-bord/donneur-ordre/fiche-enregistrement",
];

async function horizontalOverflow(page: Page, path: string, width: number): Promise<number> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  const pageOverflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  // Les pages /formulaires/* ouvrent leur formulaire en modale : on mesure aussi le dialogue (contenu des
  // étapes, pied de page), puis on le ferme (Échap) pour mesurer la page elle-même.
  const dialog = page.getByRole("dialog");
  let overflow = await pageOverflow();
  if (await dialog.count()) {
    const panel = await dialog.first().evaluate((el) => el.scrollWidth - el.clientWidth);
    overflow = Math.max(overflow, panel);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    overflow = Math.max(overflow, await pageOverflow());
  }
  return overflow;
}

test("public pages never scroll horizontally on phone and tablet", async ({ page }) => {
  test.setTimeout(180_000);
  for (const path of PUBLIC_PAGES) {
    for (const width of WIDTHS) {
      expect(await horizontalOverflow(page, path, width), `${path} @ ${width}px`).toBeLessThanOrEqual(1);
    }
  }
});

test("admin pages never scroll horizontally on phone and tablet", async ({ page }) => {
  test.setTimeout(240_000);
  await loginViaUi(page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, "/admin");
  // Fiche d'un guichet (formulaire + ressources telechargeables).
  const guichets = (await (await page.request.get(`${BASE_URL}/api/v1/guichets`)).json()).data as { id: string }[];
  // Dossier TCO soumis (seed de demonstration), en lecture seule pour l'administration.
  const dossiers = (await (await page.request.get(`${BASE_URL}/api/v1/tco/dossiers?scope=jury`)).json()).data as { id: string }[];
  const extra = dossiers[0] ? [`/admin/tco/dossiers/${dossiers[0].id}`] : [];
  for (const path of [...ADMIN_PAGES, `/admin/guichets/${guichets[0]!.id}`, ...extra]) {
    for (const width of WIDTHS) {
      expect(await horizontalOverflow(page, path, width), `${path} @ ${width}px`).toBeLessThanOrEqual(1);
    }
  }
});

test("student pages (problems, candidature) never scroll horizontally on phone and tablet", async ({ page }) => {
  test.setTimeout(240_000);
  const { email, password } = createValidatedStudent("responsive-student");
  await loginViaUi(page, email, password, "/etudiant");
  const problems = (await (await page.request.get(`${BASE_URL}/api/v1/problematiques?scope=public`)).json()).data as { id: string }[];
  const paths = ["/etudiant", "/etudiant/problematiques", "/etudiant/candidatures", "/etudiant/candidatures/nouvelle", "/etudiant/viabilite"];
  if (problems[0]) {
    paths.push(`/etudiant/problematiques/${problems[0].id}`, `/etudiant/candidatures/nouvelle?problematique=${problems[0].id}`);
  }
  for (const path of paths) {
    for (const width of WIDTHS) {
      expect(await horizontalOverflow(page, path, width), `${path} @ ${width}px`).toBeLessThanOrEqual(1);
    }
  }
});

test("principal dashboard pages never scroll horizontally on phone and tablet", async ({ page }) => {
  test.setTimeout(240_000);
  await loginViaUi(page, "dg@nzuri-cuivre.demo.cd", DEMO_PASSWORD, "/tableau-de-bord/donneur-ordre");
  // Editeur d'un dossier TCO (seed de demonstration : dossier Equipement soumis).
  const dossiers = (await (await page.request.get(`${BASE_URL}/api/v1/tco/dossiers?scope=own`)).json()).data as { id: string }[];
  const extra = dossiers[0] ? [`/tableau-de-bord/donneur-ordre/tco/${dossiers[0].id}`] : [];
  for (const path of [...PRINCIPAL_PAGES, ...extra]) {
    for (const width of WIDTHS) {
      expect(await horizontalOverflow(page, path, width), `${path} @ ${width}px`).toBeLessThanOrEqual(1);
    }
  }
});

test("KYU applicant pages never scroll horizontally on phone and tablet", async ({ browser }) => {
  test.setTimeout(180_000);
  const applicant = createPendingApplicant({ phoneVerified: true, totp: true });
  const context = await browser.newContext({ baseURL: BASE_URL, storageState: cookieConsentStorageState(BASE_URL) });
  await addSession(context, applicant);
  const page = await context.newPage();
  for (const path of ["/kyu?etape=1", "/kyu?etape=2", "/kyu?etape=3", "/kyu?etape=4", "/kyu?etape=5", "/kyu?etape=6", "/kyu?etape=7", "/kyu/statut"]) {
    for (const width of WIDTHS) {
      expect(await horizontalOverflow(page, path, width), `${path} @ ${width}px`).toBeLessThanOrEqual(1);
    }
  }
  await context.close();
});

test("KYU reviewer pages never scroll horizontally on phone and tablet", async ({ browser }) => {
  test.setTimeout(240_000);
  const dossier = createSubmittedDossier("kyu-responsive");
  const [supervisor] = createAgents([{ role: "KYU_SUPERVISOR", name: "Superviseur responsive" }]);
  const { context, page } = await openAgentSpace(browser, supervisor!);
  const paths = [
    "/kyu-revue",
    "/kyu-revue/supervision",
    "/kyu-revue/tableau-de-bord",
    "/kyu-revue/exclusions",
    "/kyu-revue/agents",
    "/kyu-revue/cles",
    `/kyu-revue/dossiers/${dossier.dossierId}`,
  ];
  for (const path of paths) {
    for (const width of WIDTHS) {
      expect(await horizontalOverflow(page, path, width), `${path} @ ${width}px`).toBeLessThanOrEqual(1);
    }
  }
  await context.close();
});

test("supervision and researcher pages never scroll horizontally on phone and tablet", async ({ browser }) => {
  test.setTimeout(360_000);
  const check = async (page: Page, paths: string[]) => {
    for (const path of paths) {
      for (const width of WIDTHS) {
        expect(await horizontalOverflow(page, path, width), `${path} @ ${width}px`).toBeLessThanOrEqual(1);
      }
    }
  };

  // Professeur : demandes d'encadrement (liste et detail).
  const professor = await newIsolatedSession(browser);
  const professorUser = await registerAndLogin(professor.page, "PROFESSOR", "responsive-prof");
  const center = createResearchCenterAccount("responsive-centre");
  const { supervisorRequestId, centerRequestId } = createSupervisionRequest({
    professorEmail: professorUser.email,
    centerName: center.centerName,
  });
  await check(professor.page, [
    "/professeur",
    "/professeur/encadrements",
    "/professeur/fiche-enregistrement",
    `/professeur/encadrements/${supervisorRequestId}`,
    "/professeur/viabilite",
  ]);

  // Centre de recherche : espace complet.
  const centerSession = await sessionWithTokens(browser, center);
  await check(centerSession.page, [
    "/centre-recherche",
    "/centre-recherche/demandes",
    `/centre-recherche/demandes/${centerRequestId}`,
    "/centre-recherche/profil",
    "/centre-recherche/fiche-enregistrement",
    "/centre-recherche/viabilite",
  ]);

  // Chercheur : memes pages que l'etudiant, profil chercheur.
  const researcher = await newIsolatedSession(browser);
  await registerAndLogin(researcher.page, "RESEARCHER", "responsive-researcher");
  await check(researcher.page, [
    "/chercheur",
    "/chercheur/problematiques",
    "/chercheur/candidatures",
    "/chercheur/candidatures/nouvelle",
    "/chercheur/profil",
    "/chercheur/fiche-enregistrement",
    "/chercheur/viabilite",
  ]);

  await Promise.all([professor.context.close(), centerSession.context.close(), researcher.context.close()]);
});

test("TCO calculators (jury, PME, company, researcher, research centre) never scroll horizontally on phone and tablet", async ({ browser }) => {
  test.setTimeout(360_000);
  const check = async (page: Page, paths: string[]) => {
    for (const path of paths) {
      for (const width of WIDTHS) {
        expect(await horizontalOverflow(page, path, width), `${path} @ ${width}px`).toBeLessThanOrEqual(1);
      }
    }
  };
  const ownDossier = async (page: Page, scope: string) =>
    ((await (await page.request.get(`${BASE_URL}/api/v1/tco/dossiers?scope=${scope}`)).json()).data as { id: string }[])[0]?.id;

  // Jury Special de demonstration : vue d'ensemble, listes et examen d'un dossier soumis.
  const jury = await sessionForEmail(browser, "jury@gcl.demo.cd");
  const juryDossier = await ownDossier(jury.page, "jury");
  await check(jury.page, ["/jury", "/jury/dossiers", "/jury/examines", ...(juryDossier ? [`/jury/dossiers/${juryDossier}`] : [])]);

  // PME de demonstration : argumentaire renvoye en correction (editeur modifiable, matrices).
  const sme = await sessionForEmail(browser, "contact@tshikala-mecanique.demo.cd");
  const smeDossier = await ownDossier(sme.page, "own");
  await check(sme.page, ["/tableau-de-bord/pme/tco", ...(smeDossier ? [`/tableau-de-bord/pme/tco/${smeDossier}`] : [])]);

  // Entreprise (COMPANY, outil DO).
  const [company] = createArbitrageAccounts(["COMPANY"], "responsive-tco");
  const companySession = await sessionFor(browser, company!);
  await check(companySession.page, ["/entreprise/tco"]);

  // Chercheur de demonstration et son centre de recherche (fiche de viabilite rattachee a sa candidature).
  const researcher = await sessionForEmail(browser, "dr.kalombo@recherche.demo.cd");
  const etuDossier = await ownDossier(researcher.page, "own");
  await check(researcher.page, ["/chercheur/viabilite", ...(etuDossier ? [`/chercheur/viabilite/${etuDossier}`] : [])]);
  const center = await sessionForEmail(browser, "crh.unilu@recherche.demo.cd");
  const supervised = await ownDossier(center.page, "supervised");
  await check(center.page, ["/centre-recherche/viabilite", ...(supervised ? [`/centre-recherche/viabilite/${supervised}`] : [])]);

  await Promise.all([jury, sme, companySession, researcher, center].map((s) => s.context.close()));
});

test("technology holder space and its administration never scroll horizontally on phone and tablet", async ({ browser }) => {
  test.setTimeout(240_000);
  const check = async (page: Page, paths: string[]) => {
    for (const path of paths) {
      for (const width of WIDTHS) {
        expect(await horizontalOverflow(page, path, width), `${path} @ ${width}px`).toBeLessThanOrEqual(1);
      }
    }
  };

  // Detenteur de demonstration (seed : accord signe, fiche appariee au verrou de Nzuri Cuivre).
  const holder = await sessionForEmail(browser, "detenteur@technologie.demo.cd");
  const technologies = (await (await holder.page.request.get(`${BASE_URL}/api/v1/technologies`)).json()).data as { id: string }[];
  const published = (await (await holder.page.request.get(`${BASE_URL}/api/v1/problematiques?scope=public`)).json()).data as { id: string }[];
  await check(holder.page, [
    "/detenteur",
    "/detenteur/profil",
    "/detenteur/accord-confidentialite",
    "/detenteur/technologie",
    "/detenteur/verrous",
    ...(technologies[0] ? [`/detenteur/technologie/${technologies[0].id}`, `/detenteur/technologie/${technologies[0].id}/rapport`] : []),
    ...(published[0] ? [`/detenteur/verrous/${published[0].id}`] : []),
  ]);

  // Institution de demonstration (dossier v3.1) : verrous et indicateurs agreges.
  const institution = await sessionForEmail(browser, "institution@ministere.demo.cd");
  await check(institution.page, [
    "/institution",
    "/institution/verrous",
    "/institution/verrous/nouvelle",
    "/institution/indicateurs",
    "/institution/documents",
    "/institution/profil",
    "/inscription?profil=institution",
  ]);

  // Nouveau detenteur : accord non signe (page bloquee), puis formulaire de l'inscription preselectionne.
  const fresh = await newIsolatedSession(browser);
  await registerAndLogin(fresh.page, "TECH_HOLDER", "responsive-holder");
  await check(fresh.page, ["/detenteur", "/detenteur/technologie", "/detenteur/accord-confidentialite"]);

  // Administration : detail d'une fiche (examen, appariement, rapport).
  const admin = await newIsolatedSession(browser);
  await loginViaUi(admin.page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, "/admin");
  const submitted = (await (await admin.page.request.get(`${BASE_URL}/api/v1/admin/technologies`)).json()).data as { id: string }[];
  await check(admin.page, [
    "/inscription?profil=detenteur",
    "/inscription?profil=laboratoire",
    ...(submitted[0] ? [`/admin/technologies/${submitted[0].id}`] : []),
  ]);

  await Promise.all([holder.context.close(), fresh.context.close(), admin.context.close()]);
});

test("« Mes documents », outils des tableaux de bord et vérification publique never scroll horizontally on phone and tablet", async ({ browser }) => {
  test.setTimeout(360_000);
  const check = async (page: Page, paths: string[]) => {
    for (const path of paths) {
      for (const width of WIDTHS) {
        expect(await horizontalOverflow(page, path, width), `${path} @ ${width}px`).toBeLessThanOrEqual(1);
      }
    }
  };

  // Page publique « Vérifier une attestation », sans connexion.
  const visitor = await browser.newContext({ baseURL: BASE_URL, storageState: cookieConsentStorageState(BASE_URL) });
  await check(await visitor.newPage(), ["/verifier", "/verifier/ZZZZ-ZZZZ-ZZZZ"]);

  // PME de demonstration : pieces deposees (validee, a corriger), Attestation GCL, verrous de son secteur.
  const sme = await sessionForEmail(browser, "contact@tshikala-mecanique.demo.cd");
  const published = (await (await sme.page.request.get(`${BASE_URL}/api/v1/problematiques?scope=public`)).json()).data as { id: string }[];
  await check(sme.page, [
    "/tableau-de-bord/pme",
    "/tableau-de-bord/pme/documents",
    "/tableau-de-bord/pme/verrous",
    ...(published[0] ? [`/tableau-de-bord/pme/verrous/${published[0].id}`] : []),
  ]);

  // Chercheur de demonstration (plan de recherche depose, attestations) et son centre de recherche.
  const researcher = await sessionForEmail(browser, "dr.kalombo@recherche.demo.cd");
  await check(researcher.page, ["/chercheur", "/chercheur/documents"]);
  const center = await sessionForEmail(browser, "crh.unilu@recherche.demo.cd");
  await check(center.page, ["/centre-recherche", "/centre-recherche/documents", "/centre-recherche/verrous"]);

  // Entreprise (COMPANY), etudiant, professeur et detenteur de technologie.
  const [company] = createArbitrageAccounts(["COMPANY"], "responsive-docs");
  const companySession = await sessionFor(browser, company!);
  await check(companySession.page, ["/entreprise", "/entreprise/documents"]);
  const student = await newIsolatedSession(browser);
  const { email, password } = createValidatedStudent("responsive-docs");
  await loginViaUi(student.page, email, password, "/etudiant");
  await check(student.page, ["/etudiant/documents"]);
  const professor = await newIsolatedSession(browser);
  await registerAndLogin(professor.page, "PROFESSOR", "responsive-docs-prof");
  await check(professor.page, ["/professeur/documents"]);
  const holder = await sessionForEmail(browser, "detenteur@technologie.demo.cd");
  await check(holder.page, ["/detenteur/documents", "/detenteur/tco"]);

  await Promise.all(
    [sme, researcher, center, companySession, student, professor, holder].map((s) => s.context.close()).concat(visitor.close()),
  );
});

test("suivi des boursiers (Programme, boursier, encadreur, centre, entreprise) never scrolls horizontally on phone and tablet", async ({ browser }) => {
  test.setTimeout(240_000);
  const check = async (page: Page, paths: string[]) => {
    for (const path of paths) {
      for (const width of WIDTHS) {
        expect(await horizontalOverflow(page, path, width), `${path} @ ${width}px`).toBeLessThanOrEqual(1);
      }
    }
  };
  // Dossier de demonstration (core/demo/followup_seed.py) : Chantal Ilunga, encadree par le Prof. Albert Mbaya,
  // accueillie par le laboratoire de l'UNIKIN, projet finance par AgroCongo Transformation.
  const admin = await sessionForEmail(browser, ADMIN_CREDENTIALS.email);
  const list = (await (await admin.page.request.get(`${BASE_URL}/api/v1/admin/suivis`)).json()).data as { id: string }[];
  const detail = list[0] ? [`/admin/suivi/${list[0].id}`] : [];
  await check(admin.page, ["/admin/suivi", "/admin/suivi/grilles", ...detail]);
  const scholar = await sessionForEmail(browser, "chantal.ilunga@etu.unikin.ac.cd");
  await check(scholar.page, ["/etudiant/suivi"]);
  const professor = await sessionForEmail(browser, "albert.mbaya@unikin.ac.cd");
  const supervised = (await (await professor.page.request.get(`${BASE_URL}/api/v1/suivis?scope=supervised`)).json()).data as { id: string }[];
  await check(professor.page, ["/professeur/suivi", ...(supervised[0] ? [`/professeur/suivi/${supervised[0].id}`] : [])]);
  const center = await sessionForEmail(browser, "ler.unikin@recherche.demo.cd");
  await check(center.page, ["/centre-recherche/suivi"]);
  const company = await sessionForEmail(browser, "contact@agrocongo-transformation.cd");
  await check(company.page, ["/entreprise/suivi"]);
  await Promise.all([admin, scholar, professor, center, company].map((s) => s.context.close()));
});

test("transparence financière (espaces internes et partenaire) never scrolls horizontally on phone and tablet", async ({ browser }) => {
  test.setTimeout(240_000);
  const { financeSession } = await import("../support/finance");
  const check = async (page: Page, paths: string[]) => {
    for (const path of paths) {
      for (const width of WIDTHS) {
        expect(await horizontalOverflow(page, path, width), `${path} @ ${width}px`).toBeLessThanOrEqual(1);
      }
    }
  };
  // Donnees EXEMPLE (backend/core/demo/finance_seed.py) ; comptes avec MFA (secrets TOTP documentes).
  const sessions = [];
  for (const [account, paths] of [
    ["manager", ["/finances", "/finances/depenses", "/finances/recettes", "/finances/conventions", "/finances/synchronisation"]],
    ["pm1", ["/chef-projet", "/chef-projet/depenses"]],
    ["validator", ["/validation-depenses", "/validation-depenses/depenses"]],
    ["coordinator", ["/coordination", "/coordination/conventions", "/coordination/acces", "/coordination/journal"]],
    ["auditor", ["/audit-financier", "/audit-financier/journal"]],
    ["partnerLevel2", ["/partenaire", "/partenaire/transparence"]],
  ] as const) {
    const session = await financeSession(browser, account);
    sessions.push(session);
    await check(session.page, [...paths]);
  }
  await Promise.all(sessions.map((s) => s.context.close()));
});

/**
 * Debordement interne a une carte (invisible pour `horizontalOverflow`, la page elle-meme ne defile pas) :
 * composition du jury (fiches au lieu d'un tableau a six colonnes dans une demi-carte a 1280 px) et
 * tableaux « par rubrique » des finances (la colonne « Exécution » sortait de la carte).
 */
test("jury composition and finance tables by rubrique stay inside their card at 375, 768 and 1280 px", async ({ browser }) => {
  test.setTimeout(240_000);
  const { financeSession } = await import("../support/finance");
  const { INTERNAL_OFFICERS, loginInternalOfficer } = await import("../support/internal");
  // Bord droit de chaque element (ou du bloc qui le fait defiler) au plus au bord droit de sa carte.
  const insideCard = async (page: Page, selector: string, label: string) => {
    const boxes = await page.locator(selector).evaluateAll((elements) =>
      elements.map((el) => {
        const card = el.closest(".rounded-2xl")!;
        const visible = el.closest(".overflow-x-auto") ?? el;
        return { right: visible.getBoundingClientRect().right, cardRight: card.getBoundingClientRect().right };
      }),
    );
    expect(boxes.length, label).toBeGreaterThan(0);
    for (const box of boxes) expect(box.right, label).toBeLessThanOrEqual(box.cardRight + 1);
  };

  const officer = await newIsolatedSession(browser);
  await loginInternalOfficer(officer.page, INTERNAL_OFFICERS.jurys.email, INTERNAL_OFFICERS.jurys.secret);
  await officer.page.goto("/suivi-jurys/sessions");
  const href = await officer.page.locator('a[href^="/suivi-jurys/sessions/"]').first().getAttribute("href");
  for (const width of [...WIDTHS, 1280]) {
    expect(await horizontalOverflow(officer.page, href!, width), `${href} @ ${width}px`).toBeLessThanOrEqual(1);
    await insideCard(officer.page, '[data-testid="member-row"]', `composition du jury @ ${width}px`);
  }
  await officer.context.close();

  for (const [account, path] of [
    ["manager", "/finances"],
    ["partnerLevel2", "/partenaire/transparence"],
  ] as const) {
    const session = await financeSession(browser, account);
    for (const width of [...WIDTHS, 1280]) {
      expect(await horizontalOverflow(session.page, path, width), `${path} @ ${width}px`).toBeLessThanOrEqual(1);
      await insideCard(session.page, '[data-testid="rows-table"]', `${path} par rubrique @ ${width}px`);
      // Pas de defilement interne a 1280 px et moins : le tableau tient dans la largeur de sa carte.
      const scroll = await session.page
        .locator('[data-testid="rows-table"]')
        .first()
        .evaluate((table) => table.parentElement!.scrollWidth - table.parentElement!.clientWidth);
      expect(scroll, `${path} par rubrique @ ${width}px`).toBeLessThanOrEqual(1);
    }
    await session.context.close();
  }
});
