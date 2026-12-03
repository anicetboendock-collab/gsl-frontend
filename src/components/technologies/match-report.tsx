"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Building2, FileCheck2, MapPin } from "lucide-react";
import { formatDate, useTechnology, type TechnologyMatch } from "@/lib/technologies";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Spinner } from "@/components/ui/misc";
import { HOLDER_BASE } from "@/components/technologies/shared";
import { LoadError } from "@/components/admin-programme/kit";

/** Un verrou rapproche, avec la justification du Guichet. */
export function MatchCard({ match, href }: { match: TechnologyMatch; href?: string }) {
  const { problem } = match;
  return (
    <Card data-testid="match-card">
      <CardContent className="space-y-3 p-5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span className="font-mono font-semibold text-kicker">{problem.guichet.code}</span>
          <span className="min-w-0 truncate text-muted-foreground">{problem.guichet.name}</span>
        </div>
        <div className="min-w-0">
          <h3 className="break-words font-display text-base font-semibold text-foreground">{problem.title}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 shrink-0" />
              {problem.company.name}
            </span>
            {problem.location && (
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                {problem.location}
              </span>
            )}
          </p>
        </div>
        <p className="whitespace-pre-wrap break-words text-sm text-foreground">{problem.challenge}</p>
        <div className="rounded-xl bg-surface-muted/60 px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Pourquoi ce rapprochement</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground">{match.rationale}</p>
        </div>
        {href && (
          <Link href={href} className="focus-ring inline-flex items-center gap-1 rounded text-sm font-medium text-primary hover:underline">
            Consulter le besoin <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </CardContent>
    </Card>
  );
}

/** « Rapport d'appariement avec les verrous » (Mes documents officiels du detenteur, Partie C). */
export function MatchReportPage() {
  const { id } = useParams<{ id: string }>();
  const { data: technology, isLoading, isError, error, refetch } = useTechnology(id);

  const back = (
    <Link
      href={`${HOLDER_BASE}/technologie/${id}`}
      className="focus-ring inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" />
      Retour à la fiche
    </Link>
  );

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }
  if (isError && !technology) {
    return (
      <div className="space-y-6">
        {back}
        <LoadError error={error} onRetry={() => void refetch()} />
      </div>
    );
  }
  const report = technology?.matchReport;
  if (!technology || !report) {
    return (
      <div className="space-y-6">
        {back}
        <EmptyState
          title="Rapport d'appariement pas encore disponible"
          description="Votre technologie est comparée aux verrous déposés par les entreprises congolaises ; le rapport apparaîtra ici."
        />
      </div>
    );
  }

  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-6" data-testid="match-report">
      {back}
      <div>
        <p className="font-mono text-xs font-semibold text-kicker">{technology.reference}</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-foreground">Rapport d&apos;appariement</h1>
        <p className="mt-1 break-words text-sm text-muted-foreground">
          {technology.title}
          {report.publishedAt ? ` · publié le ${formatDate(report.publishedAt)}` : ""}
        </p>
      </div>
      {report.summary && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileCheck2 className="h-4 w-4 text-primary" />
              Synthèse
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{report.summary}</p>
          </CardContent>
        </Card>
      )}
      <h2 className="font-display text-lg font-semibold text-foreground">
        Verrous compatibles ({report.matches.length})
      </h2>
      <div className="grid gap-4">
        {report.matches.map((match) => (
          <MatchCard key={match.id} match={match} href={`${HOLDER_BASE}/verrous/${match.problem.id}`} />
        ))}
      </div>
    </div>
  );
}
