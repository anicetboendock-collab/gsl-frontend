"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileSpreadsheet, ShieldCheck } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { type ClasseurExemplaire, type ClasseurOutil, downloadFromApi, formatDateTime, STATUT_TONE } from "@/lib/classeurs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

/**
 * « Mes classeurs numérotés » (specification GCL-CLS-2026-01-DEV) : chaque téléchargement depuis le compte reçoit son propre
 * numéro (feuille « Contrôle », QR code, code-barres). Rien n'est affiché si le module est fermé ou si le profil n'y a pas accès.
 */
export function MesClasseurs() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const outils = useQuery({
    queryKey: ["classeurs", "outils"],
    queryFn: async () => (await apiClient.get<ClasseurOutil[]>("/classeurs/outils")).data!,
    retry: false,
    staleTime: Infinity,
  });
  const exemplaires = useQuery({
    queryKey: ["classeurs", "mes-exemplaires"],
    queryFn: async () => (await apiClient.get<ClasseurExemplaire[]>("/classeurs/exemplaires")).data!,
    retry: false,
    enabled: outils.isSuccess,
  });
  const telecharger = async (identifiant: string) => {
    try {
      await downloadFromApi(`/classeurs/exemplaires/${encodeURIComponent(identifiant)}/fichier`, `${identifiant}.xlsx`);
    } catch (error) {
      push({ variant: "error", title: "Téléchargement impossible", description: errorMessage(error) });
    }
  };
  const delivrer = useMutation({
    mutationFn: async (code: string) => (await apiClient.post<ClasseurExemplaire>(`/classeurs/outils/${encodeURIComponent(code)}/exemplaires`)).data!,
    onSuccess: async (exemplaire) => {
      push({ variant: "success", title: "Exemplaire délivré", description: exemplaire.identifiant });
      queryClient.invalidateQueries({ queryKey: ["classeurs", "mes-exemplaires"] });
      await telecharger(exemplaire.identifiant);
    },
    onError: (error) => push({ variant: "error", title: "Délivrance impossible", description: errorMessage(error) }),
  });

  if (outils.isError && !isRefusal(outils.error)) return <LoadError error={outils.error} onRetry={() => void outils.refetch()} />;
  if (!outils.isSuccess || outils.data.length === 0) return null;
  return (
    <Card data-testid="mes-classeurs">
      <CardContent className="space-y-5 p-5 sm:p-6">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
            <FileSpreadsheet className="h-5 w-5 text-primary" aria-hidden /> Mes classeurs numérotés
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Chaque exemplaire téléchargé depuis votre compte porte son propre numéro. Déposez-le ensuite depuis sa page de vérification : la
            plateforme le compare cellule par cellule à l&apos;original et seuls ses résultats recalculés font foi.
          </p>
        </div>
        <ul className="space-y-2">
          {outils.data.map((outil) => (
            <li key={outil.code} className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 text-sm">
                <p className="font-medium text-foreground [overflow-wrap:anywhere]">{outil.libelle}</p>
                <p className="text-muted-foreground">
                  {outil.reference}
                  {outil.version ? `, version ${outil.version}` : ", aucun modèle en vigueur"}
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => delivrer.mutate(outil.code)}
                loading={delivrer.isPending && delivrer.variables === outil.code}
                disabled={!outil.disponible}
                className="w-full sm:w-auto"
              >
                <Download className="h-4 w-4" aria-hidden /> Obtenir un exemplaire numéroté
              </Button>
            </li>
          ))}
        </ul>
        {exemplaires.isError && !exemplaires.data && <LoadError error={exemplaires.error} onRetry={() => void exemplaires.refetch()} />}
        {exemplaires.data && exemplaires.data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <caption className="sr-only">Mes exemplaires</caption>
              <thead className="text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-3">Identifiant</th>
                  <th scope="col" className="py-2 pr-3">Délivré le</th>
                  <th scope="col" className="py-2 pr-3">Statut</th>
                  <th scope="col" className="py-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {exemplaires.data.map((e) => (
                  <tr key={e.identifiant}>
                    <td className="py-2 pr-3 font-mono text-xs">{e.identifiant}</td>
                    <td className="py-2 pr-3">{formatDateTime(e.delivreLe)}</td>
                    <td className="py-2 pr-3">
                      <Badge tone={STATUT_TONE[e.statut] ?? "muted"}>{e.statutLibelle}</Badge>
                    </td>
                    <td className="py-2">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => telecharger(e.identifiant)}>
                          <Download className="h-4 w-4" aria-hidden /> Fichier
                        </Button>
                        <Link
                          href={`/verifier/classeur/${encodeURIComponent(e.identifiant)}`}
                          className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-foreground hover:bg-surface-muted"
                        >
                          <ShieldCheck className="h-4 w-4" aria-hidden /> Déposer, historique
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
