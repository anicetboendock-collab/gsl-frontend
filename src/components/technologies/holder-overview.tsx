"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Circle, FileSignature, FileText, Lightbulb, Send, UserCog } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import type { HolderOverviewData } from "@/lib/technologies";
import { SECTOR_LABELS } from "@/lib/technologies";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { HOLDER_BASE, TechnologyStatusBadge } from "@/components/technologies/shared";
import { LoadError } from "@/components/admin-programme/kit";
import { IndicatorCard } from "@/components/reporting";

/**
 * Vue d'ensemble de l'espace detenteur : les quatre premieres actions du message de bienvenue
 * (Partie C) sous forme d'etapes, avec leur etat reel.
 */
export function HolderOverview() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["detenteur", "vue-ensemble"],
    queryFn: async () => (await apiClient.get<HolderOverviewData>("/detenteur/vue-ensemble")).data ?? null,
  });

  const steps = data
    ? [
        { done: data.profileComplete, label: "Complétez votre profil et celui de votre organisation.", href: `${HOLDER_BASE}/profil`, icon: UserCog },
        { done: data.ndaAccepted, label: "Signez l'accord de confidentialité.", href: `${HOLDER_BASE}/accord-confidentialite`, icon: FileSignature },
        {
          done: data.submitted > 0,
          label: "Présentez votre technologie : maturité, applications, références industrielles.",
          href: `${HOLDER_BASE}/technologie`,
          icon: FileText,
        },
        {
          done: data.matchedProblems > 0,
          label: "Consultez les verrous des entreprises congolaises qui pourraient en avoir besoin.",
          href: `${HOLDER_BASE}/verrous`,
          icon: Lightbulb,
        },
      ]
    : [];

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Vue d&apos;ensemble</h1>
        <p className="mt-1 text-sm text-muted-foreground">Guichet international : transfert de technologie.</p>
      </div>

      {isError && !data ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <>
          <div className="grid auto-rows-fr gap-4 sm:grid-cols-3" data-testid="holder-indicators">
            <IndicatorCard icon={FileText} label="Fiches technologie" value={data.technologies} />
            <IndicatorCard icon={Send} label="Fiches soumises" value={data.submitted} tone="accent" />
            <IndicatorCard icon={Lightbulb} label="Verrous compatibles" value={data.matchedProblems} tone="success" />
          </div>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Vos prochaines étapes</CardTitle>
              </CardHeader>
              <CardContent>
                <ol className="space-y-3">
                  {steps.map((step) => (
                    <li key={step.href}>
                      <Link
                        href={step.href}
                        className="focus-ring flex min-w-0 items-start gap-3 rounded-xl border border-border p-3 transition-colors hover:bg-surface-muted"
                      >
                        {step.done ? (
                          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-label="Fait" />
                        ) : (
                          <Circle className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-label="À faire" />
                        )}
                        <span className="min-w-0 flex-1 text-sm text-foreground">{step.label}</span>
                        <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Ma technologie</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.latest.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucune fiche pour le moment.</p>
                ) : (
                  data.latest.map((tech) => (
                    <Link
                      key={tech.id}
                      href={`${HOLDER_BASE}/technologie/${tech.id}`}
                      className="focus-ring block min-w-0 rounded-xl border border-border p-3 transition-colors hover:bg-surface-muted"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 break-words text-sm font-medium text-foreground">{tech.title}</p>
                        <TechnologyStatusBadge status={tech.status} />
                      </div>
                      {tech.sectors.length > 0 && (
                        <p className="mt-1 text-xs text-muted-foreground">{tech.sectors.map((s) => SECTOR_LABELS[s] ?? s).join(" · ")}</p>
                      )}
                      {tech.matchedProblems > 0 && (
                        <p className="mt-1 text-xs font-medium text-success">
                          {tech.matchedProblems} verrou{tech.matchedProblems > 1 ? "s" : ""} compatible{tech.matchedProblems > 1 ? "s" : ""}
                        </p>
                      )}
                    </Link>
                  ))
                )}
                <Link href={`${HOLDER_BASE}/technologie`} className="focus-ring inline-flex items-center gap-1 rounded text-sm font-medium text-primary hover:underline">
                  Gérer mes fiches <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
