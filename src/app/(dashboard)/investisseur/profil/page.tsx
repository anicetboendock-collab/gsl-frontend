"use client";

import { UserCircle2 } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/misc";
import { Reveal } from "@/components/motion/reveal";
import { ChangePasswordCard } from "@/components/dashboard/account-security";

interface InvestorProfile {
  name?: string;
  type?: string;
  focusSectors?: string[];
  ticketMin?: number | null;
  ticketMax?: number | null;
}

export default function InvestisseurProfilPage() {
  const { user, isLoading } = useSession();
  const investorProfile = user?.investorProfile as InvestorProfile | null;

  return (
    <div className="space-y-8">
      <Reveal>
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Mon profil</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Vos informations d&apos;investisseur et vos paramètres de sécurité.
          </p>
        </div>
      </Reveal>

      <Reveal delay={0.05}>
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <UserCircle2 className="h-5 w-5 text-primary" />
              <CardTitle>Informations investisseur</CardTitle>
            </div>
            <CardDescription>Ces informations sont gérées par l&apos;équipe du programme.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-5 w-1/3" />
                <Skeleton className="h-5 w-1/2" />
                <Skeleton className="h-5 w-2/3" />
              </div>
            ) : (
              <dl className="grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Nom</dt>
                  <dd className="mt-1 text-sm font-medium text-foreground">
                    {investorProfile?.name || user?.fullName || "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Type</dt>
                  <dd className="mt-1 text-sm font-medium text-foreground">{investorProfile?.type || "-"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Email</dt>
                  <dd className="mt-1 text-sm font-medium text-foreground">{user?.email || "-"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Ticket d&apos;investissement
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-foreground">
                    {investorProfile?.ticketMin != null && investorProfile?.ticketMax != null
                      ? `${investorProfile.ticketMin.toLocaleString("fr-FR")}–${investorProfile.ticketMax.toLocaleString("fr-FR")} USD`
                      : "-"}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Secteurs d&apos;intérêt
                  </dt>
                  <dd className="mt-1.5 flex flex-wrap gap-1.5">
                    {investorProfile?.focusSectors && investorProfile.focusSectors.length > 0 ? (
                      investorProfile.focusSectors.map((sector) => (
                        <Badge key={sector} tone="accent">
                          {sector}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-sm text-muted-foreground">-</span>
                    )}
                  </dd>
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
