/**
 * Outils partages des scripts de capture du guide utilisateur
 * (capture-user-guide-screenshots.ts, capture-guide-scenarios.ts) : sessions
 * espacees (limite de connexion), filtrage des donnees de test E2E, captures
 * stables (squelettes de chargement, graphiques), controle des pages en erreur.
 */
import { type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { presetCookieConsent } from "../tests/support/cookie-consent";
import { totp } from "../tests/support/internal";

export const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3004";
export const ROOT = process.cwd();
export const OUT_DIR = join(ROOT, "docs", "user-guide", "screenshots");
export const AUTH_DIR = join(ROOT, "test-results", "guide-auth");
mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(AUTH_DIR, { recursive: true });

export const ADMIN = { email: "admin@gcl.cd", password: "ChangeMoi!2026#Admin" };
export const DEMO_PASSWORD = "Decouverte!2026#GCL";
export const ACCOUNTS = {
  student: "grace.kalala@etu.unikin.ac.cd",
  company: "contact@kivuminingservices.cd",
  investor: "contact@congo-impact-capital.cd",
  partner: "contact@anapi.cd",
  sme: "contact@tshikala-mecanique.demo.cd",
  smeBlocked: "contact@mbuyu-gardiennage.demo.cd",
  principal: "dg@nzuri-cuivre.demo.cd",
  principalDiscordance: "dg@kitoko-mining.demo.cd",
  regulator: "regulateur@arsp.demo.cd",
  auditor: "auditeur@cabinet.demo.cd",
  surveyor: "brigade1@collecte.demo.cd",
  // Encadrement des memoires et profil chercheur (backend/core/demo/research_seed.py).
  professor: "albert.mbaya@unikin.ac.cd",
  professorUnilu: "beatrice.nsimba@unilu.ac.cd",
  researcher: "dr.kalombo@recherche.demo.cd",
  centerUnilu: "crh.unilu@recherche.demo.cd",
  centerUnikin: "ler.unikin@recherche.demo.cd",
  centerUnikis: "crss.unikis@recherche.demo.cd",
  // Calculateurs TCO (backend/core/demo/tco_seed.py).
  jury: "jury@gcl.demo.cd",
};

// --- Donnees de test E2E a masquer ------------------------------------------------------

export const TEST_DATA =
  /\bE2E\b|example\.cd|@test\.cd|Donneur TCO|PME (Alpha|Beta|Capture)|Concession audit[ée]e|Probl[eè]me test|shot-sme|Baromètre E2E|Centre de recherche de test|Candidat Responsive|Responsable Centre \d+|\bTest (STUDENT|RESEARCHER|PROFESSOR|TECH_HOLDER)\b|\b1[78]\d{11}\b|Verrou anonyme \d|Signalement E2E|Invit[ée]e E2E/i;

/** Identifiants des entites et comptes de test (proprietaire @example.cd...), lus en base au demarrage. */
export let TEST_IDS: string[] = [];

export function loadTestIds() {
  const out = djangoShell(
    `import re, json\n` +
      `from accounts.models import User\n` +
      `from arbitrage.models import EvaluatedEntity\n` +
      `t = re.compile(${JSON.stringify(TEST_DATA.source)}, re.I)\n` +
      `ids = [str(u.id) for u in User.objects.all() if t.search(u.email + " " + u.full_name)]\n` +
      `ids += [str(e.id) for e in EvaluatedEntity.objects.select_related("owner") if t.search(e.name + " " + e.owner.email)]\n` +
      // Dossiers KYU des comptes de test : identifiants masques, et part des compteurs de la file a retrancher.
      `from kyu.models import KyuDossier\n` +
      `users = [u.id for u in User.objects.all() if t.search(u.email + " " + u.full_name)]\n` +
      `kq = KyuDossier.objects.filter(user_id__in=users)\n` +
      `ids += [str(i) for i in kq.values_list("id", flat=True)]\n` +
      `sub = kq.filter(status="SUBMITTED")\n` +
      `kyu = {"waiting": sub.filter(supervisor_queue=False).count(), "escalated": sub.filter(supervisor_queue=False, escalated_at__isnull=False).count(), "supervisorQueue": sub.filter(supervisor_queue=True).count()}\n` +
      `print("KYU=" + json.dumps(kyu))\n` +
      `print("IDS=" + json.dumps(ids))`,
  );
  const line = out.split("\n").find((l) => l.startsWith("IDS="));
  TEST_IDS = line ? (JSON.parse(line.slice(4)) as string[]) : [];
  const kyu = out.split("\n").find((l) => l.startsWith("KYU="));
  if (kyu) KYU_TEST_COUNTS = JSON.parse(kyu.slice(4)) as typeof KYU_TEST_COUNTS;
  console.log(`  ${TEST_IDS.length} identifiants de donnees de test masques`);
}

/** Dossiers KYU soumis des comptes de test, retranches des compteurs de la file de revue. */
export let KYU_TEST_COUNTS = { waiting: 0, escalated: 0, supervisorQueue: 0 };

/** Indicateurs du tableau de bord KYU (KYU-SLA-04) recalcules sans les dossiers des comptes de test. */
function kyuDashboardWithoutTests(days: number): Json | null {
  const out = djangoShell(
    `import re, json\n` +
      `from accounts.models import User\n` +
      `from kyu import review\n` +
      `from kyu.models import KyuDossier\n` +
      `t = re.compile(${JSON.stringify(TEST_DATA.source)}, re.I)\n` +
      `users = [u.id for u in User.objects.all() if t.search(u.email + " " + u.full_name)]\n` +
      `class _Filtered:\n    objects = KyuDossier.objects.exclude(user_id__in=users)\n` +
      `review.KyuDossier = _Filtered\n` +
      `d = review.dashboard(${Math.max(1, Math.round(days))})\n` +
      `keys = {"queue_size": "queueSize", "by_status": "byStatus", "complement_pending": "complementPending", "escalated": "escalated", "decided": "decided", "median_delay_hours": "medianDelayHours", "within_sla_ratio": "withinSlaRatio"}\n` +
      `print("DASH=" + json.dumps({v: d[k] for k, v in keys.items()}, default=str))`,
  );
  const line = out.split("\n").find((l) => l.startsWith("DASH="));
  return line ? (JSON.parse(line.slice(5)) as Json) : null;
}

/** Indicateurs du suivi des boursiers (/admin/suivi, carte de /admin) recalcules sans les dossiers des comptes de test E2E. */
function followupKpisWithoutTests(): Json | null {
  const out = djangoShell(
    `import re, json\n` +
      `from accounts.models import User\n` +
      `from applications.models import Application\n` +
      `from followup import services\n` +
      `from followup.models import Deliverable, FollowUp, Payment\n` +
      `t = re.compile(${JSON.stringify(TEST_DATA.source)}, re.I)\n` +
      `users = [u.id for u in User.objects.all() if t.search(u.email + " " + u.full_name)]\n` +
      `class _F:\n    objects = FollowUp.objects.exclude(scholar_id__in=users)\n` +
      `class _D:\n    objects = Deliverable.objects.exclude(follow_up__scholar_id__in=users)\n` +
      `class _P:\n    objects = Payment.objects.exclude(follow_up__scholar_id__in=users)\n` +
      `class _A:\n    objects = Application.objects.exclude(user_id__in=users)\n` +
      `services.FollowUp, services.Deliverable, services.Payment, services.Application = _F, _D, _P, _A\n` +
      `d = services.kpis()\n` +
      `keys = {"running": "running", "late_deliverables": "lateDeliverables", "deliverables_to_review": "deliverablesToReview", "tranches_to_pay": "tranchesToPay", "eligible_applications": "eligibleApplications", "amounts": "amounts"}\n` +
      `print("KPI=" + json.dumps({v: d[k] for k, v in keys.items()}, default=str))`,
  );
  const line = out.split("\n").find((l) => l.startsWith("KPI="));
  return line ? (JSON.parse(line.slice(4)) as Json) : null;
}

export function isTestItem(item: unknown): boolean {
  if (item === null || typeof item !== "object") return false;
  const text = JSON.stringify(item);
  return TEST_DATA.test(text) || TEST_IDS.some((id) => text.includes(id));
}

export function scrub(value: unknown): unknown {
  if (Array.isArray(value)) return value.filter((v) => !isTestItem(v)).map(scrub);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, scrub(v)]));
  }
  return value;
}

export type Json = Record<string, unknown>;

export async function installTestDataFilter(context: BrowserContext) {
  await context.route(/\/api\/v1\//, async (route) => {
    const request = route.request();
    if (request.method() !== "GET") return route.continue();
    let response;
    try {
      response = await route.fetch();
    } catch {
      // Connexion coupee (serveur de developpement) ou page deja fermee : la requete suit son cours sans filtre.
      return route.continue().catch(() => {});
    }
    const type = response.headers()["content-type"] ?? "";
    if (!type.includes("application/json")) return route.fulfill({ response });
    let body: Json;
    try {
      body = (await response.json()) as Json;
    } catch {
      return route.fulfill({ response });
    }
    // Une ressource unique appartenant aux donnees de test n'est jamais affichee : on la laisse telle quelle.
    const data = body.data;
    const url = request.url();
    if (/\/kyu\/revue\/dossiers\/[0-9a-f-]{36}$/.test(new URL(url).pathname) && data && typeof data === "object") {
      // Detail d'un dossier KYU : une alerte n'est jamais retiree (le serveur exige son examen),
      // seules ses references a des comptes de test le sont.
      const d = data as Json;
      const alerts = ((d.alerts as Json[]) ?? []).map((a) => ({ ...a, details: scrub(a.details) }));
      body.data = { ...(scrub({ ...d, alerts: [] }) as Json), alerts };
    } else if (Array.isArray(data) || (data && typeof data === "object")) body.data = scrub(data);
    const payload = body.data as Json | undefined;
    if (payload && url.includes("/arbitrage/tableau-de-bord")) {
      const rows = (payload.gapAnalysis as Json[]) ?? [];
      const byClass: Record<string, number> = {};
      const byOutcome: Record<string, number> = {};
      for (const r of rows) {
        const c = (r.classification as string) || "D";
        byClass[c] = (byClass[c] ?? 0) + 1;
        byOutcome[r.outcome as string] = (byOutcome[r.outcome as string] ?? 0) + 1;
      }
      payload.byClass = byClass;
      payload.byOutcome = byOutcome;
      const entities = await context.request.get(`${BASE_URL}/api/v1/arbitrage/entites`);
      if (entities.ok()) {
        const list = ((await entities.json()) as Json).data as Json[];
        const real = list.filter((e) => !isTestItem(e));
        payload.entities = real.length;
        payload.blockedEntities = real.filter((e) => e.isBlocked).length;
      }
      const ind = payload.indicators as Json | undefined;
      if (ind) ind.decisionsWithinTarget = Math.min(Number(ind.decisionsWithinTarget), rows.length);
    }
    if (payload && url.includes("/kyu/revue/file")) {
      payload.waiting = Math.max(0, Number(payload.waiting) - KYU_TEST_COUNTS.waiting);
      payload.escalated = Math.max(0, Number(payload.escalated) - KYU_TEST_COUNTS.escalated);
      if (payload.supervisorQueue !== null && payload.supervisorQueue !== undefined) {
        payload.supervisorQueue = Math.max(0, Number(payload.supervisorQueue) - KYU_TEST_COUNTS.supervisorQueue);
      }
    }
    if (payload && url.includes("/kyu/tableau-de-bord")) {
      const days = Number(new URL(url).searchParams.get("jours") ?? "30");
      const real = kyuDashboardWithoutTests(days);
      if (real) Object.assign(payload, real);
    }
    if (payload && url.includes("/admin/suivis/indicateurs")) {
      const real = followupKpisWithoutTests();
      if (real) Object.assign(payload, real);
    }
    if (payload && url.includes("/doleances/statistiques")) {
      const list = await context.request.get(`${BASE_URL}/api/v1/doleances`);
      if (list.ok()) {
        const items = (((await list.json()) as Json).data as Json[]).filter((g) => !isTestItem(g));
        const closed = items.filter((g) => ["RESOLVED", "REJECTED"].includes(g.status as string));
        const resolved = items.filter((g) => g.status === "RESOLVED");
        payload.total = items.length;
        payload.open = items.length - closed.length;
        payload.resolved = resolved.length;
        payload.resolutionRate = items.length ? Math.round((resolved.length / items.length) * 1000) / 10 : null;
        payload.overdueAcknowledgements = 0;
        if (closed.length === 0) payload.medianClosingDays = null;
        const byCategory: Record<string, number> = {};
        for (const g of items) byCategory[g.category as string] = (byCategory[g.category as string] ?? 0) + 1;
        payload.byCategory = byCategory;
      }
    }
    await route.fulfill({ response, json: body });
  });
}

// --- Outils de capture ------------------------------------------------------------------

export const captured: string[] = [];

export interface ShotOptions {
  fullPage?: boolean;
  /** Capture limitee a un element (carte, tableau...). */
  element?: Locator;
  /** Hauteur maximale d'une capture pleine page (px), pour garder une image lisible. */
  maxHeight?: number;
}

export async function settle(page: Page) {
  // Attend la disparition des squelettes de chargement (<Skeleton>, classe
  // `animate-pulse-soft` / `animate-pulse`) : sinon une page chargee cote client
  // peut etre photographiee dans son etat « chargement ».
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(250);
  for (const selector of [".animate-pulse-soft", ".animate-pulse"]) {
    await page
      .locator(selector)
      .first()
      .waitFor({ state: "detached", timeout: 10_000 })
      .catch(() => {});
  }
  await page.waitForTimeout(500);
}

/**
 * Pages rendues par le serveur (site public v1.8 : /verrous, /agenda, pages des guichets...) :
 * leurs donnees ne passent pas par le navigateur, le filtre des reponses de l'API ne les voit
 * pas. Les blocs (carte, ligne, element de liste) dont le texte trahit une donnee de test E2E
 * sont retires de la page avant la capture. Rien n'est modifie en base.
 */
export async function hideTestDom(page: Page) {
  await page
    .evaluate((source) => {
      const re = new RegExp(source, "i");
      const candidates = Array.from(document.querySelectorAll<HTMLElement>("main li, main tr, main article, main a, main [class*='rounded']"));
      // Du plus petit au plus grand : on retire le bloc le plus large qui ne contient que la donnee de test.
      candidates.sort((a, b) => a.innerText.length - b.innerText.length);
      for (const el of candidates) {
        if (!el.isConnected || !re.test(el.innerText)) continue;
        let target: HTMLElement = el;
        while (
          target.parentElement &&
          target.parentElement.tagName !== "MAIN" &&
          target.parentElement.innerText.length < target.innerText.length * 1.25 + 40
        ) {
          target = target.parentElement;
        }
        target.remove();
      }
    }, TEST_DATA.source)
    .catch(() => {});
}

export async function shoot(page: Page, name: string, options: ShotOptions = {}) {
  const path = join(OUT_DIR, `${name}.png`);
  await settle(page);
  await hideTestDom(page);
  if (options.element) {
    await options.element.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await options.element.screenshot({ path });
  } else if (options.fullPage) {
    // Agrandit la fenetre plutot que `fullPage` : un redimensionnement pendant la
    // capture relance l'animation des graphiques, photographies alors vides.
    const viewport = page.viewportSize()!;
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: viewport.width, height: Math.min(height, options.maxHeight ?? 2200) });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(2000);
    await page.screenshot({ path });
    await page.setViewportSize(viewport);
  } else {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path });
  }
  captured.push(name);
  const error = await pageError(page);
  console.log("  captured:", name, error ? `  /!\\ texte d'erreur visible : « ${error} »` : "");
}

/**
 * Capture de la zone qui va du haut de `from` au bas de `to` (meme colonne de la page),
 * par exemple une section de formulaire et les boutons qui la suivent.
 */
export async function shootRegion(page: Page, name: string, from: Locator, to: Locator, margin = 12) {
  const path = join(OUT_DIR, `${name}.png`);
  await settle(page);
  await from.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  if (!a || !b) throw new Error(`Zone introuvable pour ${name}`);
  const scroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
  const left = Math.max(0, Math.min(a.x, b.x) - margin);
  const right = Math.max(a.x + a.width, b.x + b.width) + margin;
  const top = Math.max(0, a.y + scroll.y - margin);
  const bottom = b.y + scroll.y + b.height + margin;
  await page.screenshot({ path, fullPage: true, clip: { x: left + scroll.x, y: top, width: right - left, height: bottom - top } });
  captured.push(name);
  console.log("  captured:", name);
}

/** Capture du haut d'un element tres long (rapport de resultats...), limitee a `maxHeight` pixels. */
export async function shootTop(page: Page, name: string, element: Locator, maxHeight = 1000) {
  const path = join(OUT_DIR, `${name}.png`);
  await settle(page);
  await element.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const box = await element.boundingBox();
  if (!box) throw new Error(`Element introuvable pour ${name}`);
  const scrollY = await page.evaluate(() => window.scrollY);
  await page.screenshot({
    path,
    fullPage: true,
    clip: { x: box.x, y: box.y + scrollY, width: box.width, height: Math.min(box.height, maxHeight) },
  });
  captured.push(name);
  console.log("  captured:", name);
}

/**
 * Remplace, sur une capture deja produite, le menu lateral par le menu actuel de l'espace :
 * meme compte, meme page (meme entree active), meme hauteur de fenetre. Sert aux captures
 * « pendant l'action » qui ne peuvent pas etre rejouees sans recreer les donnees (une note
 * scellee, une campagne close...) quand seul le menu de l'espace a change depuis ; le contenu
 * de la page reste celui de l'execution d'origine.
 */
export async function refreshSidebar(page: Page, name: string, path: string) {
  const file = join(OUT_DIR, `${name}.png`);
  const { width, height } = await sharp(file).metadata();
  if (!width || !height) throw new Error(`Capture illisible : ${name}`);
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width, height });
  await goto(page, path);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);
  const box = await page.locator("aside").first().boundingBox();
  if (!box) throw new Error(`Menu lateral introuvable sur ${path}`);
  const strip = await page.screenshot({ clip: { x: 0, y: 0, width: Math.ceil(box.x + box.width), height } });
  writeFileSync(file, await sharp(file).composite([{ input: strip, left: 0, top: 0 }]).png().toBuffer());
  await page.setViewportSize(viewport);
  console.log("  menu lateral actualise :", name);
}

/** Textes d'une page chargee en erreur (limite de debit, ressource absente). */
const ERROR_TEXTS = /Trop de requ[êe]tes|introuvable|Une erreur est survenue|Too Many Requests/i;

/** Verifie qu'aucun message d'erreur n'est affiche ; retourne le texte fautif sinon. */
export async function pageError(page: Page): Promise<string | null> {
  const text = await page.locator("main, body").first().innerText().catch(() => "");
  const match = text.match(ERROR_TEXTS);
  return match ? match[0] : null;
}

/** Delai minimal entre deux chargements de page d'un meme compte (limite de 50 requetes/min/utilisateur). */
export const PAGE_PACING_MS = Number(process.env.GUIDE_PAGE_PACING_MS ?? 2500);

export async function goto(page: Page, path: string, { allowError = false } = {}) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    await page.waitForTimeout(PAGE_PACING_MS);
    await page.goto(`${BASE_URL}${path}`, { waitUntil: "load" });
    await settle(page);
    const error = allowError ? null : await pageError(page);
    if (!error) break;
    console.warn(`  « ${error} » sur ${path} (essai ${attempt}) : nouvel essai dans 40 s`);
    await page.waitForTimeout(40_000);
  }
  // Fait defiler toute la page : les graphiques (Recharts) et les blocs animes
  // ne se dessinent qu'une fois visibles.
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += 500) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(1200);
}

export let lastLogin = 0;

/** Contexte authentifie : session reutilisee si encore valide, sinon connexion par l'interface (espacee). */
/** Derniere fenetre TOTP (30 s) utilisee par secret : le serveur refuse un code deja servi (anti-rejeu). */
const lastTotpStep = new Map<string, number>();

/** Code TOTP frais pour `secret`, en attendant la fenetre suivante si celle-ci a deja servi. */
export async function freshTotp(page: Page, secret: string): Promise<string> {
  const step = () => Math.floor(Date.now() / 30_000);
  if (lastTotpStep.get(secret) === step()) await page.waitForTimeout((step() + 1) * 30_000 - Date.now() + 700);
  lastTotpStep.set(secret, step());
  return totp(secret);
}

/**
 * Contexte authentifie. `mfaSecret` : comptes a double authentification obligatoire (tableaux de bord
 * internes, fonctions financieres) ; le code TOTP est calcule comme dans tests/support/internal.ts.
 */
export async function sessionFor(
  browser: Browser,
  email: string,
  password = DEMO_PASSWORD,
  mfaSecret?: string,
): Promise<{ context: BrowserContext; page: Page }> {
  const statePath = join(AUTH_DIR, `${email.replace(/[^a-z0-9]+/gi, "_")}.json`);
  if (existsSync(statePath)) {
    const context = await newContext(browser, statePath);
    const page = await context.newPage();
    await page.goto(`${BASE_URL}/tableau-de-bord`, { waitUntil: "load" });
    await page.waitForTimeout(2500);
    if (!page.url().includes("/connexion")) return { context, page };
    await context.close();
  }
  const context = await newContext(browser);
  const page = await context.newPage();
  for (let attempt = 1; attempt <= 3; attempt++) {
    const wait = 13_000 - (Date.now() - lastLogin);
    if (wait > 0) await page.waitForTimeout(wait);
    lastLogin = Date.now();
    await page.goto(`${BASE_URL}/connexion`, { waitUntil: "load" });
    await page.fill("#email", email);
    await page.fill("#password", password);
    await page.click('button[type="submit"]');
    if (mfaSecret) {
      const mfa = page.locator("#mfaCode");
      await mfa.waitFor({ state: "visible", timeout: 15_000 }).catch(() => {});
      if (await mfa.isVisible()) {
        await mfa.fill(await freshTotp(page, mfaSecret));
        await page.getByRole("button", { name: "Se connecter" }).click();
      }
    }
    await page.waitForURL((url) => !url.pathname.startsWith("/connexion"), { timeout: 15_000 }).catch(() => {});
    if (!page.url().includes("/connexion")) {
      await context.storageState({ path: statePath });
      await settle(page);
      return { context, page };
    }
    console.warn(`  connexion refusee pour ${email} (essai ${attempt}), nouvel essai dans 65 s`);
    await page.waitForTimeout(65_000);
  }
  throw new Error(`Connexion impossible : ${email}`);
}

export async function newContext(browser: Browser, storageState?: string) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 860 },
    storageState,
    locale: "fr-FR",
    reducedMotion: "reduce",
  });
  // Choix du bandeau cookies deja enregistre : le bandeau ne masque pas le bas des captures.
  await presetCookieConsent(context, BASE_URL);
  await installTestDataFilter(context);
  return context;
}

export function djangoShell(code: string): string {
  const python = process.env.BACKEND_PYTHON ?? join(ROOT, "backend/.venv/bin/python");
  return execFileSync(python, [join(ROOT, "backend/manage.py"), "shell", "-c", code], { cwd: join(ROOT, "backend"), encoding: "utf8" });
}

/** Lien « Ouvrir » de la ligne d'un tableau d'evaluations dont la grille est `grid`. */
export async function evaluationHref(page: Page, grid: string): Promise<string | null> {
  const row = page.locator("tr", { has: page.locator("td:first-child", { hasText: new RegExp(`^${grid}\\b`) }) }).first();
  if (!(await row.count())) return null;
  return row.locator("a").first().getAttribute("href");
}

export function cardByTitle(page: Page, title: string | RegExp): Locator {
  return page.locator("div.rounded-2xl").filter({ has: page.locator("h3", { hasText: title }) }).last();
}
