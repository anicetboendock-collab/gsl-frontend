"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { AdminHeading } from "@/components/public-forms/admin-kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { type Engagement, type TableauApport, dateFr, useTableauApport, usd } from "@/components/sujets-comite/api";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

/**
 * Engagement de l'apport (GCL-SPEC-VAL-2026-01 §7.5) : enveloppe de l'exercice saisie par l'administrateur (décision Q9 :
 * aucun montant par défaut), engagements confirmés par la gestion financière, file d'attente par ordre de validation.
 * Le comité technique consulte, il ne finance pas : les boutons n'apparaissent qu'aux comptes habilités (contrôle serveur).
 */
export default function ApportPage() {
  const { data, isLoading, error, refetch } = useTableauApport();
  if (isLoading) return <Skeleton className="h-96" />;
  if (error && !data && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (error || !data) return <EmptyState title="Apport indisponible" description={errorMessage(error)} />;
  return (
    <div className="min-w-0 space-y-6">
      <AdminHeading title="Apport de l'exercice">
        L&apos;apport de l&apos;Incubateur est engagé dans la limite des ressources de l&apos;exercice ; la plateforme ne promet jamais un
        financement au-delà de cette limite.
      </AdminHeading>
      {data.exercice ? <Situation tableau={data} /> : <OuvrirExercice peut={data.peutSaisirEnveloppe} />}
      <EngagementsCard
        titre="Engagements à confirmer"
        description="Proposés à la validation du sujet ; la confirmation ouvre le sujet si le disponible le permet."
        rows={data.proposes}
        peut={data.peutEngager}
      />
      <EngagementsCard
        titre="File d'attente (ouverture prévue sur l'exercice suivant)"
        description="Classée par date de validation ; un cofinancement enregistré permet d'ouvrir plus tôt."
        rows={data.fileAttente}
        peut={data.peutEngager}
        file
      />
    </div>
  );
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["sujets-apport"] });
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-surface p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 break-words font-display text-lg font-bold tabular-nums text-foreground">{value}</p>
    </div>
  );
}

function Situation({ tableau }: { tableau: TableauApport }) {
  const ex = tableau.exercice!;
  const s = ex.situation;
  const { push } = useToast();
  const invalidate = useInvalidate();
  const [enveloppe, setEnveloppe] = useState(ex.enveloppeUsd);
  const [motif, setMotif] = useState("");
  const modifier = useMutation({
    mutationFn: () => apiClient.patch(`/admin/sujets-apport/exercices/${ex.id}`, { enveloppeUsd: enveloppe, motif }),
    onSuccess: () => {
      setMotif("");
      push({ variant: "success", title: "Enveloppe mise à jour" });
      invalidate();
    },
    onError: (e) => push({ variant: "error", title: "Modification refusée", description: errorMessage(e) }),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Exercice {ex.annee}</CardTitle>
        {ex.budgetLine && (
          <CardDescription>
            Ligne budgétaire {ex.budgetLine.code} : {ex.budgetLine.label} (rapprochement en lecture seule)
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="situation-enveloppe">
          <Stat label="Enveloppe" value={usd(s.enveloppeUsd)} />
          <Stat label={`Engagé (${s.engagementsConfirmes} sujet(s))`} value={usd(s.engageUsd)} />
          <Stat label="Payé sur les tranches" value={usd(s.consommeUsd)} />
          <Stat label="Disponible" value={usd(s.disponibleUsd)} />
        </div>
        <p className="text-xs text-muted-foreground">
          Les tranches payées par le circuit de la dépense consomment la réservation de leur sujet sans s&apos;y ajouter. Dépenses hors
          sujets de la ligne : {usd(s.depensesHorsSujetsUsd)} ; dépassements : {usd(s.depassementsUsd)}.
        </p>
        {tableau.peutSaisirEnveloppe && (
          <form
            className="grid gap-3 border-t border-border pt-4 sm:grid-cols-[1fr_2fr_auto] sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              modifier.mutate();
            }}
          >
            <div>
              <Label htmlFor="enveloppe">Enveloppe (USD)</Label>
              <Input id="enveloppe" inputMode="decimal" value={enveloppe} onChange={(e) => setEnveloppe(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="enveloppe-motif">Motif de la modification</Label>
              <Input id="enveloppe-motif" value={motif} onChange={(e) => setMotif(e.target.value)} />
            </div>
            <Button type="submit" variant="outline" loading={modifier.isPending} disabled={motif.trim().length < 5}>
              Modifier
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function OuvrirExercice({ peut }: { peut: boolean }) {
  const { push } = useToast();
  const invalidate = useInvalidate();
  const [annee, setAnnee] = useState(String(new Date().getFullYear()));
  const [enveloppe, setEnveloppe] = useState("");
  const ouvrir = useMutation({
    mutationFn: () => apiClient.post("/admin/sujets-apport/exercices", { annee: Number(annee), enveloppeUsd: enveloppe }),
    onSuccess: () => {
      push({ variant: "success", title: "Exercice ouvert" });
      invalidate();
    },
    onError: (e) => push({ variant: "error", title: "Ouverture refusée", description: errorMessage(e) }),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Enveloppe de l&apos;exercice non saisie</CardTitle>
        <CardDescription>Aucun financement n&apos;est possible tant que l&apos;administrateur n&apos;a pas saisi l&apos;enveloppe.</CardDescription>
      </CardHeader>
      {peut && (
        <CardContent>
          <form
            className="grid gap-3 sm:grid-cols-[8rem_1fr_auto] sm:items-end"
            data-testid="ouvrir-exercice"
            onSubmit={(e) => {
              e.preventDefault();
              ouvrir.mutate();
            }}
          >
            <div>
              <Label htmlFor="annee">Exercice</Label>
              <Input id="annee" inputMode="numeric" value={annee} onChange={(e) => setAnnee(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="enveloppe-initiale">Enveloppe des apports (USD)</Label>
              <Input id="enveloppe-initiale" inputMode="decimal" value={enveloppe} onChange={(e) => setEnveloppe(e.target.value)} />
            </div>
            <Button type="submit" loading={ouvrir.isPending} disabled={!enveloppe}>
              Ouvrir l&apos;exercice
            </Button>
          </form>
        </CardContent>
      )}
    </Card>
  );
}

function EngagementsCard({
  titre,
  description,
  rows,
  peut,
  file = false,
}: {
  titre: string;
  description: string;
  rows: Engagement[];
  peut: boolean;
  file?: boolean;
}) {
  const { push } = useToast();
  const invalidate = useInvalidate();
  const action = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown }) => apiClient.post<{ resultat?: string }>(path, body),
    onSuccess: (res) => {
      const r = res.data?.resultat;
      push({
        variant: r && r !== "CONFIRME" ? "warning" : "success",
        title:
          r === "EN_FILE_ENVELOPPE"
            ? "Enveloppe atteinte : sujet placé en file d'attente"
            : r === "EN_FILE_PRIORITE"
              ? "Des sujets validés plus tôt attendent : sujet placé en file d'attente"
              : "Opération enregistrée",
      });
      invalidate();
    },
    onError: (e) => push({ variant: "error", title: "Opération refusée", description: errorMessage(e) }),
  });
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle>{titre}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          {file && peut && rows.length > 0 && (
            <Button variant="outline" size="sm" onClick={() => action.mutate({ path: "/admin/sujets-apport/file/ouverture" })}>
              Ouvrir la file
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun engagement.</p>
        ) : (
          <ul className="space-y-3">
            {rows.map((e) => (
              <li key={e.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">{e.sujet.code}</span>
                    <Badge tone={e.statut === "EN_FILE" ? "warning" : "primary"}>{e.statutLabel}</Badge>
                  </div>
                  <p className="mt-1 break-words text-sm font-medium text-foreground">{e.sujet.titre}</p>
                  <p className="text-xs text-muted-foreground">
                    Validé le {dateFr(e.valideLe)} · apport {usd(e.apportUsd)}
                    {Number(e.cofinancementUsd) > 0 ? ` · cofinancement ${usd(e.cofinancementUsd)} (${e.cofinancementSource})` : ""} · imputé{" "}
                    {usd(e.montantUsd)}
                  </p>
                </div>
                {peut && (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => action.mutate({ path: `/admin/sujets-apport/engagements/${e.id}/confirmation` })}>
                      Confirmer
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const montant = window.prompt("Montant du cofinancement (USD)");
                        const source = montant ? window.prompt("Cofinanceur") : null;
                        if (montant && source)
                          action.mutate({ path: `/admin/sujets-apport/engagements/${e.id}/cofinancement`, body: { montantUsd: montant, source } });
                      }}
                    >
                      Cofinancement
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        const motif = window.prompt("Motif de l'annulation");
                        if (motif) action.mutate({ path: `/admin/sujets-apport/engagements/${e.id}/annulation`, body: { motif } });
                      }}
                    >
                      Annuler
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
