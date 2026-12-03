"use client";

import Link from "next/link";
import { Building2, Inbox } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { pluralize } from "@/components/candidate/candidate-stats";
import { useEndorsementRequests } from "@/components/supervision/endorsement-requests";
import { CenterStatusBadge, PendingVerificationNotice, useMyCenters } from "@/components/supervision/research-center";
import { WelcomePanel } from "@/components/dashboard/welcome-panel";
import { EcouteHomeLink } from "@/components/ecoute/ecoute-home-link";
import { ToolsPanel } from "@/components/dashboard/tools-panel";
import { LoadError } from "@/components/admin-programme/kit";

export default function CentreRechercheOverviewPage() {
  const { user } = useSession();
  const { data: centers, isLoading, isError, refetch } = useMyCenters();
  const pendingQuery = useEndorsementRequests("PENDING");
  const { data: pending } = pendingQuery;
  const firstName = user?.fullName?.split(" ")[0] ?? "";

  return (
    <div className="min-w-0 space-y-8">
      <WelcomePanel space="centre-recherche" />
      <EcouteHomeLink href="/centre-recherche/ecoute" />
      <Reveal>
        <h1 className="font-display text-2xl font-bold text-foreground">Bonjour{firstName ? `, ${firstName}` : ""}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Les candidats au programme Mémoire-Projet d&apos;Entreprise demandent à votre centre d&apos;accueillir leur travail.
        </p>
      </Reveal>

      {pendingQuery.isError && !pending && <LoadError error={pendingQuery.error} onRetry={() => void pendingQuery.refetch()} />}

      <Card data-testid="pending-requests">
        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-100 text-accent-foreground">
              <Inbox className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-base font-semibold text-foreground">
                {pending === undefined
                  ? "Demandes d'accueil"
                  : pending.length === 0
                    ? "Aucune demande en attente"
                    : `${pluralize(pending.length, "demande")} en attente de réponse`}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">Le candidat ne peut soumettre sa candidature qu&apos;après votre accord.</p>
            </div>
          </div>
          <Link href="/centre-recherche/demandes" className="shrink-0">
            <Button variant="outline" className="w-full sm:w-auto">
              Voir les demandes
            </Button>
          </Link>
        </CardContent>
      </Card>

      {isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm text-foreground">
          <p>Impossible de charger votre centre de recherche.</p>
          <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
            Réessayer
          </Button>
        </div>
      ) : (centers ?? []).length === 0 ? (
        <EmptyState
          title="Aucun centre rattaché à votre compte"
          description="Votre compte sera rattaché à un centre dès l'acceptation d'une invitation, ou par l'administration."
        />
      ) : (
        (centers ?? []).map((center) => (
          <Card key={center.id}>
            <CardContent className="space-y-3 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex min-w-0 items-center gap-2 font-display text-base font-semibold text-foreground">
                  <Building2 className="h-5 w-5 shrink-0 text-primary" />
                  <span className="min-w-0 break-words">
                    {center.name}
                    {center.acronym ? ` (${center.acronym})` : ""}
                  </span>
                </p>
                <CenterStatusBadge status={center.status} />
              </div>
              <p className="text-sm text-muted-foreground">
                {[center.university?.name, center.city, center.province].filter(Boolean).join(" · ") || "Coordonnées à compléter"}
              </p>
              {center.status === "PENDING" && <PendingVerificationNotice />}
              <Link href="/centre-recherche/profil" className="text-sm font-medium text-primary hover:underline">
                Compléter le profil du centre
              </Link>
            </CardContent>
          </Card>
        ))
      )}

      <ToolsPanel space="centre-recherche" />
    </div>
  );
}
