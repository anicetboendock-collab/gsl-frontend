import { existsSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { EF_PUBLIC_ROUTES } from "@/lib/elle-fournit-public";
import { isProtectedPath } from "@/lib/role-routes";
import { PUBLIC_ROUTES, TRANSLATED_PAGES, languageAlternates, pageMetadata } from "@/lib/seo";

const PUBLIC_DIR = fileURLToPath(new URL("../app/(public)", import.meta.url));

/** Adresses des pages d'un dossier de langue (/en, /zh), la racine (simple redirection) exclue. */
function pagesUnder(lang: "en" | "zh"): string[] {
  return readdirSync(join(PUBLIC_DIR, lang), { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(`${sep}page.tsx`))
    .map((file) => `/${relative(PUBLIC_DIR, join(PUBLIC_DIR, lang, file, "..")).split(sep).join("/")}`);
}

const translated = [...pagesUnder("en"), ...pagesUnder("zh")];

describe("alternatives de langue", () => {
  it("chaque page /en et /zh appartient à un groupe et figure au sitemap", () => {
    expect(translated.length).toBeGreaterThanOrEqual(10);
    for (const path of translated) {
      expect(languageAlternates(path), path).toBeDefined();
      expect([...PUBLIC_ROUTES, ...EF_PUBLIC_ROUTES], path).toContain(path);
    }
  });

  it("aucun lien cassé entre langues, français par défaut, clés cohérentes avec l'adresse", () => {
    for (const group of TRANSLATED_PAGES) {
      expect(group["x-default"]).toBe(group.fr);
      expect(group.en).toMatch(/^\/en\//);
      if (group["zh-Hans"]) expect(group["zh-Hans"]).toMatch(/^\/zh\//);
      for (const path of Object.values(group)) {
        expect(existsSync(join(PUBLIC_DIR, path, "page.tsx")), path).toBe(true);
        // Réciprocité : toutes les versions annoncent le même groupe.
        expect(languageAlternates(path)).toEqual(group);
      }
    }
  });

  it("pageMetadata : canonique propre à la page, hreflang seulement si une traduction existe", () => {
    const en = pageMetadata({ title: "t", description: "d", path: "/en/guichet-brevets", locale: "en_GB" });
    expect(en.alternates).toEqual({
      canonical: "/en/guichet-brevets",
      languages: { fr: "/guichet-brevets", en: "/en/guichet-brevets", "x-default": "/guichet-brevets" },
    });
    expect(pageMetadata({ title: "t", description: "d", path: "/pme" }).alternates).toEqual({ canonical: "/pme" });
  });

  it("métadonnées des pages /en et /zh : titre, description, canonique, langue Open Graph", async () => {
    for (const path of translated) {
      const { metadata } = await import(/* @vite-ignore */ `../app/(public)${path}/page.tsx`);
      expect(metadata.title, path).toBeTruthy();
      expect(metadata.description, path).toBeTruthy();
      expect(metadata.alternates.canonical).toBe(path);
      expect(metadata.alternates.languages).toEqual(languageAlternates(path));
      expect(metadata.openGraph.locale).toBe(path.startsWith("/zh/") ? "zh_CN" : "en_GB");
    }
  }, 30_000);
});

describe("indexation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("sitemap : aucune page privée, alternatives absolues des pages traduites", async () => {
    vi.stubEnv("APP_URL", "https://exemple.test/");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("API absente")));
    const entries = await sitemap();
    const paths = entries.map((e) => new URL(e.url).pathname);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths.filter(isProtectedPath)).toEqual([]);
    expect(paths.filter((p) => /^\/(connexion|inscription|mot-de-passe-oublie|reinitialiser|verifier-email)(\/|$)/.test(p))).toEqual([]);
    const zh = entries.find((e) => e.url === "https://exemple.test/zh/elle-fournit");
    expect(zh?.alternates?.languages).toEqual({
      fr: "https://exemple.test/elle-fournit",
      en: "https://exemple.test/en/elle-fournit",
      "zh-Hans": "https://exemple.test/zh/elle-fournit",
      "x-default": "https://exemple.test/elle-fournit",
    });
    expect(entries.find((e) => e.url === "https://exemple.test/pme")?.alternates).toBeUndefined();
  });

  it("robots.txt : sitemap annoncé, aucun chemin privé listé (audit F5)", () => {
    vi.stubEnv("APP_URL", "https://exemple.test");
    expect(robots()).toEqual({ rules: [{ userAgent: "*", allow: "/" }], sitemap: "https://exemple.test/sitemap.xml" });
  });

  it("pages d'authentification : non indexées", async () => {
    const { metadata } = await import("@/app/(auth)/layout");
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });
});
