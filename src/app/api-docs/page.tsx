"use client";

import { useEffect, useRef } from "react";

/**
 * API-01 : rend la specification OpenAPI (/api/docs/openapi.json) via
 * Swagger UI. Page top-level volontairement en dehors des groupes de routes
 * (public)/(dashboard) pour ne pas heriter du navbar/footer marketing ni du
 * shell tableau de bord - c'est un outil de documentation technique, pas une
 * page du site.
 *
 * `swagger-ui-dist` est un bundle UMD pense pour <script> classique, pas un
 * composant React : on l'importe dynamiquement cote client (aucune
 * dependance SSR) et on le monte manuellement dans le noeud du DOM ref.
 */
export default function ApiDocsPage() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let disposed = false;

    async function mount() {
      const [{ default: SwaggerUIBundle }, { default: SwaggerUIStandalonePreset }] = await Promise.all([
        import("swagger-ui-dist/swagger-ui-bundle.js"),
        import("swagger-ui-dist/swagger-ui-standalone-preset.js"),
      ]);

      if (disposed || !containerRef.current) return;

      SwaggerUIBundle({
        url: "/api/docs/openapi.json",
        domNode: containerRef.current,
        deepLinking: true,
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
        plugins: [SwaggerUIBundle.plugins.DownloadUrl],
        layout: "StandaloneLayout",
      });
    }

    void mount();

    return () => {
      disposed = true;
    };
  }, []);

  return (
    <>
      {/* Copie statique ponctuelle de node_modules/swagger-ui-dist/swagger-ui.css
          dans public/ (et non un import CSS classique) : le bundler Next.js
          ne gere pas proprement l'import d'un fichier .css brut depuis les
          dependances node_modules pour ce paquet. Ce n'est pas une etape de
          build - a re-copier manuellement si swagger-ui-dist est mis a jour. */}
      {/* eslint-disable-next-line @next/next/no-css-tags -- feuille de style statique servie depuis /public, hors du pipeline CSS de Next.js (voir commentaire ci-dessus). */}
      <link rel="stylesheet" href="/swagger-ui.css" />
      <div className="min-h-screen bg-white">
        <header className="border-b border-slate-200 bg-slate-900 px-6 py-4">
          <h1 className="text-lg font-semibold text-white">Documentation API · GCL Platform</h1>
          <p className="text-sm text-slate-300">
            Specification OpenAPI 3.0 generee a partir des schemas reels de l&apos;API (/api/v1). Source brute :{" "}
            <a href="/api/docs/openapi.json" className="underline">
              /api/docs/openapi.json
            </a>
            .
          </p>
        </header>
        <div ref={containerRef} id="swagger-ui" />
      </div>
    </>
  );
}
