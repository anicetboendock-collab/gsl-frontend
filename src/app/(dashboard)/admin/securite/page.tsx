"use client";

import { useSession } from "@/hooks/use-session";
import { MfaCard, ChangePasswordCard } from "@/components/dashboard/account-security";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";

/** B-10 : gestion du mot de passe et activation de la double authentification (TOTP) pour les administrateurs. */
export default function AdminSecuritePage() {
  const { user, isLoading } = useSession();

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Sécurité du compte</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Protégez votre accès back-office avec la double authentification et un mot de passe robuste.
        </p>
      </div>

      {isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <>
          <MfaCard mfaEnabled={Boolean(user?.mfaEnabled)} />
          <ChangePasswordCard />
          <Card>
            <CardHeader>
              <CardTitle className="text-base">À savoir</CardTitle>
              <CardDescription>
                Cette page ne rend pas la double authentification obligatoire : cette règle, comme la durée maximale d&apos;une
                session, dépend du serveur.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Après une période d&apos;inactivité, un avertissement propose de prolonger la session. Le temps affiché est une
              estimation.
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
