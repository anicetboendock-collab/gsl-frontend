"use client";

import { FicheCallout } from "@/components/registration/fiche-callout";
import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { CenterProfileEditor, useMyCenters } from "@/components/supervision/research-center";

export default function CentreProfilPage() {
  const { data: centers, isLoading, isError, refetch } = useMyCenters();
  return (
    <div className="min-w-0 space-y-6">
      <Reveal>
        <h1 className="font-display text-2xl font-bold text-foreground">Profil du centre</h1>
        <p className="mt-1 text-sm text-muted-foreground">Coordonnées et présentation de votre centre de recherche.</p>
      </Reveal>

      {/* Fiche d'enregistrement du profil (FE-GCL-*-2026). */}
      <FicheCallout />
      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm text-foreground">
          <p>Impossible de charger le profil de votre centre.</p>
          <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
            Réessayer
          </Button>
        </div>
      ) : !centers || centers.length === 0 ? (
        <EmptyState
          title="Aucun centre rattaché à votre compte"
          description="Votre compte sera rattaché à un centre dès l'acceptation d'une invitation, ou par l'administration."
        />
      ) : (
        centers.map((center) => <CenterProfileEditor key={center.id} center={center} />)
      )}
    </div>
  );
}
