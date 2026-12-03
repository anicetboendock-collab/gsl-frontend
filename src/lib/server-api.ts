import { cookies, headers } from "next/headers";
import { isBackendReachable } from "@/lib/offline-mock/backend-probe";
import { MOCK_PROBLEMS } from "@/lib/offline-mock/problems-mocks";
import { isSujetsPath } from "@/lib/offline-mock/sujets-closed";

/**
 * Appels a l'API Django depuis les Server Components. Le navigateur passe par
 * `/api/v1` (meme origine, Nginx ou rewrites Next) ; le serveur Next appelle
 * directement le backend (`API_INTERNAL_URL`) en retransmettant le cookie de
 * session, pour que les regles d'acces restent celles de l'API.
 *
 * En developpement seulement, si le backend Django est inaccessible, `serverApi`
 * bascule sur des donnees de demonstration. En production (`NODE_ENV=production`)
 * ce mode n'existe pas (meme regle que `src/middleware.ts`) : l'appel echoue et la
 * page appelante affiche un etat « indisponible » (try/catch ou `(public)/error.tsx`).
 */
const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:8000";

export class ServerApiNotFound extends Error {}

export async function serverApi<T>(path: string): Promise<T> {
  // La sonde n'est meme pas lancee en production.
  if (process.env.NODE_ENV !== "production" && !(await isBackendReachable())) {
    if (isSujetsPath(path)) throw new ServerApiNotFound(path);
    if (path.startsWith("/tco/verification/")) {
      // Charge a la demande : ce module embarque les gros jeux de calcul TCO.
      const { findTcoMockVerification } = await import("@/lib/offline-mock/tco-handler");
      const found = findTcoMockVerification(path.slice("/tco/verification/".length));
      if (!found) throw new ServerApiNotFound(path);
      return found as unknown as T;
    }
    return getOfflineMockData<T>(path);
  }

  const cookieHeader = (await cookies()).toString();
  const forwardedFor = (await headers()).get("x-forwarded-for");
  const res = await fetch(`${API_INTERNAL_URL}/api/v1${path}`, {
    cache: "no-store",
    headers: {
      accept: "application/json",
      ...(cookieHeader ? { cookie: cookieHeader } : {}),
      ...(forwardedFor ? { "x-forwarded-for": forwardedFor } : {}),
    },
  });
  if (res.status === 404) throw new ServerApiNotFound(path);
  if (!res.ok) throw new Error(`API ${path} : ${res.status}`);
  return ((await res.json()) as { data: T }).data;
}

function getOfflineMockData<T>(path: string): T {
  if (path.startsWith("/problematiques")) {
    const guichetId = new URLSearchParams(path.split("?")[1]).get("guichetId");
    return MOCK_PROBLEMS.filter((p) => !guichetId || p.guichetId === guichetId) as unknown as T;
  }

  if (path.startsWith("/guichets")) {
    const guichets = [
      {
        id: "g-ceida",
        code: "GCL-CEIDA",
        slug: "gcl-ceida",
        name: "Énergie, Électrification & Numérique",
        description: "Développement des solutions locales d'énergie et systèmes informatiques.",
        sector: "Énergie et Technologies",
        objectives: "Autonomie énergétique et souveraineté numérique",
        order: 1,
        isSensitive: false,
        englishName: "Energy and Digital Tech",
        importsText: "Équipements solaires, câbles",
        subjectsText: "Micro-réseaux et applications distribuées",
        disciplinesText: "Génie Électrique, Informatique",
        specialProvisions: "",
        callStatus: "OPEN",
        callPeriod: "2026-2027",
        tdrDownloadUrl: null,
        _count: { applications: 120, projects: 45, problems: 18 },
        subGuichets: [],
        resources: [],
        problems: [],
      },
      {
        id: "g-min",
        code: "GCL-MIN",
        slug: "gcl-min",
        name: "Mines, Métallurgie & Matériaux",
        description: "Valorisation locale des minerais stratégiques et sous-traitance industrielle.",
        sector: "Mines et Métallurgie",
        objectives: "Transformation locale du cuivre, cobalt et lithium",
        order: 2,
        isSensitive: false,
        englishName: "Mining and Metallurgy",
        importsText: "Réactifs chimiques, anodes",
        subjectsText: "Lixiviation douce et recyclage",
        disciplinesText: "Chimie, Métallurgie, Mines",
        specialProvisions: "",
        callStatus: "OPEN",
        callPeriod: "2026-2027",
        tdrDownloadUrl: null,
        _count: { applications: 240, projects: 88, problems: 34 },
        subGuichets: [],
        resources: [],
        problems: [],
      },
    ];
    const slug = path.split("?")[0]!.split("/")[2];
    if (!slug) return guichets as unknown as T;
    const found = guichets.find((g) => g.slug === slug);
    if (!found) throw new ServerApiNotFound(path);
    return found as unknown as T;
  }

  if (path === "/fiches/guichets") {
    return [
      {
        code: "GCL-CEIDA",
        slug: "gcl-ceida",
        name: "Énergie, Électrification & Numérique",
        isSensitive: false,
        misAJourLe: "2026-10-15",
        besoinsConfirmes: 18,
        pistes: 45,
      },
      {
        code: "GCL-MIN",
        slug: "gcl-min",
        name: "Mines, Métallurgie & Matériaux",
        isSensitive: false,
        misAJourLe: "2026-10-15",
        besoinsConfirmes: 34,
        pistes: 88,
      },
    ] as unknown as T;
  }

  if (path.startsWith("/articles") || path.startsWith("/actualites")) {
    const articles = [
      {
        id: "art-01",
        slug: "lancement-officiel-gcl-2026",
        title: "Lancement de la plateforme Génération Contenu Local",
        excerpt: "Le programme national GCL ouvre ses 12 guichets sectoriels.",
        content: "Détails du lancement officiel du programme en République démocratique du Congo.",
        publishedAt: "2026-09-01T10:00:00Z",
        author: { fullName: "Équipe GCL" },
        category: { name: "Actualités du programme" },
      },
    ];
    const slug = path.split("?")[0]!.split("/")[2];
    if (!slug) return articles as unknown as T;
    const article = articles.find((a) => a.slug === slug);
    if (!article) throw new ServerApiNotFound(path);
    return article as unknown as T;
  }

  if (path.startsWith("/appels-d-offres")) return [] as unknown as T;

  if (path.startsWith("/evenements/")) {
    const found = getOfflineMockData<{ events: { id: string }[] }>("/evenements").events.find((e) => path === `/evenements/${e.id}`);
    if (!found) throw new ServerApiNotFound(path);
    return found as unknown as T;
  }

  if (/^\/(projects\/events|evenements)(\?|$)/.test(path)) {
    return {
      events: [
        {
          id: "ev-01",
          name: "Campus Tour — UNIKIN 2026",
          type: "CONFÉRENCE",
          location: "Amphithéâtre Polytechnique UNIKIN",
          city: "Kinshasa",
          startDate: "2026-10-15T09:00:00Z",
          endDate: "2026-10-15T16:00:00Z",
          description: "Présentation des guichets et du parcours Mémoire-Projet.",
          programme: "Plénière, ateliers sectoriels et rencontres avec les mentors.",
          audiences: ["ETUDIANTS"],
          audienceLabel: "Étudiants & Chercheurs",
          speakers: [{ name: "Prof. Léonard Mabiala", role: "Secrétaire Général Académique" }],
          report: "",
          isPast: false,
        },
      ],
      cities: ["Kinshasa", "Lubumbashi", "Kolwezi"],
    } as unknown as T;
  }

  // Route sans donnees de demonstration : la page appelante affiche son etat « indisponible ».
  throw new Error(`Mode hors ligne : aucune donnée pour ${path}`);
}

// --- Formes renvoyees par les routes publiques ---------------------------------

export interface GuichetSummary {
  id: string;
  code: string;
  slug: string;
  name: string;
  description: string;
  sector: string | null;
  objectives: string | null;
  order: number;
  /** Guichet a dispositions particulieres (GCL-DSEC) : candidatures et verrous via l'Incubateur. */
  isSensitive: boolean;
  // Presentation publique (fiche B14 du dossier des contenus v1.8).
  englishName: string;
  importsText: string;
  subjectsText: string;
  disciplinesText: string;
  specialProvisions: string;
  callStatus: "OPEN" | "CLOSED";
  callPeriod: string;
  /** Lien du TDR officiel (ressource de type TDR televersee), sinon null : pas de bouton. */
  tdrDownloadUrl: string | null;
  /** Taille du TDR en octets (fiche B21 : chaque ligne indique la taille du fichier). */
  tdrSizeBytes?: number | null;
  _count: { applications: number; projects: number; problems: number };
}

export interface GuichetResourceItem {
  id: string;
  title: string;
  /** `TDR` : termes de reference officiels du guichet. */
  kind?: "TDR" | "OTHER";
  /** Lien de telechargement public (document PUBLIC et sain), sinon null. */
  downloadUrl: string | null;
  document: { mimeType: string; sizeBytes: number; originalName: string } | null;
}

export interface GuichetPublishedProblem {
  id: string;
  title: string;
  description: string;
  requiredSkills: string[] | null;
  deadline: string | null;
  budgetIndicative: string | number | null;
  company: { name: string };
  guichet?: { id: string; name: string; code: string; slug: string };
}

export interface GuichetDetail extends GuichetSummary {
  subGuichets: { id: string; name: string; description: string | null }[];
  resources: GuichetResourceItem[];
  /** Problematiques publiees du guichet (catalogue public). */
  problems: GuichetPublishedProblem[];
}

export interface ArticleSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  content: string;
  publishedAt: string | null;
  author: { fullName: string } | null;
  category: { name: string } | null;
}

export interface UniversitySummary {
  id: string;
  name: string;
  city: string | null;
  province: string | null;
  _count: { hubs: number; studentProfiles: number };
}

export interface HubSummary {
  id: string;
  name: string;
  city: string | null;
  province: string | null;
  university: { name: string };
  _count: { projects: number; events: number };
}

// --- Agenda des evenements (fiche B10) -------------------------------------------

export type EventAudience = "ETUDIANTS" | "PME" | "ENTREPRISES";

export interface PublicEvent {
  id: string;
  name: string;
  type: string;
  location: string | null;
  city: string;
  startDate: string;
  endDate: string | null;
  description: string | null;
  programme: string;
  audiences: EventAudience[];
  audienceLabel: string;
  /** Intervenants confirmes uniquement. */
  speakers: { name: string; role: string }[];
  /** Compte rendu, publie une fois l'evenement passe. */
  report: string;
  isPast: boolean;
}

export interface PublicEventList {
  events: PublicEvent[];
  cities: string[];
}
