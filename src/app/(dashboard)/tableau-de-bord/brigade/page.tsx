"use client";

import { useQueries } from "@tanstack/react-query";
import { Smartphone, WifiOff } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { CampaignStatusBadge, PageHeader } from "@/components/arbitrage/badges";
import { errorMessage, useCampaigns } from "@/components/arbitrage/queries";
import type { CampaignDetail } from "@/lib/arbitrage";

/**
 * Page web minimale des brigades : la collecte se fait dans l'application
 * mobile hors ligne (GPS, photos, empreinte du formulaire). Ici, seulement
 * les campagnes affectees et leur avancement.
 */
export default function BrigadePage() {
  const campaigns = useCampaigns();
  const details = useQueries({
    queries: (campaigns.data ?? []).map((c) => ({
      queryKey: ["arbitrage", "campagnes", c.id],
      queryFn: async () => (await apiClient.get<CampaignDetail>(`/collecte/campagnes/${c.id}`)).data ?? null,
    })),
  });

  return (
    <div className="space-y-8">
      <PageHeader title="Brigade de collecte" description="Baromètre citoyen d'acceptabilité communautaire (IAC)." />
      <Card>
        <CardContent className="grid gap-4 p-5 sm:grid-cols-2">
          <div className="flex items-start gap-3">
            <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <p className="text-sm text-muted-foreground">
              <strong className="text-foreground">La collecte se fait dans l&apos;application mobile GCL Collecte.</strong> Connectez-vous
              avec ce même compte : chaque formulaire y est géolocalisé, photographié et scellé avant envoi.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <p className="text-sm text-muted-foreground">
              L&apos;application fonctionne hors ligne ; synchronisez dès que le réseau revient. Un formulaire hors du périmètre,
              imprécis (GPS) ou sans photos est refusé à la synchronisation.
            </p>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Campagnes ouvertes qui vous sont affectées</CardTitle>
        </CardHeader>
        <CardContent>
          {campaigns.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : campaigns.isError ? (
            <EmptyState title="Campagnes indisponibles" description={errorMessage(campaigns.error)} />
          ) : (campaigns.data ?? []).length === 0 ? (
            <EmptyState title="Aucune campagne ouverte" description="L'administration vous affectera à une campagne avant son ouverture." />
          ) : (
            <ul className="space-y-4">
              {campaigns.data!.map((c, i) => {
                const p = details[i]?.data?.progress;
                const pct = p ? Math.min(100, Math.round((p.households / Math.max(1, c.minHouseholds)) * 100)) : 0;
                return (
                  <li key={c.id} className="rounded-xl border border-border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-foreground">{c.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {c.entityName} · période {c.period} {c.territory && `· ${c.territory}`}
                        </p>
                      </div>
                      <CampaignStatusBadge status={c.status} />
                    </div>
                    <CardDescription className="mt-3">
                      Chefferies : {c.chefferies.join(", ")} · au moins {c.minPhotos} photo(s) par formulaire · précision GPS ≤{" "}
                      {c.maxGpsAccuracyM} m
                    </CardDescription>
                    {p && (
                      <div className="mt-3">
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>
                            {p.households} / {c.minHouseholds} ménages · {p.chefferies} / {c.minChefferies} chefferies
                          </span>
                          <span>{p.quorumReached ? "Quorum atteint" : `${pct} %`}</span>
                        </div>
                        <div className="mt-1 h-2 rounded-full bg-surface-muted">
                          <div className="h-2 rounded-full bg-primary" style={{ width: `${pct}%` }} />
                        </div>
                        {p.rejected > 0 && <p className="mt-1 text-xs text-warning">{p.rejected} formulaire(s) refusé(s) à la synchronisation.</p>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
