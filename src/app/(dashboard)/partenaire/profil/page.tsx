"use client";

import { UserCircle2 } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { Reveal } from "@/components/motion/reveal";
import { ChangePasswordCard } from "@/components/dashboard/account-security";

interface PartnerProfile {
  organizationName?: string;
  type?: string;
}

export default function PartenaireProfilPage() {
  const { user, isLoading } = useSession();
  const partnerProfile = user?.partnerProfile as PartnerProfile | null;

  return (
    <div className="space-y-8">
      <Reveal>
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Mon profil</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Vos informations de partenaire et vos paramètres de sécurité.
          </p>
        </div>
      </Reveal>

      <Reveal delay={0.05}>
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <UserCircle2 className="h-5 w-5 text-primary" />
              <CardTitle>Informations partenaire</CardTitle>
            </div>
            <CardDescription>Ces informations sont gérées par l&apos;équipe du programme.</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-5 w-1/3" />
                <Skeleton className="h-5 w-1/2" />
              </div>
            ) : (
              <dl className="grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Organisation</dt>
                  <dd className="mt-1 text-sm font-medium text-foreground">
                    {partnerProfile?.organizationName || "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Type</dt>
                  <dd className="mt-1 text-sm font-medium text-foreground">{partnerProfile?.type || "-"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Nom</dt>
                  <dd className="mt-1 text-sm font-medium text-foreground">{user?.fullName || "-"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Email</dt>
                  <dd className="mt-1 text-sm font-medium text-foreground">{user?.email || "-"}</dd>
                </div>
              </dl>
            )}
          </CardContent>
        </Card>
      </Reveal>

      <Reveal delay={0.1}>
        <ChangePasswordCard />
      </Reveal>
    </div>
  );
}
