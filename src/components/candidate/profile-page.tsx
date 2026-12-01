"use client";

import { FicheCallout } from "@/components/registration/fiche-callout";
import { ResearcherProfileCard } from "@/components/candidate/researcher-profile-card";
import { useSession } from "@/hooks/use-session";
import { ChangePasswordCard, MfaCard } from "@/components/dashboard/account-security";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/misc";
import { Reveal } from "@/components/motion/reveal";

/** Profil du candidat : compte et securite ; le chercheur y renseigne en plus son affiliation. */
export default function CandidateProfilePage() {
  const { user, isLoading, hasRole } = useSession();

  if (isLoading || !user) {
    return (
      <div className="flex items-center justify-center py-24" role="status" aria-label="Chargement du profil">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Reveal>
        <h1 className="font-display text-2xl font-bold text-foreground">Mon profil</h1>
        <p className="mt-1 text-sm text-muted-foreground">Gérez vos informations de connexion et votre sécurité.</p>
      </Reveal>

      {/* Fiche d'enregistrement du profil (FE-GCL-*-2026). */}
      <FicheCallout />

      <Reveal delay={0.05}>
        <Card>
          <CardHeader>
            <CardTitle>Informations du compte</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Nom complet</p>
                <p className="mt-1 text-sm text-foreground">{user.fullName}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Email</p>
                <p className="mt-1 text-sm text-foreground">{user.email}</p>
              </div>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Double authentification
              </p>
              <div className="mt-1">
                {user.mfaEnabled ? (
                  <Badge tone="success">Activée</Badge>
                ) : (
                  <Badge tone="muted">Désactivée</Badge>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </Reveal>

      {hasRole("RESEARCHER") && (
        <Reveal delay={0.08}>
          <ResearcherProfileCard />
        </Reveal>
      )}

      <Reveal delay={0.1}>
        <ChangePasswordCard />
      </Reveal>

      <Reveal delay={0.15}>
        <MfaCard mfaEnabled={user.mfaEnabled} />
      </Reveal>
    </div>
  );
}
