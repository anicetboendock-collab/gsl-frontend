"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";

const SPEC_URL = "/api/docs/openapi.json";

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
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let disposed = false;

    async function mount() {
      setState("loading");
      // Lecture prealable : sans specification lisible, Swagger UI n'afficherait qu'une erreur technique en anglais.
      const res = await fetch(SPEC_URL, { headers: { accept: "application/json" } });
      if (!res.ok) throw new Error(`${SPEC_URL} : ${res.status}`);
      const spec = (await res.json()) as { openapi?: string; swagger?: string } | null;
      if (!spec?.openapi && !spec?.swagger) throw new Error(`${SPEC_URL} : specification absente`);

      const [{ default: SwaggerUIBundle }, { default: SwaggerUIStandalonePreset }] = await Promise.all([
        import("swagger-ui-dist/swagger-ui-bundle.js"),
        import("swagger-ui-dist/swagger-ui-standalone-preset.js"),
      ]);

      if (disposed || !containerRef.current) return;

      SwaggerUIBundle({
        url: SPEC_URL,
        domNode: containerRef.current,
        deepLinking: true,
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
        plugins: [SwaggerUIBundle.plugins.DownloadUrl],
        layout: "StandaloneLayout",
      });
      setState("ready");
    }

    mount().catch(() => {
      if (!disposed) setState("error");
    });

    return () => {
      disposed = true;
    };
  }, [attempt]);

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
        {state === "loading" && (
          <p role="status" className="px-6 py-8 text-sm text-slate-600">
            Chargement de la documentation…
          </p>
        )}
        {state === "error" && (
          <div className="m-6 max-w-3xl space-y-4 rounded-lg bg-background p-4">
            <ServiceUnavailable>La documentation de l&apos;API est momentanément indisponible.</ServiceUnavailable>
            <Button type="button" onClick={() => setAttempt((n) => n + 1)}>
              Réessayer
            </Button>
          </div>
        )}
        <div ref={containerRef} id="swagger-ui" />
      </div>
    </>
  );
}
