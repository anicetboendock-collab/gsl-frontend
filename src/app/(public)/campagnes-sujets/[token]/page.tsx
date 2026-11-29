"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, LogIn, UserPlus } from "lucide-react";
import { ApiClientError, apiClient, errorMessage } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Container, EmptyState, Skeleton } from "@/components/ui/misc";
import { type InvitationPublique, shortDate, usd } from "@/components/sujets-suivi/api";

const VALIDATOR_ROLES = ["PRINCIPAL", "COMPANY", "INSTITUTION"];

/**
 * Lien personnel reçu par courriel (campagne d'invitation, GCL-SPEC-VAL-2026-01 §7.2 et §9.4) : sujets proposés, puis
 * connexion ou création d'un compte donneur d'ordre. Le lien est à usage unique : il est rattaché au compte connecté.
 */
export default function InvitationCampagnePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const session = useSession();
  const invitation = useQuery({
    queryKey: ["campagne-jeton", token],
    queryFn: async () => (await apiClient.get<{ invitation: InvitationPublique }>(`/sujets-campagnes/jeton/${token}`)).data?.invitation,
    retry: false,
  });
  const utiliser = useMutation({
    mutationFn: async () => (await apiClient.post<{ redirection: string }>(`/sujets-campagnes/jeton/${token}/utilisation`)).data,
    onSuccess: (data) => router.push(data?.redirection ?? "/"),
  });
  const next = encodeURIComponent(`/campagnes-sujets/${token}`);
  const canValidate = session.roles.some((r) => VALIDATOR_ROLES.includes(r));

  return (
    <Container className="max-w-3xl py-10 sm:py-14">
      {invitation.isLoading && <Skeleton className="h-64" />}
      {invitation.error && (
        <EmptyState
          title={invitation.error instanceof ApiClientError && invitation.error.status === 410 ? "Lien inactif" : "Lien invalide"}
          description={errorMessage(invitation.error)}
        />
      )}
      {invitation.data && (
        <div className="space-y-6" data-testid="campagne-invitation">
          <div>
            <p className="text-sm font-medium text-primary-700">Incubateur Génération Contenu Local</p>
            <h1 className="mt-1 font-display text-2xl font-bold text-foreground sm:text-3xl">
              {invitation.data.organisation ? `${invitation.data.organisation}, ces` : "Ces"} sujets correspondent à vos achats
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Chacun est financé et ouvert dès qu&apos;une entreprise ou une institution confirme le besoin. Votre avis, en ligne, nous
              permettra de corriger les spécifications. Vos réponses restent confidentielles. Lien personnel valable jusqu&apos;au{" "}
              {shortDate(invitation.data.expireLe)}.
            </p>
          </div>
          <Card className="overflow-hidden">
            <ul className="divide-y divide-border">
              {invitation.data.sujets.map((s) => (
                <li key={s.code} className="p-4">
                  <Link href={`/sujets/${s.code}`} className="focus-ring block min-w-0">
                    <span className="font-mono text-xs text-muted-foreground">{s.code}</span>
                    <span className="block break-words font-medium text-foreground underline-offset-2 hover:underline">{s.titre}</span>
                    <span className="text-xs text-muted-foreground">
                      {s.province} · apport de l&apos;Incubateur : {usd(s.apportUsd)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardContent className="space-y-3 p-4">
              {session.isAuthenticated && canValidate ? (
                <>
                  <p className="text-sm text-foreground">Vous êtes connecté : rattachez cette invitation à votre compte pour valider en ligne.</p>
                  <Button onClick={() => utiliser.mutate()} loading={utiliser.isPending}>
                    Valider en ligne <ArrowRight className="h-4 w-4" aria-hidden />
                  </Button>
                  {utiliser.error && (
                    <p className="text-sm text-danger" role="alert">
                      {errorMessage(utiliser.error)}
                    </p>
                  )}
                </>
              ) : session.isAuthenticated ? (
                <p className="text-sm text-foreground">
                  La validation se fait avec un compte donneur d&apos;ordre, entreprise ou institution. Déconnectez-vous puis connectez-vous
                  avec le compte de votre organisation.
                </p>
              ) : (
                <>
                  <p className="text-sm text-foreground">
                    Pour valider en ligne, connectez-vous ou créez le compte de votre organisation, puis revenez sur ce lien. Votre
                    validation comptera dès la vérification du compte.
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Link
                      href={`/connexion?next=${next}`}
                      className="focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary-700 px-4 text-sm font-medium text-white"
                    >
                      <LogIn className="h-4 w-4" aria-hidden /> Se connecter
                    </Link>
                    <Link
                      href="/inscription?profil=donneur-ordres"
                      className="focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-medium text-foreground"
                    >
                      <UserPlus className="h-4 w-4" aria-hidden /> Créer un compte donneur d&apos;ordre
                    </Link>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </Container>
  );
}
