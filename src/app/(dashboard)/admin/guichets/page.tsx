"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { PlusCircle } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { GuichetCreateModal } from "@/components/guichets/guichet-create-modal";

interface Guichet {
  id: string;
  code: string;
  name: string;
  slug: string;
  sector: string;
  status: string;
  order: number;
  isSensitive: boolean;
  _count: { subGuichets: number; applications: number; projects: number; problems: number };
}

type Tone = "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted";

const GUICHET_STATUS_LABELS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: "Brouillon", tone: "muted" },
  ACTIVE: { label: "Actif", tone: "success" },
  INACTIVE: { label: "Inactif", tone: "warning" },
  ARCHIVED: { label: "Archivé", tone: "muted" },
};

export default function AdminGuichetsPage() {
  const [createOpen, setCreateOpen] = useState(false);
  const { data: guichets, isLoading } = useQuery({
    queryKey: ["admin", "guichets"],
    queryFn: async () => {
      const res = await apiClient.get<Guichet[]>("/guichets");
      return res.data ?? [];
    },
  });

  const sorted = [...(guichets ?? [])].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Guichets</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Gérez les guichets sectoriels du programme, leur statut et leurs paramètres.
          </p>
        </div>
        <Button type="button" onClick={() => setCreateOpen(true)}>
          <PlusCircle className="h-4 w-4" />
          Créer un guichet
        </Button>
      </div>

      <GuichetCreateModal open={createOpen} onClose={() => setCreateOpen(false)} />

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : sorted.length === 0 ? (
        <EmptyState
          title="Aucun guichet pour le moment"
          description="Créez le premier guichet sectoriel du programme."
          action={
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <PlusCircle className="h-4 w-4" />
              Créer un guichet
            </Button>
          }
        />
      ) : (
        <Card>
          <div className="overflow-x-auto max-sm:px-4">
            <table className="w-full min-w-[720px] text-left text-sm table-stack">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-3 font-medium">Code</th>
                  <th className="px-5 py-3 font-medium">Nom</th>
                  <th className="px-5 py-3 font-medium">Secteur</th>
                  <th className="px-5 py-3 font-medium">Statut</th>
                  <th className="px-5 py-3 font-medium">Candidatures</th>
                  <th className="px-5 py-3 font-medium">Projets</th>
                  <th className="px-5 py-3 font-medium">Problématiques</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sorted.map((guichet) => {
                  const status = GUICHET_STATUS_LABELS[guichet.status] ?? {
                    label: guichet.status,
                    tone: "default" as const,
                  };
                  return (
                    <tr key={guichet.id} className="transition-colors hover:bg-surface-muted/60">
                      <td data-label="Code" className="px-5 py-4">
                        <Link href={`/admin/guichets/${guichet.id}`} className="focus-ring rounded">
                          <span className="font-mono text-xs font-semibold text-kicker">{guichet.code}</span>
                        </Link>
                      </td>
                      <td data-primary className="px-5 py-4">
                        <Link href={`/admin/guichets/${guichet.id}`} className="focus-ring rounded">
                          <span className="font-medium text-foreground">{guichet.name}</span>
                          {guichet.isSensitive && (
                            <Badge tone="warning" className="ml-2">
                              Sensible
                            </Badge>
                          )}
                        </Link>
                      </td>
                      <td data-label="Secteur" className="px-5 py-4 text-muted-foreground">{guichet.sector}</td>
                      <td data-label="Statut" className="px-5 py-4">
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </td>
                      <td data-label="Candidatures" className="px-5 py-4 text-muted-foreground">{guichet._count.applications}</td>
                      <td data-label="Projets" className="px-5 py-4 text-muted-foreground">{guichet._count.projects}</td>
                      <td data-label="Problématiques" className="px-5 py-4 text-muted-foreground">{guichet._count.problems}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
