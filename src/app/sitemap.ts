import type { MetadataRoute } from "next";
import { PUBLIC_ROUTES, languageAlternates } from "@/lib/seo";
import { ECOUTE_PAGE_PATH } from "@/lib/ecoute";
import { AGENDA_PAGES } from "@/lib/agenda-programme";
import { ACTUALITES_LISTE_PATH } from "@/lib/actualites";
import { EF_PUBLIC_ROUTES } from "@/lib/elle-fournit-public";
import { codedDocuments, resourceCodeHref } from "@/lib/resource-codes";

/** sitemap.xml : pages publiques du dossier des contenus v1.8 (et fiches des 12 guichets). */
const GUICHET_SLUGS = [
  "gcl-mvcs",
  "gcl-blas",
  "gcl-gic",
  "gcl-rait",
  "gcl-hgtt",
  "gcl-ceida",
  "gcl-dfic",
  "gcl-atrc",
  "gcl-hcrc",
  "gcl-smap",
  "gcl-sece",
  "gcl-dsec",
];

// Lot 1 (Sujets) : catalogue et fiches publiques, seulement si le module est ouvert (l'API repond 404 sinon).
async function sujetRoutes(): Promise<string[]> {
  const api = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:8000";
  const routes: string[] = [];
  try {
    for (let page = 1; page <= 10; page += 1) {
      const res = await fetch(`${api}/api/v1/sujets?pageSize=100&page=${page}`, { next: { revalidate: 3600 } });
      if (!res.ok) return page === 1 ? [] : routes;
      const body = (await res.json()) as { data: { items: { code: string }[]; total: number } };
      if (page === 1) routes.push("/sujets");
      routes.push(...body.data.items.map((s) => `/sujets/${encodeURIComponent(s.code)}`));
      if (page * 100 >= body.data.total) break;
    }
  } catch {
    return [];
  }
  return routes;
}

// Articles d'actualité publiés (/actualites/<slug>, lus depuis la section « Actualités » de la page d'accueil).
async function articleRoutes(): Promise<string[]> {
  const api = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:8000";
  try {
    const res = await fetch(`${api}/api/v1/actualites`, { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const body = (await res.json()) as { data: { slug: string }[] };
    return body.data.map((a) => `/actualites/${encodeURIComponent(a.slug)}`);
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const routes = [
    ...PUBLIC_ROUTES,
    // Liste des actualités (cahier des charges §4.1).
    ACTUALITES_LISTE_PATH,
    // Note GCL-SITE-2026-11-SM : page « Santé mentale et bien-être » (/ecoute).
    ECOUTE_PAGE_PATH,
    ...GUICHET_SLUGS.map((slug) => `/guichets/${slug}`),
    // Mise à jour du 13 novembre 2026 : pages d'événements (QR codes des affiches) et documents par code
    // (/ressources/<code>), sauf les documents en attente de validation.
    AGENDA_PAGES.capContenuLocal,
    AGENDA_PAGES.elleFournit,
    AGENDA_PAGES.localContentShareAward,
    // Note GCL-SITE-2026-11-EF : pages Elle Fournit en français, anglais et chinois.
    ...EF_PUBLIC_ROUTES,
    ...[...codedDocuments().values()].filter((d) => d.code && d.waiting !== "validation").map((d) => resourceCodeHref(d.code!)),
    ...(await sujetRoutes()), // Lot 1
    ...(await articleRoutes()),
  ];
  const absolute = (path: string) => `${base}${path === "/" ? "" : path}`;
  return routes.map((path) => {
    // Pages traduites : memes alternatives hreflang que les balises <link> de la page.
    const languages = languageAlternates(path);
    return {
      url: absolute(path),
      changeFrequency: path === "/appels-d-offres" || path === "/carrieres" || path === "/agenda" || path === "/verrous" || path === ACTUALITES_LISTE_PATH ? "weekly" : "monthly",
      priority: path === "/" ? 1 : 0.7,
      ...(languages
        ? { alternates: { languages: Object.fromEntries(Object.entries(languages).map(([lang, to]) => [lang, absolute(to)])) } }
        : {}),
    };
  });
}
