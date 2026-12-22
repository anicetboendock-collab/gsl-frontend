"use client";

import Link from "next/link";
import { ArrowRight, Download, Wrench } from "lucide-react";
import { SPACE_BASE, type DashboardSpace } from "@/lib/dashboard";
import { useYourTools } from "@/components/dashboard/your-tools-page";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Section « Outils » de la vue d'ensemble : les outils du profil deja integres a la plateforme (lien direct,
 * fichiers de reference), lus dans la rubrique « Vos outils » (`/tableau-de-bord/<espace>/outils`, textes du
 * dossier v7.5 servis par le serveur), avec un lien vers la rubrique complete. Chaque utilisateur ne voit
 * que les outils de son profil.
 */
export function ToolsPanel({ space }: { space: DashboardSpace }) {
  const query = useYourTools(space);
  const tools = (query.data?.cards ?? []).filter((c) => c.integrated);
  if (query.isError && !query.data) return <LoadError error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data) return null;
  const rubrique = `${SPACE_BASE[space]}/outils`;
  return (
    <Card data-testid="dashboard-tools">
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle>Outils</CardTitle>
        <Link href={rubrique} className="focus-ring inline-flex items-center gap-1 rounded text-sm font-medium text-[var(--dash-soft-fg)] hover:underline">
          Vos outils : ce que mesure chacun
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </CardHeader>
      <CardContent>
        {tools.length === 0 ? (
          <p className="text-sm text-muted-foreground">Vos outils sont en cours d&apos;intégration à la plateforme.</p>
        ) : (
          <ul className="grid auto-rows-fr gap-3 md:grid-cols-2">
            {tools.map((tool) => (
              <li key={tool.code} className="flex min-w-0 flex-col rounded-xl border border-border transition-all hover:border-[var(--dash-soft-border)] hover:shadow-xs">
                <Link
                  href={tool.href ?? rubrique}
                  className="focus-ring group flex min-w-0 flex-1 items-start gap-3 rounded-xl p-4 transition-colors hover:bg-[var(--dash-soft)]/40"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--dash-soft-border)] bg-[var(--dash-soft)] text-[var(--dash-soft-fg)]">
                    <Wrench className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground [overflow-wrap:anywhere]">{tool.fullTitle}</span>
                      {tool.isNew && <Badge tone="primary">Nouveau</Badge>}
                    </span>
                    <span className="mt-1 block text-xs text-muted-foreground">{tool.rubriques[1]?.text}</span>
                    {tool.status && <span className="mt-1 block text-xs font-medium text-foreground">{tool.status}</span>}
                    {tool.indicativeNotice && <span className="mt-1.5 block text-xs italic text-muted-foreground">{tool.indicativeNotice}</span>}
                  </span>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--dash-soft-fg)]" aria-hidden />
                </Link>
                {tool.downloads.length > 0 && (
                  <div className="flex flex-col gap-1 border-t border-border px-4 py-2.5">
                    {tool.downloads.map((d) => (
                      <a
                        key={d.href}
                        href={d.href}
                        download
                        className="focus-ring inline-flex min-w-0 items-center gap-1.5 rounded text-xs font-medium text-[var(--dash-soft-fg)] hover:underline"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span className="min-w-0 [overflow-wrap:anywhere]">{d.label}</span>
                      </a>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
