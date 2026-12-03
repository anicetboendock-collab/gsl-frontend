"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/arbitrage/badges";
import { useEntities } from "@/components/arbitrage/queries";
import { ENTITY_KIND_LABELS } from "@/lib/arbitrage";
import { LoadError } from "@/components/admin-programme/kit";

export default function RegulateurEntitesPage() {
  const { data, isLoading, error, refetch } = useEntities();
  const [kind, setKind] = useState("");
  const [search, setSearch] = useState("");
  const items = (data ?? []).filter(
    (e) => (!kind || e.kind === kind) && (!search || `${e.name} ${e.rccm} ${e.arspNumber}`.toLowerCase().includes(search.toLowerCase())),
  );

  return (
    <div className="space-y-8">
      <PageHeader title="Entités évaluées" description="MPME soumissionnaires et donneurs d'ordre inscrits dans le moteur d'arbitrage." />
      <div className="flex flex-wrap gap-4">
        <div className="w-60">
          <Label htmlFor="kind">Type</Label>
          <Select id="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">Tous</option>
            <option value="PRINCIPAL">Donneurs d&apos;ordre</option>
            <option value="SME">MPME</option>
          </Select>
        </div>
        <div className="w-72">
          <Label htmlFor="search">Recherche</Label>
          <Input id="search" placeholder="Nom, RCCM, n° ARSP" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>
      <Card>
        <CardContent className="pt-5">
          {isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : error ? (
            <LoadError error={error} onRetry={() => void refetch()} />
          ) : items.length === 0 ? (
            <EmptyState title="Aucune entité" />
          ) : (
            <ul className="divide-y divide-border">
              {items.map((e) => (
                <li key={e.id}>
                  <Link
                    href={`/tableau-de-bord/regulateur/entites/${e.id}`}
                    className="focus-ring flex items-center justify-between gap-4 py-4 transition-colors hover:bg-surface-muted/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{e.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {ENTITY_KIND_LABELS[e.kind]} {e.rccm && `· RCCM ${e.rccm}`} {e.territory && `· ${e.territory}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {e.isBlocked && <Badge tone="danger">Bloquée</Badge>}
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
