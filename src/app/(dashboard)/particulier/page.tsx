"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";
import { RUBRIQUE_LINKS, type ParticulierDashboard } from "@/lib/particuliers";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { QueryState } from "@/components/parrains/query-state";
import { useToast } from "@/components/ui/toast";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

export default function ParticulierHomePage() {
  const { user } = useSession();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["particulier-dashboard"],
    queryFn: async () => (await apiClient.get<ParticulierDashboard>("/particulier/tableau-de-bord")).data,
  });
  const interest = useMutation({
    mutationFn: () => apiClient.post("/particulier/cash-flow-direct/etre-informe"),
    onSuccess: () => {
      push({
        title: "Votre intérêt est enregistré",
        description: COURRIEL_BRANCHE ? "Vous serez informé(e) de toute ouverture." : "L'envoi de courriels n'est pas encore actif : aucun avis ne part pour l'instant.",
        variant: "success",
      });
      void queryClient.invalidateQueries({ queryKey: ["particulier-dashboard"] });
    },
    onError: (error) => push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" }),
  });
  if (!query.data) return <QueryState query={query} />;
  const d = query.data;
  const firstName = user?.fullName?.split(" ")[0] ?? "";
  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-3 pt-6 text-sm">
          <p className="font-display text-xl font-bold">Bienvenue, {firstName}.</p>
          <p>
            Génération Contenu Local est une initiative privée d&apos;intérêt public, portée par l&apos;Incubateur Génération Contenu Local.
            Elle aide les entreprises congolaises, les jeunes chercheurs et les MPME à produire au pays ce que nous achetons ailleurs, en
            s&apos;appuyant sur les Lois n° 26/017, n° 26/018 et n° 26/031.
          </p>
          <p>
            Chaque Congolais peut y contribuer : par un don, par un projet porté avec sa communauté de foi, par ses compétences ou en
            encourageant ses enfants vers les métiers techniques. Cet espace vous permet de le faire simplement, en toute transparence.
          </p>
          <p className="font-semibold">Le contenu local, l&apos;affaire de chaque Congolais.</p>
        </CardContent>
      </Card>
      {!d.fiche.completed ? (
        <Card className="bg-primary-50/60">
          <CardHeader>
            <CardTitle>Complétez votre fiche d&apos;inscription FE-GCL-PARTICULIER-2026</CardTitle>
            <CardDescription>Votre tableau de bord n&apos;affiche que les rubriques correspondant aux usages que vous choisissez.</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/particulier/fiche">
              <Button>Remplir ma fiche</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {d.rubriques.map((code) => {
            const r = RUBRIQUE_LINKS[code];
            if (!r) return null;
            return (
              <Card key={code}>
                <CardHeader>
                  <CardTitle className="text-base">{r.label}</CardTitle>
                  <CardDescription>{r.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  {r.href ? (
                    <Link href={r.href} className="text-sm font-medium text-primary hover:underline">
                      Ouvrir
                    </Link>
                  ) : (
                    <Badge tone="muted">Ouverture prochaine</Badge>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cash-Flow Direct</CardTitle>
          <CardDescription>
            L&apos;ouverture de Cash-Flow Direct aux particuliers n&apos;est envisagée qu&apos;à partir de 2029, dans un cadre juridique approprié. Un
            don n&apos;est pas un investissement.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {d.cashFlowInterest ? (
            <Badge tone="success">Votre intérêt est enregistré</Badge>
          ) : (
            <Button variant="outline" loading={interest.isPending} onClick={() => interest.mutate()}>
              Être informé
            </Button>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Règles propres au profil</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {d.rules.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
