"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { query } from "@/components/public-forms/admin-kit";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { formatDate } from "@/lib/sujets";
import { NATURE_APPUI_LABELS, type FiltresSuivi, type OffreAppui } from "./api";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Offres d'appui reçues sur les sujets (encadreur, porteur, co-porteur, accueil des essais, contribution de partenaire),
 * faites depuis les tableaux de bord. Elles n'attribuent rien : le responsable de suivi prend contact. Périmètre vérifié
 * par l'API (responsable de suivi : sujets de ses guichets).
 */
function useOffres(params: Record<string, string>) {
  return useQuery({
    queryKey: ["sujets-suivi", "appuis", params],
    queryFn: async () => (await apiClient.get<{ items: OffreAppui[]; total: number }>(`/admin/sujets-suivi/appuis${query(params)}`)).data,
  });
}

function Offre({ o, avecSujet }: { o: OffreAppui; avecSujet: boolean }) {
  return (
    <li className="grid min-w-0 gap-2 p-4 md:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1.5fr)] md:items-start">
      <div className="min-w-0">
        {avecSujet && (
          <>
            <span className="block font-mono text-xs text-muted-foreground">
              {o.sujet.code}
              {o.sujet.guichet && ` · ${o.sujet.guichet}`}
            </span>
            <span className="block break-words text-sm font-medium text-foreground">{o.sujet.titre}</span>
          </>
        )}
        <div className="mt-1 flex flex-wrap gap-2">
          <Badge tone="primary">{o.natureLabel}</Badge>
          {o.statut === "RETIREE" && <Badge tone="muted">{o.statutLabel}</Badge>}
        </div>
      </div>
      <div className="min-w-0 text-sm">
        <span className="block font-medium text-foreground">{o.acteur.fullName}</span>
        {o.acteur.organisation && <span className="block text-xs text-muted-foreground">{o.acteur.organisation}</span>}
        <a href={`mailto:${o.acteur.email}`} className="focus-ring mt-1 inline-flex items-center gap-1 rounded text-xs text-primary hover:underline">
          <Mail className="h-3.5 w-3.5" aria-hidden /> {o.acteur.email}
        </a>
      </div>
      <div className="min-w-0 text-xs text-muted-foreground">
        {o.contributions.length > 0 && <span className="block">Contributions : {o.contributions.map((c) => c.label).join(", ")}</span>}
        {o.message && <span className="block whitespace-pre-line break-words text-foreground">{o.message}</span>}
        <span className="block">Le {formatDate(o.modifieLe, true)}</span>
      </div>
    </li>
  );
}

/** Onglet « Offres d'appui » du tableau de suivi : mêmes filtres que le tableau, plus la nature et l'état de l'offre. */
export function AppuisPanel({ filtres }: { filtres: FiltresSuivi }) {
  const [nature, setNature] = useState("");
  const [statutAppui, setStatutAppui] = useState("ACTIVE");
  // Le statut de validation (colonne M) est calculé ligne à ligne : il ne filtre pas les offres.
  const { data, isLoading, error } = useOffres({ ...filtres, statutSuivi: "", nature, statutAppui });
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0">
            <Label htmlFor="appui-nature">Nature de l&apos;offre</Label>
            <Select id="appui-nature" value={nature} onChange={(e) => setNature(e.target.value)}>
              <option value="">Toutes les natures</option>
              {Object.entries(NATURE_APPUI_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="appui-statut">État</Label>
            <Select id="appui-statut" value={statutAppui} onChange={(e) => setStatutAppui(e.target.value)}>
              <option value="ACTIVE">Offres en cours</option>
              <option value="RETIREE">Offres retirées</option>
              <option value="TOUS">Toutes</option>
            </Select>
          </div>
        </CardContent>
      </Card>
      {isLoading ? (
        <Skeleton className="h-64" />
      ) : error ? (
        <EmptyState title="Offres indisponibles" description={errorMessage(error)} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="Aucune offre d'appui" description="Aucune offre ne correspond aux filtres sur les sujets de votre périmètre." />
      ) : (
        <Card className="overflow-hidden">
          <p className="border-b border-border px-4 py-2 text-sm text-muted-foreground" data-testid="appuis-total">
            {data.total} offre(s){data.total > data.items.length && `, ${data.items.length} affichées (affinez les filtres)`}
          </p>
          <ul className="divide-y divide-border">
            {data.items.map((o) => (
              <Offre key={o.id} o={o} avecSujet />
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

/** Offres en cours sur un sujet, dans le détail d'une ligne du tableau. */
export function AppuisSujet({ code }: { code: string }) {
  const { data, isLoading, isError, error, refetch } = useOffres({ sujet: code });
  if (isLoading) return <Skeleton className="h-16" />;
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-medium text-muted-foreground">Offres d&apos;appui en cours</h3>
      {isError && !data ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : !data || data.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune offre d&apos;encadrement, de portage, d&apos;accueil ou de contribution.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
          {data.items.map((o) => (
            <Offre key={o.id} o={o} avecSujet={false} />
          ))}
        </ul>
      )}
    </div>
  );
}
