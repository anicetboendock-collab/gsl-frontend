"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, PlusCircle } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { FORM_CODE, formatDate, SECTOR_LABELS, useMyTechnologies, useNdaStatus, type Technology } from "@/lib/technologies";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { HOLDER_BASE, NdaRequired, PageHeading, TechnologyStatusBadge } from "@/components/technologies/shared";
import { LoadError } from "@/components/admin-programme/kit";

/** « Ma technologie » : fiches du detenteur ; « Présenter ma technologie » ouvre un brouillon de la fiche. */
export function TechnologyListPage() {
  const router = useRouter();
  const { push } = useToast();
  const nda = useNdaStatus();
  const list = useMyTechnologies();
  const { data: technologies, isLoading } = list;
  const failed = [nda, list].find((q) => q.isError && !q.data);
  const [creating, setCreating] = useState(false);

  async function create() {
    setCreating(true);
    try {
      const res = await apiClient.post<Technology>("/technologies", {});
      if (res.data) router.push(`${HOLDER_BASE}/technologie/${res.data.id}`);
    } catch (error) {
      push({ title: "Création impossible", description: errorMessage(error), variant: "error" });
      setCreating(false);
    }
  }

  const newButton = (
    <Button onClick={create} loading={creating} disabled={!nda.data?.accepted}>
      <PlusCircle className="h-4 w-4" />
      Présenter ma technologie
    </Button>
  );

  return (
    <div className="min-w-0 space-y-6">
      <PageHeading
        title="Ma technologie"
        description={`Fiche « Détenteur de technologie » (${FORM_CODE}) : description, maturité, applications, références industrielles et conditions envisagées.`}
        aside={nda.data?.accepted ? newButton : undefined}
      />

      {failed ? (
        <LoadError error={failed.error} onRetry={() => [nda, list].forEach((q) => void q.refetch())} />
      ) : nda.isLoading || isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : !nda.data?.accepted ? (
        <NdaRequired />
      ) : (technologies ?? []).length === 0 ? (
        <EmptyState
          title="Aucune fiche pour le moment"
          description="Présentez votre technologie : elle sera comparée aux verrous déposés par les entreprises congolaises."
          action={newButton}
        />
      ) : (
        <div className="grid gap-4">
          {(technologies ?? []).map((tech) => (
            <Link key={tech.id} href={`${HOLDER_BASE}/technologie/${tech.id}`} className="focus-ring block rounded-2xl" data-testid="technology-card">
              <Card className="transition-all hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-lg hover:shadow-primary/5">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      {tech.reference && <span className="font-mono text-xs font-semibold text-kicker">{tech.reference}</span>}
                      <h3 className="mt-1 break-words font-display text-lg font-semibold text-foreground">{tech.title}</h3>
                      {tech.sectors.length > 0 && (
                        <p className="mt-1 text-sm text-muted-foreground">{tech.sectors.map((s) => SECTOR_LABELS[s] ?? s).join(" · ")}</p>
                      )}
                    </div>
                    <TechnologyStatusBadge status={tech.status} />
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                    <span>{tech.submittedAt ? `Soumise le ${formatDate(tech.submittedAt)}` : `Modifiée le ${formatDate(tech.updatedAt)}`}</span>
                    {tech.matchedProblems > 0 && (
                      <span className="font-medium text-success">
                        {tech.matchedProblems} verrou{tech.matchedProblems > 1 ? "s" : ""} compatible{tech.matchedProblems > 1 ? "s" : ""}
                      </span>
                    )}
                    <span className="ml-auto flex items-center gap-1 font-medium text-primary">
                      Ouvrir la fiche <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
