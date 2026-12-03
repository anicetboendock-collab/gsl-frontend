"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { CANAL_PAGE_LABELS } from "@/lib/canal-public";
import { Skeleton } from "@/components/ui/misc";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

/**
 * Statistiques des canaux d'accès du Guichet Brevets et de la Réserve des ingénieurs (note GCL-SITE-2026-11-RIT,
 * chapitres 1.1 et 2.3), affichées dans l'onglet « Canaux » de l'administration Elle Fournit. Route GET /admin/canaux,
 * permission `reporting:read-all` (ADMIN) : si elle manque, un message remplace le tableau.
 */
interface PageCanalStat {
  canal: string;
  label: string;
  known: boolean;
  targetPage: string;
  visits: number;
  visitsByPage: Record<string, number>;
  engineerDossiers: number;
  engineerSubmitted: number;
}

export function PageCanalStats() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "canaux"],
    queryFn: async () => (await apiClient.get<PageCanalStat[]>("/admin/canaux")).data ?? [],
    retry: false,
  });
  return (
    <section className="space-y-3" aria-labelledby="canaux-guichet-brevets" data-testid="admin-canaux-pages">
      <h2 id="canaux-guichet-brevets" className="font-display text-lg font-semibold text-heading">
        Guichet Brevets et Réserve des ingénieurs
      </h2>
      <p className="max-w-3xl text-sm text-muted-foreground">
        Visites de /guichet-brevets, /en/guichet-brevets et /reserve-ingenieurs arrivées par une adresse ?canal= (QR code de
        chaque document), comptées une fois par session de navigation, et dossiers de la Réserve des ingénieurs venus de
        chaque canal (commencés et soumis). Les inscriptions de détenteurs de technologies par canal ne sont pas encore
        comptées.
      </p>
      {isLoading ? (
        <Skeleton className="h-40" />
      ) : isError && !isRefusal(error) ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : isError ? (
        <p className="text-sm text-muted-foreground">Statistiques indisponibles pour votre compte (permission « reporting:read-all »).</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <caption className="sr-only">Statistiques par canal du Guichet Brevets et de la Réserve des ingénieurs</caption>
            <thead className="bg-surface-muted text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2">
                  Canal
                </th>
                <th scope="col" className="px-3 py-2">
                  Page visée
                </th>
                <th scope="col" className="px-3 py-2">
                  Visites
                </th>
                <th scope="col" className="px-3 py-2">
                  Dossiers Réserve
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(data ?? []).map((s) => (
                <tr key={s.canal}>
                  <th scope="row" className="px-3 py-2 font-medium">
                    <span className="font-mono">{s.canal}</span> · {s.label}
                  </th>
                  <td className="px-3 py-2">{CANAL_PAGE_LABELS[s.targetPage] ?? "-"}</td>
                  <td className="px-3 py-2">
                    {s.visits}
                    <span className="block text-xs text-muted-foreground">
                      {Object.entries(s.visitsByPage)
                        .filter(([, n]) => n)
                        .map(([page, n]) => `${CANAL_PAGE_LABELS[page] ?? page} : ${n}`)
                        .join(" · ")}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    {s.engineerSubmitted} soumis
                    <span className="block text-xs text-muted-foreground">{s.engineerDossiers} commencés</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
