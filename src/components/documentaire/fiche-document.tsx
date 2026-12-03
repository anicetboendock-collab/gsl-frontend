"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Download, FileText, Lock, ShieldCheck } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";
import { formatDate } from "@/lib/dashboard";
import {
  NIVEAU_TONE,
  STATUT_TONE,
  ficheApiPath,
  formatTaille,
  referencePath,
  type FicheDoc,
  type FicheReservee,
} from "@/lib/documentaire";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { LecteurPdf } from "@/components/documentaire/lecteur-pdf";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

async function telecharger(path: string, nom: string) {
  const { blob } = await apiClient.getBlob(path);
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nom;
  lien.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Fiche d'un document (adresses /documents/{reference} et /documents/{reference}/v/{version}). Un visiteur ou un profil
 * non autorisé ne voit que « Document réservé » : l'API ne renvoie alors ni titre ni contenu (recette 1).
 */
export function FicheDocument({ reference, version, basePath = "/documents" }: { reference: string; version: string | null; basePath?: string }) {
  const { user } = useSession();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [lecture, setLecture] = useState(false);
  const [busy, setBusy] = useState(false);
  const key = ["documentaire", "fiche", reference, version ?? ""];
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient.get<FicheDoc | FicheReservee>(ficheApiPath(reference, version))).data!,
    retry: false,
  });

  if (query.isLoading) return <Skeleton className="h-64 w-full" />;
  if (query.isError && !query.data && !isRefusal(query.error)) return <LoadError error={query.error} onRetry={() => void query.refetch()} />;
  if (query.isError || !query.data) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          {errorMessage(query.error, "Document introuvable.")}
        </CardContent>
      </Card>
    );
  }

  const data = query.data;
  if (data.reserve) {
    const next = `${basePath}/${referencePath(reference)}${version ? `/v/${encodeURIComponent(version)}` : ""}`;
    return (
      <Card data-testid="gd-reserve">
        <CardContent className="space-y-4 py-10 text-center">
          <Lock className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden />
          <p className="font-mono text-xs text-muted-foreground">{data.reference}</p>
          {data.titre && <p className="font-display text-lg font-semibold text-foreground">{data.titre}</p>}
          {data.resumePublic && <p className="mx-auto max-w-xl text-sm text-foreground">{data.resumePublic}</p>}
          <p className="font-display text-lg font-semibold text-foreground">{data.message}</p>
          {!user && (
            <Link
              href={`/connexion?next=${encodeURIComponent(next)}`}
              className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-700"
            >
              Se connecter
            </Link>
          )}
          {data.motif === "MFA_REQUIRED" && (
            <p className="text-sm text-muted-foreground">Activez la double authentification depuis votre espace, puis reconnectez-vous.</p>
          )}
        </CardContent>
      </Card>
    );
  }

  const fiche = data;
  const v = fiche.version;
  const apiVersion = ficheApiPath(fiche.reference, v.numero);
  const strict = fiche.niveau === "STRICT";
  const nomFichier = `${fiche.reference.replace(/\//g, "-")}_v${v.numero.replace(".", "-")}`;

  async function action(fn: () => Promise<unknown>, succes?: string) {
    setBusy(true);
    try {
      await fn();
      if (succes) push({ variant: "success", title: succes });
    } catch (error) {
      push({ variant: "error", title: "Action impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="space-y-2">
        <p className="font-mono text-xs text-muted-foreground">{fiche.reference}</p>
        <h1 className="font-display text-2xl font-bold text-foreground [overflow-wrap:anywhere]">{fiche.titre}</h1>
        <div className="flex flex-wrap gap-2">
          <Badge tone={NIVEAU_TONE[fiche.niveau]}>{fiche.niveauLabel}</Badge>
          <Badge tone={STATUT_TONE[v.statut]}>
            Version {v.numero} · {v.statutLabel}
          </Badge>
          <Badge tone="muted">{fiche.rubriqueLabel}</Badge>
          <Badge tone="muted">{fiche.familleLabel}</Badge>
        </div>
      </div>

      {fiche.plusRecente && (
        <p role="status" className="rounded-lg border border-warning/30 bg-warning/5 p-3 text-sm text-foreground">
          Une version plus récente existe :{" "}
          <Link className="font-medium text-primary underline" href={`${basePath}/${referencePath(fiche.reference)}`}>
            version {fiche.plusRecente}
          </Link>
          .
        </p>
      )}
      {v.statut === "PROJET" && (
        <p className="rounded-lg border border-warning/30 bg-warning/5 p-3 text-sm text-foreground">
          Projet soumis à l&apos;adoption : chaque page porte le filigrane « PROJET, non adopté ».
        </p>
      )}
      {fiche.abrogee && <p className="rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger">Ce document est abrogé.</p>}

      <Card>
        <CardHeader>
          <CardTitle>Version {v.numero}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Propriétaire</dt>
              <dd className="text-foreground">{fiche.proprietaire}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Instance d&apos;adoption</dt>
              <dd className="text-foreground">{fiche.instanceAdoption}</dd>
            </div>
            {v.dateAdoption && (
              <div>
                <dt className="text-muted-foreground">Adoptée le</dt>
                <dd className="text-foreground">
                  {formatDate(v.dateAdoption)} {v.deliberation && <span className="font-mono text-xs">({v.deliberation})</span>}
                </dd>
              </div>
            )}
            {v.dateEntreeVigueur && (
              <div>
                <dt className="text-muted-foreground">Entrée en vigueur</dt>
                <dd className="text-foreground">{formatDate(v.dateEntreeVigueur)}</dd>
              </div>
            )}
            <div>
              <dt className="text-muted-foreground">Fichier</dt>
              <dd className="text-foreground">
                PDF · {v.pages} pages · {formatTaille(v.taille)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">Empreinte SHA-256</dt>
              <dd className="break-all font-mono text-xs text-foreground">{v.empreinte}</dd>
            </div>
          </dl>
          {v.notesDeVersion && <p className="whitespace-pre-line text-sm text-foreground">{v.notesDeVersion}</p>}
          {fiche.resumePublic && <p className="text-sm text-foreground">{fiche.resumePublic}</p>}

          <div className="flex flex-wrap gap-2">
            <Button variant={lecture ? "secondary" : "primary"} onClick={() => setLecture((x) => !x)} data-testid="gd-lire">
              <BookOpen className="h-4 w-4" aria-hidden /> {lecture ? "Fermer la lecture" : "Lire à l'écran"}
            </Button>
            {fiche.actions.telecharger && (
              <Button variant="outline" loading={busy} onClick={() => action(() => telecharger(`${apiVersion}/pdf`, `${nomFichier}.pdf`))}>
                <Download className="h-4 w-4" aria-hidden /> Télécharger le PDF
              </Button>
            )}
            {fiche.actions.source && (
              <Button variant="outline" loading={busy} onClick={() => action(() => telecharger(`${apiVersion}/source`, `${nomFichier}.docx`))}>
                <FileText className="h-4 w-4" aria-hidden /> Source Word
              </Button>
            )}
          </div>
          {!fiche.actions.telecharger && (
            <p className="text-xs text-muted-foreground">Strictement confidentiel : aucun téléchargement, lecture à l&apos;écran seulement.</p>
          )}
          {fiche.accuseLecture && (
            <div className="rounded-lg border border-border p-3 text-sm">
              {fiche.accuseLecture.fait ? (
                <p className="flex items-center gap-2 text-success">
                  <ShieldCheck className="h-4 w-4" aria-hidden /> Lu et accepté le {formatDate(fiche.accuseLecture.le)}.
                </p>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-foreground">La lecture de ce document vous est demandée.</span>
                  <Button
                    size="sm"
                    loading={busy}
                    onClick={() =>
                      action(async () => {
                        await apiClient.post(`${apiVersion}/accuse`);
                        await queryClient.invalidateQueries({ queryKey: ["documentaire"] });
                      }, "Accusé de lecture enregistré")
                    }
                  >
                    J&apos;ai lu et j&apos;accepte
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {lecture && <LecteurPdf path={`${apiVersion}/lecture`} titre={fiche.titre} strict={strict} />}

      {fiche.versions.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Versions consultables</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border">
              {fiche.versions.map((item) => (
                <li key={item.numero} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <Link className="text-primary underline" href={`${basePath}/${referencePath(fiche.reference)}/v/${encodeURIComponent(item.numero)}`}>
                    Version {item.numero}
                  </Link>
                  <Badge tone={STATUT_TONE[item.statut]}>{item.statutLabel}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
