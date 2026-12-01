"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Building2, FlaskConical, Landmark, Mail } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { STEP_TONE, type DirectoryEntry } from "@/lib/followup";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { filterDirectory } from "@/lib/suivi-memoire-logic";
import { EmptyState, Skeleton } from "@/components/ui/misc";

const KINDS = {
  UNIVERSITE: { label: "Université", icon: Landmark },
  ENTREPRISE: { label: "Entreprise", icon: Building2 },
  CENTRE: { label: "Centre de recherche", icon: FlaskConical },
} as const;

/** Annuaire des interlocuteurs par université, entreprise et centre de recherche, avec les projets communs. */
export default function SuiviMemoireDirectoryPage() {
  const [kind, setKind] = useState("");
  const [search, setSearch] = useState("");
  const { data: all, isLoading, isError } = useQuery({
    queryKey: ["suivi-memoire", "annuaire", kind],
    queryFn: async () => (await apiClient.get<DirectoryEntry[]>(`/suivi-memoire/annuaire${kind ? `?type=${kind}` : ""}`)).data ?? [],
    retry: false,
  });
  const data = all ? filterDirectory(all, search) : all;
  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Annuaire des interlocuteurs</h1>
          <p className="mt-1 text-sm text-muted-foreground">Données personnelles réservées au suivi : consultation journalisée.</p>
        </div>
        <div className="grid w-full gap-3 sm:w-auto sm:grid-cols-2">
          <div className="min-w-0 sm:w-64">
            <Label htmlFor="directory-search">Recherche</Label>
            <Input id="directory-search" type="search" placeholder="Nom, projet, interlocuteur" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="min-w-0 sm:w-64">
            <Label htmlFor="directory-kind">Type d&apos;organisation</Label>
            <Select id="directory-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">Toutes</option>
              <option value="UNIVERSITE">Universités</option>
              <option value="ENTREPRISE">Entreprises</option>
              <option value="CENTRE">Centres de recherche</option>
            </Select>
          </div>
        </div>
      </div>
      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : isError ? (
        <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
          L&apos;annuaire n&apos;a pas pu être chargé. Actualisez la page ou réessayez plus tard.
        </p>
      ) : !data || data.length === 0 ? (
        <EmptyState
          title="Aucun interlocuteur"
          description={search.trim() ? "Aucun interlocuteur ne correspond à cette recherche." : "L'annuaire se remplit avec les projets suivis."}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.map((entry) => {
            const meta = KINDS[entry.kind];
            const Icon = meta.icon;
            return (
              <Card key={`${entry.kind}-${entry.id}`}>
                <CardHeader>
                  <CardTitle className="flex items-start gap-2 text-base">
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{entry.name}</span>
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {meta.label} · {entry.projectCount} projet{entry.projectCount > 1 ? "s" : ""} commun{entry.projectCount > 1 ? "s" : ""}
                  </p>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ul className="space-y-1 text-sm">
                    {entry.contacts.map((c) => (
                      <li key={`${c.name}-${c.role}`} className="flex flex-col sm:flex-row sm:flex-wrap sm:gap-2">
                        <span className="font-medium text-foreground">{c.name}</span>
                        <span className="text-muted-foreground">{c.role}</span>
                        {c.email && (
                          <a href={`mailto:${c.email}`} className="inline-flex min-w-0 items-center gap-1 text-primary-700 hover:underline [overflow-wrap:anywhere]">
                            <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden /> {c.email}
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                  <ul className="divide-y divide-border border-t border-border text-sm">
                    {entry.projects.map((p) => (
                      <li key={p.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between">
                        <Link href={`/suivi-memoire/projets/${p.id}`} className="min-w-0 font-medium text-primary-700 hover:underline [overflow-wrap:anywhere]">
                          {p.title}
                        </Link>
                        <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          {p.scholarName}
                          <Badge tone={STEP_TONE[p.step]}>{p.stepLabel}</Badge>
                        </span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
