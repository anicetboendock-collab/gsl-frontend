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
              <CardTitle className="text-base">Règles de sécurité serveur</CardTitle>
              <CardDescription>
                L&apos;obligation de MFA sur `/admin`, l&apos;élévation Just-in-Time et la durée maximale de session sont appliquées par le serveur et le proxy inverse.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              En cas d&apos;inactivité prolongée, un avertissement apparaît avant l&apos;expiration du jeton d&apos;accès pour vous permettre de prolonger la session.
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
