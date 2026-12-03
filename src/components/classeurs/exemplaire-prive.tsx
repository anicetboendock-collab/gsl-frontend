"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileUp, GitCompare, History } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";
import { type ClasseurDepot, type ClasseurDetail, type ClasseurEcart, downloadFromApi, formatDateTime } from "@/lib/classeurs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { DepotResult, EcartsTable } from "@/components/classeurs/ecarts";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

/** Depot d'un fichier (titulaire ou delegataire) ou simple comparaison sans enregistrement (Incubateur, suivi). */
export function DepotForm({ identifiant, mode, onDone }: { identifiant?: string; mode: "depot" | "comparaison"; onDone?: () => void }) {
  const { push } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [depot, setDepot] = useState<ClasseurDepot | null>(null);
  const [comparaison, setComparaison] = useState<{ ecarts: ClasseurEcart[]; structureConforme: boolean; memeExemplaire: boolean } | null>(null);
  const send = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      form.append("file", file as File);
      if (mode === "depot") {
        if (identifiant) form.append("identifiant", identifiant);
        return { kind: "depot" as const, data: (await apiClient.upload<ClasseurDepot>("/classeurs/depots", form)).data! };
      }
      const url = `/classeurs/exemplaires/${encodeURIComponent(identifiant ?? "")}/comparaison`;
      return { kind: "comparaison" as const, data: (await apiClient.upload<NonNullable<typeof comparaison>>(url, form)).data! };
    },
    onSuccess: (result) => {
      if (result.kind === "depot") setDepot(result.data);
      else setComparaison(result.data);
      setFile(null);
      if (input.current) input.current.value = "";
      onDone?.();
    },
    onError: (error) => push({ variant: "error", title: mode === "depot" ? "Dépôt refusé" : "Comparaison impossible", description: errorMessage(error) }),
  });
  const id = `classeur-fichier-${mode}-${identifiant ?? "nouveau"}`;
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <Label htmlFor={id}>{mode === "depot" ? "Classeur à déposer (.xlsx, 10 Mo au plus)" : "Fichier à comparer (.xlsx)"}</Label>
          <input
            id={id}
            ref={input}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="focus-ring mt-1 block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-surface-muted file:px-3 file:py-1 file:text-sm"
          />
        </div>
        <Button onClick={() => send.mutate()} loading={send.isPending} disabled={!file} className="w-full sm:w-auto">
          <FileUp className="h-4 w-4" aria-hidden /> {mode === "depot" ? "Déposer" : "Comparer"}
        </Button>
      </div>
      {depot && <DepotResult depot={depot} />}
      {comparaison && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Badge tone={comparaison.memeExemplaire ? "success" : "danger"}>
              {comparaison.memeExemplaire ? "Même identifiant" : "Identifiant différent"}
            </Badge>
            <Badge tone={comparaison.structureConforme ? "success" : "danger"}>
              {comparaison.structureConforme ? "Structure conforme" : "Structure modifiée"}
            </Badge>
          </div>
          <EcartsTable ecarts={comparaison.ecarts} />
        </div>
      )}
    </div>
  );
}

function VersionsCompare({ identifiant, max }: { identifiant: string; max: number }) {
  const [de, setDe] = useState(0);
  const [a, setA] = useState(max);
  const query = useQuery({
    queryKey: ["classeurs", identifiant, "comparaison", de, a],
    queryFn: async () =>
      (await apiClient.get<{ ecarts: ClasseurEcart[] }>(`/classeurs/exemplaires/${encodeURIComponent(identifiant)}/comparaison?de=${de}&a=${a}`)).data!,
    enabled: de !== a,
  });
  const options = Array.from({ length: max + 1 }, (_, n) => n);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <Label htmlFor={`de-${identifiant}`}>De la version</Label>
          <Select id={`de-${identifiant}`} value={de} onChange={(e) => setDe(Number(e.target.value))}>
            {options.map((n) => (
              <option key={n} value={n}>
                {n === 0 ? "0 (délivrée)" : n}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor={`a-${identifiant}`}>à la version</Label>
          <Select id={`a-${identifiant}`} value={a} onChange={(e) => setA(Number(e.target.value))}>
            {options.map((n) => (
              <option key={n} value={n}>
                {n === 0 ? "0 (délivrée)" : n}
              </option>
            ))}
          </Select>
        </div>
      </div>
      {de === a ? (
        <p className="text-sm text-muted-foreground">Choisissez deux versions différentes.</p>
      ) : query.isError && !query.data ? (
        <LoadError error={query.error} onRetry={() => void query.refetch()} />
      ) : query.isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : (
        <EcartsTable ecarts={query.data?.ecarts ?? []} />
      )}
    </div>
  );
}

/**
 * Partie reservee de la page de verification (section 9) : titulaire, delegataire, Incubateur et responsables du suivi.
 * Depot ou comparaison d'un fichier, historique des versions, rapports. Rien n'est affiche aux autres visiteurs.
 */
export function ExemplairePrive({ identifiant }: { identifiant: string }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const session = useSession();
  const query = useQuery({
    queryKey: ["classeurs", "exemplaire", identifiant],
    queryFn: async () => (await apiClient.get<ClasseurDetail>(`/classeurs/exemplaires/${encodeURIComponent(identifiant)}`)).data!,
    retry: false,
    // Visiteur anonyme : aucun appel (la page publique suffit) ; autre compte : 404, rien n'est affiche.
    enabled: session.isAuthenticated,
  });
  if (session.isLoading || (session.isAuthenticated && query.isLoading)) return <Skeleton className="mt-8 h-32 w-full" />;
  if (session.isAuthenticated && query.error && !query.data && !isRefusal(query.error)) {
    return (
      <div className="mt-8">
        <LoadError error={query.error} onRetry={() => void query.refetch()} />
      </div>
    );
  }
  if (!session.isAuthenticated || query.error || !query.data) {
    return !session.isAuthenticated ? (
      <p className="mt-8 text-sm text-muted-foreground">
        Titulaire de cet exemplaire ?{" "}
        <Link href={`/connexion?next=${encodeURIComponent(`/verifier/classeur/${identifiant}`)}`} className="font-medium text-primary-700 hover:underline">
          Connectez-vous
        </Link>{" "}
        pour déposer votre classeur et consulter son historique.
      </p>
    ) : null;
  }
  const { exemplaire, versions, depots } = query.data;
  const peutDeposer = exemplaire.statut !== "REVOQUE";
  const telecharger = async (version: number) => {
    try {
      await downloadFromApi(`/classeurs/exemplaires/${encodeURIComponent(identifiant)}/fichier?version=${version}`, `${identifiant}.xlsx`);
    } catch (error) {
      push({ variant: "error", title: "Téléchargement impossible", description: errorMessage(error) });
    }
  };
  return (
    <div className="mt-8 space-y-6" data-testid="classeur-prive">
      <Card>
        <CardContent className="space-y-4 p-5">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <FileUp className="h-5 w-5 text-primary" aria-hidden />
            {exemplaire.estTitulaire || peutDeposer ? "Déposer ou comparer un fichier" : "Comparer un fichier"}
          </h2>
          <p className="text-sm text-muted-foreground">
            Le fichier est comparé cellule par cellule à la dernière version enregistrée. Une modification d&apos;une cellule verrouillée (formule,
            libellé, seuil) est refusée ; une modification des données saisies crée une nouvelle version.
          </p>
          <DepotForm
            identifiant={identifiant}
            mode={exemplaire.estTitulaire && peutDeposer ? "depot" : "comparaison"}
            onDone={() => queryClient.invalidateQueries({ queryKey: ["classeurs", "exemplaire", identifiant] })}
          />
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-4 p-5">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <History className="h-5 w-5 text-primary" aria-hidden /> Historique des versions
          </h2>
          <ul className="divide-y divide-border">
            {versions.map((v) => (
              <li key={v.numero} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-foreground">
                    {v.numero === 0 ? "Version 0 : exemplaire délivré" : `Version ${v.numero}`}
                    <span className="ml-2 font-normal text-muted-foreground">
                      {formatDateTime(v.creeLe)}
                      {v.auteurNom ? `, ${v.auteurNom}` : ""}
                    </span>
                  </p>
                  {v.numero > 0 && <p className="text-muted-foreground">{v.nombreEcarts} cellule(s) modifiée(s)</p>}
                  {v.recalcul && <p className="text-muted-foreground">Recalcul : {v.recalcul.statutLibelle}</p>}
                </div>
                <Button size="sm" variant="outline" onClick={() => telecharger(v.numero)}>
                  <Download className="h-4 w-4" aria-hidden /> Fichier
                </Button>
              </li>
            ))}
          </ul>
          {versions.length > 1 && (
            <div className="border-t border-border pt-4">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <GitCompare className="h-4 w-4" aria-hidden /> Comparer deux versions
              </h3>
              <VersionsCompare identifiant={identifiant} max={versions.at(-1)?.numero ?? 0} />
            </div>
          )}
        </CardContent>
      </Card>
      {depots.length > 0 && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <h2 className="font-display text-lg font-semibold">Dépôts et rapports de comparaison</h2>
            <ul className="space-y-6">
              {depots.map((d) => (
                <li key={d.id} className="space-y-2 border-t border-border pt-4 first:border-t-0 first:pt-0">
                  <p className="text-sm text-muted-foreground">
                    {formatDateTime(d.creeLe)}
                    {d.deposantNom ? `, déposé par ${d.deposantNom}` : ""} · {d.nomFichier}
                  </p>
                  <DepotResult depot={d} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
