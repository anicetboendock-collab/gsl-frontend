"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, MapPin } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { fmtDate, type Dimanche, type EgliseResume, type Tradition } from "@/lib/dcl";
import { Input } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { H3 } from "@/components/public/ui";

/** Calendrier de l'année de la tradition : rendez-vous mensuels et levées de fonds (GET /dcl/dimanches). */
export function TraditionCalendar({ tradition }: { tradition: Tradition }) {
  const year = new Date().getFullYear();
  const [annee, setAnnee] = useState(year);
  const query = useQuery({
    queryKey: ["dcl", "dimanches", tradition, annee],
    queryFn: async () => (await apiClient.get<Dimanche[]>(`/dcl/dimanches?tradition=${tradition}&annee=${annee}`)).data ?? [],
  });
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <H3 className="text-xl">Calendrier {annee}</H3>
        <div className="flex gap-2 text-sm">
          {[year, year + 1].map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => setAnnee(y)}
              aria-pressed={annee === y}
              className={`focus-ring rounded-md border px-3 py-1.5 ${annee === y ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
            >
              {y}
            </button>
          ))}
        </div>
      </div>
      {query.isLoading ? (
        <Skeleton className="mt-4 h-48" />
      ) : query.isError ? (
        <p className="mt-4 text-sm text-muted-foreground">
          Le calendrier n&apos;a pas pu être chargé.{" "}
          <button type="button" className="focus-ring font-medium text-primary underline" onClick={() => void query.refetch()}>
            Réessayer
          </button>
        </p>
      ) : (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {(query.data ?? []).map((d) => (
            <li
              key={`${d.type}-${d.date}`}
              className={`flex items-start gap-3 rounded-lg border p-3 text-sm ${d.type === "LEVEE_FONDS" ? "bg-accent-50" : "border-border bg-surface"} ${d.date < today ? "opacity-60" : ""}`}
            >
              <CalendarDays aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block font-semibold text-foreground">{fmtDate(d.date)}</span>
                <span className="block text-muted-foreground">
                  {d.type === "LEVEE_FONDS" ? `Levée de fonds ${d.trimestre}` : "Rendez-vous mensuel"}
                  {d.egliseHote ? ` · ${d.egliseHote.nom}` : ""}
                </span>
                {d.type === "LEVEE_FONDS" && d.clotureSoumissions && (
                  <span className="block text-xs text-muted-foreground">Clôture des soumissions : {fmtDate(d.clotureSoumissions)}</span>
                )}
                {d.theme && <span className="block text-xs text-muted-foreground">{d.theme}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Communautés partenaires actives de la tradition (jamais leur code). */
export function PartnerCommunities({ tradition }: { tradition: Tradition }) {
  const [q, setQ] = useState("");
  const query = useQuery({
    queryKey: ["dcl", "eglises", tradition],
    queryFn: async () => (await apiClient.get<EgliseResume[]>(`/dcl/eglises?tradition=${tradition}`)).data ?? [],
  });
  const rows = (query.data ?? []).filter((e) => !q || `${e.nom} ${e.ville} ${e.denomination}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="max-w-4xl">
      <H3 className="text-xl">Communautés partenaires</H3>
      <Input className="mt-3 max-w-sm" placeholder="Rechercher par nom ou ville" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher une communauté" />
      {query.isLoading ? (
        <Skeleton className="mt-4 h-24" />
      ) : query.isError ? (
        <p role="alert" className="mt-4 text-sm text-muted-foreground">
          La liste des communautés n&apos;a pas pu être chargée.{" "}
          <button type="button" className="focus-ring font-medium text-primary underline" onClick={() => void query.refetch()}>
            Réessayer
          </button>
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Aucune communauté partenaire active pour le moment.</p>
      ) : (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {rows.map((e) => (
            <li key={e.id} className="rounded-lg border border-border bg-surface p-3 text-sm">
              <span className="block font-semibold text-foreground">{e.nom}</span>
              <span className="flex items-center gap-1 text-muted-foreground">
                <MapPin aria-hidden className="h-3.5 w-3.5" />
                {e.denomination} · {e.ville}
                {e.commune ? `, ${e.commune}` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
