/**
 * Verification « avant presentation » : pour chaque compte de demonstration, connexion puis
 * visite de TOUTES les pages du menu de son espace ; puis toutes les pages publiques du
 * sitemap. Signale : page en erreur (statut HTTP >= 400, ecran « Application error »,
 * « Internal Server Error »), exception JavaScript, erreur console, appel API en echec (5xx,
 * et 4xx autres que 401/403/404 attendus).
 *
 * Lecture seule : aucun formulaire n'est soumis (seule la connexion fait un POST).
 *
 *   SMOKE_BASE_URL=http://localhost:3000 npx tsx scripts/smoke-demo.ts
 *   SMOKE_BASE_URL=https://143-244-171-146.sslip.io SMOKE_ADMIN_PASSWORD='…' npx tsx scripts/smoke-demo.ts
 *
 * Mot de passe des comptes de demonstration : SMOKE_DEMO_PASSWORD (defaut : celui du seed).
 * Sans SMOKE_ADMIN_PASSWORD, l'espace administrateur est verifie avec le mot de passe par
 * defaut du seed (valable en local seulement).
 */
import { chromium, type BrowserContext, type Page } from "@playwright/test";

const BASE = (process.env.SMOKE_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const DEMO_PASSWORD = process.env.SMOKE_DEMO_PASSWORD ?? "Decouverte!2026#GCL";
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? "ChangeMoi!2026#Admin";

// Un compte par espace (comptes du seed `seed_demo`, presents en local comme en production).
const ACCOUNTS: { label: string; email: string; password: string }[] = [
  { label: "Administrateur", email: "admin@gcl.cd", password: ADMIN_PASSWORD },
  { label: "Étudiante boursière (suivi)", email: "chantal.ilunga@etu.unikin.ac.cd", password: DEMO_PASSWORD },
  { label: "Étudiante", email: "grace.kalala@etu.unikin.ac.cd", password: DEMO_PASSWORD },
  { label: "Chercheur", email: "dr.kalombo@recherche.demo.cd", password: DEMO_PASSWORD },
  { label: "Encadreur", email: "albert.mbaya@unikin.ac.cd", password: DEMO_PASSWORD },
  { label: "Laboratoire", email: "ler.unikin@recherche.demo.cd", password: DEMO_PASSWORD },
  { label: "Entreprise", email: "contact@agrocongo-transformation.cd", password: DEMO_PASSWORD },
  { label: "Donneur d'ordre", email: "dg@nzuri-cuivre.demo.cd", password: DEMO_PASSWORD },
  { label: "PME", email: "contact@kanyama-equipements.demo.cd", password: DEMO_PASSWORD },
  { label: "Détenteur de technologie", email: "detenteur@technologie.demo.cd", password: DEMO_PASSWORD },
  { label: "Jury Spécial", email: "jury@gcl.demo.cd", password: DEMO_PASSWORD },
  { label: "Régulateur", email: "regulateur@arsp.demo.cd", password: DEMO_PASSWORD },
  { label: "Auditeur", email: "auditeur@cabinet.demo.cd", password: DEMO_PASSWORD },
  { label: "Brigade", email: "brigade1@collecte.demo.cd", password: DEMO_PASSWORD },
  { label: "Investisseur", email: "contact@congo-impact-capital.cd", password: DEMO_PASSWORD },
  { label: "Partenaire", email: "contact@anapi.cd", password: DEMO_PASSWORD },
];

// Espace d'arrivee par role (meme table que src/lib/role-routes.ts).
const ROLE_HOME: Record<string, string> = {
  STUDENT: "/etudiant",
  PROFESSOR: "/professeur",
  EXPERT: "/professeur",
  COMPANY: "/entreprise",
  INVESTOR: "/investisseur",
  PARTNER: "/partenaire",
  ADMIN: "/admin",
  SME: "/tableau-de-bord/pme",
  PRINCIPAL: "/tableau-de-bord/donneur-ordre",
  REGULATOR: "/tableau-de-bord/regulateur",
  AUDITOR: "/tableau-de-bord/auditeur",
  FIELD_SURVEYOR: "/tableau-de-bord/brigade",
  KYU_VERIFIER: "/kyu-revue",
  KYU_SUPERVISOR: "/kyu-revue",
  RESEARCHER: "/chercheur",
  RESEARCH_CENTER: "/centre-recherche",
  JURY: "/jury",
  TECH_HOLDER: "/detenteur",
};

const ERROR_SCREENS = [/Application error/i, /Internal Server Error/i, /This page could not be found/i];
const EXPECTED_API_STATUSES = new Set([401, 403, 404]);

interface Problem {
  where: string;
  url: string;
  detail: string;
}

const problems: Problem[] = [];
let visited = 0;

async function newContext(browser: Awaited<ReturnType<typeof chromium.launch>>): Promise<BrowserContext> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true });
  // Choix du bandeau cookies deja fait : il ne masque rien pendant la verification.
  await context.addCookies([{ name: "gcl_cookie_consent", value: "refused", url: BASE }]);
  return context;
}

/**
 * Visite une page ; si la limite de debit de l'API (par utilisateur, 50 requetes/min en production) est
 * atteinte, attend la fenetre suivante et revisite la page une fois : un humain ne navigue jamais a ce rythme.
 */
async function visit(page: Page, where: string, path: string): Promise<void> {
  const before = problems.length;
  await visitOnce(page, where, path);
  const fresh = problems.slice(before);
  if (fresh.length > 0 && fresh.every((p) => / 429 |status of 429/.test(p.detail))) {
    problems.splice(before);
    console.log(`  (limite de débit atteinte sur ${path} : pause de 61 s puis nouvelle visite)`);
    await page.waitForTimeout(61_000);
    await visitOnce(page, where, path);
  }
}

async function visitOnce(page: Page, where: string, path: string): Promise<void> {
  const url = `${BASE}${path}`;
  const apiFailures: string[] = [];
  const jsErrors: string[] = [];
  const onResponse = (res: import("@playwright/test").Response) => {
    const u = res.url();
    if (!u.includes("/api/v1/")) return;
    const s = res.status();
    if (s >= 500 || (s >= 400 && !EXPECTED_API_STATUSES.has(s))) apiFailures.push(`${s} ${u.replace(BASE, "")}`);
  };
  const onPageError = (err: Error) => jsErrors.push(`exception : ${err.message.slice(0, 200)}`);
  const onConsole = (msg: import("@playwright/test").ConsoleMessage) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    // Ressources volontairement refusees (401/403/404 d'API) : deja filtrees par statut ci-dessus.
    if (/Failed to load resource: the server responded with a status of (401|403|404)/.test(text)) return;
    jsErrors.push(`console : ${text.slice(0, 200)}`);
  };
  page.on("response", onResponse);
  page.on("pageerror", onPageError);
  page.on("console", onConsole);
  try {
    const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
    visited += 1;
    const status = res?.status() ?? 0;
    if (status >= 400) problems.push({ where, url: path, detail: `statut HTTP ${status}` });
    const body = (await page.locator("body").innerText().catch(() => "")) ?? "";
    for (const re of ERROR_SCREENS) if (re.test(body)) problems.push({ where, url: path, detail: `écran d'erreur : ${re.source}` });
    for (const f of apiFailures) problems.push({ where, url: path, detail: `API en échec : ${f}` });
    for (const e of jsErrors) problems.push({ where, url: path, detail: e });
  } catch (err) {
    problems.push({ where, url: path, detail: `chargement impossible : ${(err as Error).message.slice(0, 160)}` });
  } finally {
    page.off("response", onResponse);
    page.off("pageerror", onPageError);
    page.off("console", onConsole);
  }
}

async function publicPages(browser: Awaited<ReturnType<typeof chromium.launch>>): Promise<void> {
  const context = await newContext(browser);
  const page = await context.newPage();
  const sitemap = await page.request.get(`${BASE}/sitemap.xml`);
  const xml = await sitemap.text();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1] ?? "/", BASE).pathname);
  const extra = ["/connexion", "/inscription", "/verifier", "/verrous", "/contact?objet=abus", "/formulaires/nmvf"];
  const all = [...new Set([...paths, ...extra])];
  console.log(`Site public : ${all.length} pages`);
  for (const p of all) await visit(page, "Site public", p);
  await context.close();
}

async function accountPages(browser: Awaited<ReturnType<typeof chromium.launch>>): Promise<void> {
  for (const account of ACCOUNTS) {
    const context = await newContext(browser);
    const page = await context.newPage();
    // Limite de debit de la connexion (10/min par IP) : on attend la fenetre suivante au besoin.
    let login = await page.request.post(`${BASE}/api/v1/auth/login`, {
      data: { email: account.email, password: account.password },
    });
    for (let attempt = 0; login.status() === 429 && attempt < 3; attempt += 1) {
      console.log("  (limite de connexions atteinte : attente de 61 s)");
      await page.waitForTimeout(61_000);
      login = await page.request.post(`${BASE}/api/v1/auth/login`, {
        data: { email: account.email, password: account.password },
      });
    }
    if (!login.ok()) {
      problems.push({ where: account.label, url: "/api/v1/auth/login", detail: `connexion refusée (${login.status()}) pour ${account.email}` });
      await context.close();
      continue;
    }
    const me = await page.request.get(`${BASE}/api/v1/auth/me`);
    const roles = ((await me.json()).data?.roles ?? []) as { role: string }[];
    const home = ROLE_HOME[roles[0]?.role ?? ""] ?? "/";
    await visit(page, account.label, home);
    const links = await page
      .locator("aside nav a[href], nav a[href^='/']")
      .evaluateAll((els) => [...new Set(els.map((e) => (e as HTMLAnchorElement).getAttribute("href") ?? ""))]);
    const own = links.filter((h) => h.startsWith("/") && h !== home && !h.startsWith("/api") && !h.startsWith("/connexion"));
    console.log(`${account.label} (${account.email}) : ${home} + ${own.length} pages du menu`);
    for (const href of own) await visit(page, account.label, href);
    await context.close();
  }
}

async function main(): Promise<void> {
  console.log(`Vérification de ${BASE}\n`);
  const browser = await chromium.launch();
  try {
    await publicPages(browser);
    await accountPages(browser);
  } finally {
    await browser.close();
  }
  console.log(`\n${visited} pages visitées, ${problems.length} problème(s).`);
  for (const p of problems) console.log(`  ✗ [${p.where}] ${p.url} : ${p.detail}`);
  process.exitCode = problems.length ? 1 : 0;
}

void main();
