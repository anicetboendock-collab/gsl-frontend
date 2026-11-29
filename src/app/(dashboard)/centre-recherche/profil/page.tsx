"use client";

import { FicheCallout } from "@/components/registration/fiche-callout";
import { Reveal } from "@/components/motion/reveal";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { CenterProfileEditor, useMyCenters } from "@/components/supervision/research-center";

export default function CentreProfilPage() {
  const { data: centers, isLoading } = useMyCenters();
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
