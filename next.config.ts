import type { NextConfig } from "next";

/**
 * INFRA-06 / WEB-03: baseline security headers, applied as defense-in-depth.
 * Content-Security-Policy itself is set in `src/middleware.ts` (see the
 * comment there for why it is a static policy rather than per-request nonces).
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    // camera=(self) : capture des pieces et de la video de presence du KYU (KYU-CAP-01, VID-05),
    // sur la meme origine uniquement ; microphone toujours interdit (video sans piste audio, VID-03).
    key: "Permissions-Policy",
    value:
      "camera=(self), microphone=(), geolocation=(self), payment=(), usb=(), interest-cohort=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  // Masque la pastille "N" de dev-mode (build activity / issues) en bas a
  // gauche de l'ecran : purement un outil de dev Next.js, n'existe jamais en
  // production, mais polluait les captures d'ecran du guide utilisateur.
  devIndicators: false,
  // Dossier des contenus v1.8 (Partie A, section 2) : les balises meta (description, viewport,
  // couleur de theme) ne doivent jamais apparaitre dans le corps de la page. Les metadonnees sont
  // donc toujours rendues de facon bloquante dans <head>, pour tous les agents (pas de metadonnees
  // « en flux » inserees dans <body>).
  htmlLimitedBots: /.*/,
  images: {
    // 90 : affiches (texte fin) ; 75 : valeur par defaut.
    qualities: [75, 90],
    remotePatterns: [
      {
        protocol: "https",
        hostname: process.env.STORAGE_PUBLIC_HOSTNAME || "localhost",
      },
    ],
  },
  // Dossier des contenus v1.8 : anciennes adresses du site public redirigees (301) vers la page
  // la plus proche ; anciens sigles de guichets renommes (ACBA, SSGH, MSPS, TREVT) ou rattaches
  // (IHGE -> GIC, WASH -> HCRC).
  async redirects() {
    const guichets: Record<string, string> = {
      "gcl-acba": "gcl-ceida",
      "gcl-ssgh": "gcl-sece",
      "gcl-msps": "gcl-smap",
      "gcl-trevt": "gcl-hgtt",
      "gcl-ihge": "gcl-gic",
      "gcl-wash": "gcl-hcrc",
    };
    return [
      { source: "/parcours", destination: "/etudiants-chercheurs", statusCode: 301 },
      // Ancienne page de verification LSO par empreinte : remplacee par /lso/verifier/{numero} (GCL-LSO-2026-01-DEV, section 6).
      { source: "/lso/verification/:valeur", destination: "/lso/verifier/:valeur", statusCode: 301 },
      { source: "/en", destination: "/en/international-desk", statusCode: 301 },
      // Note GCL-SITE-2026-11-BAR : « Déposer une doléance » devient « Faire entendre votre voix » (Baromètre citoyen).
      // La chaîne de requête (?code=DOL-…) est transmise telle quelle : les anciens liens de suivi restent valables.
      { source: "/doleances", destination: "/barometre/faire-entendre-votre-voix", statusCode: 301 },
      { source: "/doleances/suivi", destination: "/barometre/suivi", statusCode: 301 },
      // Note GCL-SITE-2026-11-AO : la page « Appels d'offres » remplace la liste « Actualités ». Les articles restent
      // lisibles à /actualites/<slug> (demande du 19 novembre 2026 : section « Actualités » de la page d'accueil).
      { source: "/actualites", destination: "/appels-d-offres", statusCode: 301 },
      // Ancienne page « Santé mentale et bien-être » : servie à /ecoute depuis le 19 novembre 2026.
      { source: "/sante-mentale", destination: "/ecoute", statusCode: 301 },
      ...Object.entries(guichets).map(([from, to]) => ({
        source: `/guichets/${from}`,
        destination: `/guichets/${to}`,
        statusCode: 301 as const,
      })),
    ];
  },
  // Le navigateur appelle toujours `/api/*` sur la meme origine : en production
  // Nginx route ce prefixe vers Django ; en developpement et en recette locale,
  // Next.js relaie lui-meme les requetes vers le backend.
  async rewrites() {
    const api = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:8000";
    return [
      { source: "/api/v1/:path*", destination: `${api}/api/v1/:path*` },
      { source: "/api/docs/openapi.json", destination: `${api}/api/docs/openapi.json` },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        // API responses: never cache, never leak framework fingerprint (INFRA-08)
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "Pragma", value: "no-cache" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
  eslint: {
    ignoreDuringBuilds: false,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
};

export default nextConfig;
