"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, UserRound } from "lucide-react";
import { MODULE_CLOSED, isModuleClosed, usePortefeuilles } from "@/lib/sujets-routage";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Vue de l'administrateur (GCL-SPEC-DASH-2026-01 §4.9) : tous les sujets, organisés sous le responsable de suivi et
 * validation de leur guichet, avec le nombre de sujets par état. Réutilisable par l'administration des sujets.
 */
export function Portefeuilles({ enabled = true }: { enabled?: boolean }) {
  const { data, isLoading, error, refetch } = usePortefeuilles(enabled);
  const [open, setOpen] = useState<string | null>(null);
  if (isModuleClosed(error)) return <EmptyState title={MODULE_CLOSED} />;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Portefeuilles par responsable de suivi</CardTitle>
        <CardDescription>Tous les sujets, publiés ou non, sous le responsable de leur guichet, avec leur état.</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-40" />
        ) : error && !data ? (
          <LoadError error={error} onRetry={() => void refetch()} />
        ) : (
          <ul className="divide-y divide-border">
            {(data ?? []).map((g) => {
              const key = g.responsable?.id ?? "aucun";
              const expanded = open === key;
              return (
                <li key={key} className="py-3">
                  <button
                    type="button"
                    className="focus-ring flex w-full flex-col gap-2 rounded-lg text-left sm:flex-row sm:items-center sm:justify-between"
                    aria-expanded={expanded}
                    onClick={() => setOpen(expanded ? null : key)}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <UserRound className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="min-w-0">
                        <span className="block font-medium text-foreground">{g.responsable?.fullName ?? "Sans responsable affecté"}</span>
                        <span className="block truncate text-xs text-muted-foreground">{g.guichets.join(", ") || "Aucun guichet"}</span>
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="primary">{g.total} sujets</Badge>
                      {g.parPhase.map((p) => (
                        <Badge key={p.phase} tone="muted" className="font-normal">
                          {p.label} : {p.nombre}
                        </Badge>
                      ))}
                      <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden />
                    </span>
                  </button>
                  {expanded && (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full min-w-[36rem] text-left text-sm">
                        <thead className="text-xs text-muted-foreground">
                          <tr>
                            <th className="py-1 pr-3 font-medium">Code</th>
                            <th className="py-1 pr-3 font-medium">Sujet</th>
                            <th className="py-1 pr-3 font-medium">Guichet</th>
                            <th className="py-1 font-medium">État</th>
                          </tr>
                        </thead>
                        <tbody>
                          {g.sujets.map((s) => (
                            <tr key={s.sujetId} className="border-t border-border">
                              <td className="py-1.5 pr-3 font-mono text-xs">{s.code}</td>
                              <td className="py-1.5 pr-3">
                                <Link href={`/sujets/${encodeURIComponent(s.code)}`} className="focus-ring rounded hover:underline">
                                  {s.titre}
                                </Link>
                              </td>
                              <td className="py-1.5 pr-3 text-xs">{s.guichetCode}</td>
                              <td className="py-1.5 text-xs">{s.phaseLabel}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
