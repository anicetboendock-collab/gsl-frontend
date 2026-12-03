"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, Download, FileText, Mail } from "lucide-react";
import { errorMessage } from "@/lib/api-client";
import {
  ENGINEER_DATA_PATH,
  ENGINEER_FORM_PATH,
  RESERVE_API,
  formatBytes,
  formatDateTime,
  statusTone,
  type Dossier,
} from "@/lib/reserve-ingenieurs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { downloadFromApi, useEngineerOverview } from "./use-engineer";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Tableau de bord de l'ingénieur (note GCL-SITE-2026-11-RIT, chapitre 6, première ligne) : statut et étapes restantes,
 * pièces, état de la recommandation de la PME, « Parler à quelqu'un ». Tâche TOEFL, opportunités, demandes de présentation,
 * rapport de formation et attestation de Référent : livrables de 2027 (chapitre 8).
 */
export function EngineerDashboard() {
  const { data, isLoading, isError, error, refetch } = useEngineerOverview();
  const { push } = useToast();

  if (isLoading) return <Skeleton className="h-96" />;
  if (isError || !data) return <LoadError error={error} onRetry={() => void refetch()} />;
  const dossier = data.dossier;

  async function downloadPiece(id: string, name: string) {
    try {
      await downloadFromApi(`${RESERVE_API}/pieces/${id}`, name);
    } catch (e) {
      push({ title: "Téléchargement impossible", description: errorMessage(e), variant: "error" });
    }
  }

  return (
    <div className="space-y-6" data-testid="engineer-dashboard">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight">Réserve des ingénieurs du transfert technologique</h1>
          <p className="text-sm text-muted-foreground">
            Bonjour {data.account.fullName}. Besoin d&apos;en parler ? Le bouton « Parler à quelqu&apos;un », en haut de la page,
            affiche les coordonnées de la cellule d&apos;écoute, gratuite et confidentielle.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Mon statut</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {dossier ? <StatusBlock dossier={dossier} /> : <NoDossier />}
        </CardContent>
      </Card>

      {dossier && dossier.status === "DRAFT" && (
        <Card>
          <CardHeader>
            <CardTitle>Étapes de la fiche</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-2 sm:grid-cols-2">
              {dossier.steps.map((s) => (
                <li key={s.step} className="flex items-center gap-2 text-sm">
                  {s.complete ? (
                    <CheckCircle2 className="h-4 w-4 text-success" aria-label="Complète" />
                  ) : (
                    <Circle className="h-4 w-4 text-muted-foreground" aria-label="À compléter" />
                  )}
                  <span className={cn(!s.complete && "text-muted-foreground")}>
                    {s.step}. {s.label}
                  </span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recommandation de la PME</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {dossier ? (
              <>
                <p className="font-medium text-foreground">{dossier.recommendation.companyName || "PME non renseignée"}</p>
                <Badge tone={dossier.recommendation.state === "CONFIRMEE" ? "success" : dossier.recommendation.state === "NON_CONFIRMEE" ? "danger" : "default"}>
                  {dossier.recommendation.label}
                </Badge>
                <p className="text-muted-foreground">
                  Lettre signée et cachetée : {dossier.recommendation.letterUploaded ? "déposée" : "à déposer (obligatoire)"}.
                </p>
                {dossier.status !== "DRAFT" && dossier.recommendation.state === "EN_ATTENTE" && (
                  <p className="text-muted-foreground">Le Programme contactera la PME pour confirmer sa recommandation.</p>
                )}
              </>
            ) : (
              <p className="text-muted-foreground">À renseigner à l&apos;étape 6 de la fiche.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Mes pièces</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {dossier && dossier.pieces.length > 0 ? (
              <ul className="space-y-2">
                {dossier.pieces.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block font-medium text-foreground">{p.slotLabel}</span>
                      <span className="block truncate text-muted-foreground">
                        {p.originalName} · {formatBytes(p.sizeBytes)}
                      </span>
                    </span>
                    <Button variant="ghost" size="icon" onClick={() => downloadPiece(p.id, p.originalName)} aria-label={`Consulter ${p.originalName}`}>
                      <Download className="h-4 w-4" aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">Aucune pièce déposée pour l&apos;instant.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {dossier && dossier.history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Historique de mon dossier</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {dossier.history.map((h) => (
                <li key={h.createdAt + h.toStatus} className="flex flex-wrap gap-x-3">
                  <span className="text-muted-foreground">{formatDateTime(h.createdAt)}</span>
                  <span className="font-medium text-foreground">{h.toStatusLabel}</span>
                  {h.reason && <span className="text-muted-foreground">{h.reason}</span>}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5 text-sm">
          <p className="text-muted-foreground">Consulter, corriger, exporter vos données ou en demander la suppression.</p>
          <Link href={ENGINEER_DATA_PATH}>
            <Button variant="outline" size="sm">
              <FileText className="h-4 w-4" aria-hidden />
              Mes données
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

function NoDossier() {
  return (
    <div className="space-y-3 text-sm">
      <p className="text-foreground">Votre fiche d&apos;enregistrement n&apos;est pas encore commencée.</p>
      <p className="text-muted-foreground">Huit étapes, enregistrées une par une : vous pouvez reprendre à tout moment.</p>
      <Link href={ENGINEER_FORM_PATH}>
        <Button>
          Commencer ma candidature
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </Link>
    </div>
  );
}

function StatusBlock({ dossier }: { dossier: Dossier }) {
  const draft = dossier.status === "DRAFT";
  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={statusTone(dossier.status)}>{dossier.statusLabel}</Badge>
        {dossier.reference && <span className="font-medium text-foreground">Dossier {dossier.reference}</span>}
        {dossier.submittedAt && <span className="text-muted-foreground">soumis le {formatDateTime(dossier.submittedAt)}</span>}
      </div>
      <p className="text-foreground">{dossier.nextStep}</p>
      {draft && dossier.issues.length > 0 && (
        <p className="text-muted-foreground">
          {dossier.issues.length} point{dossier.issues.length > 1 ? "s" : ""} à compléter avant la soumission.
        </p>
      )}
      {!draft && (
        <ol className="flex flex-wrap gap-2" aria-label="Parcours dans la Réserve">
          {dossier.path.map((p) => (
            <li
              key={p.status}
              aria-current={p.current ? "step" : undefined}
              className={cn(
                "rounded-full border px-3 py-1 text-xs",
                p.current ? "border-primary bg-primary-50 text-primary-700" : p.reached ? "border-success/40 text-success" : "border-border text-muted-foreground",
              )}
            >
              {p.label}
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap gap-3">
        {dossier.editable && (
          <Link href={ENGINEER_FORM_PATH}>
            <Button variant={draft ? "primary" : "outline"}>
              {draft ? "Continuer ma candidature" : "Corriger mon dossier"}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
          </Link>
        )}
        <a href="mailto:contact@generationcontenulocal.cd?subject=R%C3%A9serve%20des%20ing%C3%A9nieurs" className="inline-flex">
          <Button variant="ghost">
            <Mail className="h-4 w-4" aria-hidden />
            Écrire au Programme
          </Button>
        </a>
      </div>
    </div>
  );
}
