"use client";

import { useEffect } from "react";
import { useParams } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Card, CardContent } from "@/components/ui/card";
import { Container, EmptyState, Spinner } from "@/components/ui/misc";

/**
 * Désinscription en un clic (Lot 3b) : le clic sur le lien du courriel suffit, la page enregistre l'opposition dès son
 * ouverture. L'adresse n'est plus jamais contactée par une campagne d'invitation de l'Incubateur.
 */
export default function DesinscriptionPage() {
  const { token } = useParams<{ token: string }>();
  const desinscrire = useMutation({
    mutationFn: async () => (await apiClient.post<{ desinscrit: boolean }>(`/sujets-campagnes/desinscription/${token}`)).data,
  });
  const { mutate } = desinscrire;
  useEffect(() => {
    mutate();
  }, [mutate]);

  return (
    <Container className="max-w-xl py-14">
      {desinscrire.isPending && <Spinner className="mx-auto h-6 w-6" />}
      {desinscrire.error && <EmptyState title="Lien invalide" description={errorMessage(desinscrire.error)} />}
      {desinscrire.isSuccess && (
        <Card data-testid="desinscription-confirmee">
          <CardContent className="space-y-3 p-6 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-success" aria-hidden />
            <h1 className="font-display text-xl font-bold text-foreground">Vous êtes désinscrit</h1>
            <p className="text-sm text-muted-foreground">
              Votre adresse ne recevra plus d&apos;invitation à valider des sujets de la part de l&apos;Incubateur Génération Contenu
              Local. Pour toute question : protection.donnees@generationcontenulocal.cd
            </p>
          </CardContent>
        </Card>
      )}
    </Container>
  );
}
