"use client";

import Link from "next/link";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clapperboard, ExternalLink, Globe2, PowerOff, XCircle } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FieldError, Label, Textarea } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/arbitrage/badges";
import { AttestationTable } from "@/components/arbitrage/lso-public";
import { DecisionView } from "@/components/arbitrage/decision-view";
import { errorMessage, useDecision, useIndexActivation, useIndexPreview, useLsoDecisions } from "@/components/arbitrage/queries";
import { ATTESTATION_STATUS_LABELS, LSO_STAGE_LABELS, formatDateFr, type IndexActionEntry } from "@/lib/arbitrage";
import { useSession } from "@/hooks/use-session";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Index public LSO, Coordination Generale (specification GCL-LSO-2026-01-DEV, section 4 ; precision du 12 novembre 2026) :
 * l'index n'est jamais ouvert automatiquement. Il est devoile pendant la ceremonie du Local Content Share Award (30 juin 2028,
 * Kinshasa) : un compte demande, un second compte distinct confirme. La repetition de la veille rejoue le meme geste sans
 * rien publier ; seuls les comptes internes voient l'apercu.
 */
export default function AdminIndexLsoPage() {
  const { user } = useSession();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { data: state, isLoading, error: stateError, refetch: reloadState } = useIndexActivation();
  const preview = useIndexPreview(!!state?.rehearsal);
  const decided = useLsoDecisions("DECIDED");
  const published = useLsoDecisions("PUBLISHED");
  const [busy, setBusy] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ action: IndexActionEntry["action"]; label: string } | null>(null);
  const [motifTouched, setMotifTouched] = useState(false);

  async function call(key: string, path: string, body?: unknown, success = "Enregistré") {
    setBusy(key);
    try {
      await apiClient.post(path, body);
      push({ title: success, variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["arbitrage"] });
    } catch (error) {
      push({ title: "Action impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(null);
    }
  }

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (!state) return <LoadError error={stateError} onRetry={() => void reloadState()} />;

  const pending = state.pending;
  const mine = pending && pending.requestedById === user?.id;
  // Le motif est demandé dans une modale ; il est obligatoire (10 caractères) pour une désactivation.
  const motifNeeded = ask?.action === "DEACTIVATE";
  const motifInvalid = motifNeeded && reason.trim().length < 10;
  const openAsk = (action: IndexActionEntry["action"], label: string) => {
    setReason("");
    setMotifTouched(false);
    setAsk({ action, label });
  };
  async function confirmAsk() {
    if (!ask) return;
    setMotifTouched(true);
    if (motifInvalid) return;
    await call(ask.action, "/arbitrage/index/activation", { action: ask.action, reason }, ask.label);
    setAsk(null);
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Index public des Licences Sociales d'Opérer"
        description="Activation manuelle à double validation, répétition de la veille, publication et retrait des attestations LSO."
      />

      {!state.published && (
        <div role="note" className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm text-foreground" data-testid="index-closed-note">
          L&apos;index public n&apos;est pas ouvert : le premier index est prévu le 30 juin 2028. Avant cette date, seule la répétition est possible ; aucune
          attestation GCL-LSO ne peut être publiée.
        </div>
      )}

      <Modal
        open={ask !== null}
        onClose={() => setAsk(null)}
        locked={busy !== null}
        title="Demander l'action sur l'index"
        description={ask ? `${ask.label.replace(/ demandée$/, "")} : une seconde validation par un autre compte est requise.` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsk(null)} disabled={busy !== null} className="text-muted-foreground">
              Annuler
            </Button>
            <Button onClick={() => void confirmAsk()} loading={busy !== null}>
              Envoyer la demande
            </Button>
          </>
        }
      >
        <Label htmlFor="index-motif">{motifNeeded ? "Motif (obligatoire, 10 caractères minimum)" : "Motif (facultatif)"}</Label>
        <Textarea id="index-motif" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={motifTouched && motifInvalid ? true : undefined} />
        <FieldError message={motifTouched && motifInvalid ? "Indiquez le motif de la désactivation (10 caractères au moins)." : undefined} />
      </Modal>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>État de l&apos;index</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Badge tone={state.published ? "success" : "muted"}>{state.published ? "Ouvert au public" : "Avant publication"}</Badge>
              {state.rehearsal && <Badge tone="warning">Répétition en cours (non publique)</Badge>}
            </div>
          </div>
          <CardDescription>
            Ouverture possible à partir du {formatDateFr(state.openingAt, true)} (heure de Kinshasa), jamais automatiquement : un compte de
            la Coordination Générale demande, un second compte distinct confirme. Chaque action est journalisée. Double authentification
            obligatoire.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {pending ? (
            <div className="space-y-3 rounded-md bg-warning/10 p-4 text-sm" data-testid="index-pending">
              <p className="font-medium text-foreground">
                {pending.actionLabel} demandée par {pending.requestedByName ?? "un compte"} le {formatDateFr(pending.requestedAt, true)}
                {pending.reason ? `, motif : ${pending.reason}` : ""}.
              </p>
              <p className="text-muted-foreground">
                En attente de la seconde validation par un autre compte de la Coordination Générale (jusqu&apos;au{" "}
                {formatDateFr(pending.expiresAt, true)}).
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() => call("confirm", `/arbitrage/index/activation/${pending.id}/confirmer`, undefined, "Action confirmée et exécutée")}
                  loading={busy === "confirm"}
                  disabled={!!mine}
                >
                  <CheckCircle2 className="h-4 w-4" /> Confirmer (seconde validation)
                </Button>
                <Button variant="outline" onClick={() => call("cancel", `/arbitrage/index/activation/${pending.id}/annuler`, undefined, "Demande annulée")} loading={busy === "cancel"}>
                  <XCircle className="h-4 w-4" /> Annuler la demande
                </Button>
              </div>
              {mine && <p className="text-xs text-muted-foreground">Vous avez fait la demande : un autre compte doit la confirmer.</p>}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {!state.published && (
                  <Button onClick={() => openAsk("ACTIVATE", "Activation demandée")} loading={busy === "ACTIVATE"} disabled={!state.activationAllowed}>
                    <Globe2 className="h-4 w-4" /> Demander l&apos;ouverture de l&apos;index
                  </Button>
                )}
                {!state.published && !state.rehearsal && (
                  <Button variant="outline" onClick={() => openAsk("REHEARSAL_START", "Répétition demandée")} loading={busy === "REHEARSAL_START"}>
                    <Clapperboard className="h-4 w-4" /> Demander une répétition
                  </Button>
                )}
                {state.rehearsal && (
                  <Button variant="outline" onClick={() => openAsk("REHEARSAL_END", "Répétition terminée")} loading={busy === "REHEARSAL_END"}>
                    <Clapperboard className="h-4 w-4" /> Terminer la répétition
                  </Button>
                )}
                {state.published && (
                  <Button variant="danger" onClick={() => openAsk("DEACTIVATE", "Désactivation demandée")} loading={busy === "DEACTIVATE"}>
                    <PowerOff className="h-4 w-4" /> Demander la désactivation
                  </Button>
                )}
              </div>
              {!state.activationAllowed && (
                <p className="text-xs text-muted-foreground">
                  Ouverture impossible avant le 30 juin 2028 à 00 h 00, heure de Kinshasa (bouton grisé, refus de l&apos;API).
                </p>
              )}
            </div>
          )}
          <Link href="/index-lso" target="_blank" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
            Voir la page publique <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </CardContent>
      </Card>

      {state.rehearsal && (
        <Card data-testid="index-preview">
          <CardHeader>
            <CardTitle>Aperçu de la répétition</CardTitle>
            <CardDescription>
              Visible des seuls comptes internes. Rien n&apos;est publié : la page publique reste « avant publication », aucun numéro
              d&apos;attestation n&apos;est attribué, aucun courriel n&apos;est envoyé.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {preview.isLoading ? (
              <Skeleton className="h-40 w-full" />
            ) : preview.isError && !preview.data ? (
              <LoadError error={preview.error} onRetry={() => void preview.refetch()} />
            ) : preview.data?.items.length ? (
              <AttestationTable items={preview.data.items} preview />
            ) : (
              <p className="text-sm text-muted-foreground">Aucune décision publiable à ce jour.</p>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Décisions rendues et attestations publiées</CardTitle>
          <CardDescription>
            Seules les décisions des classes A et B, validées par le Comité d&apos;évaluation LSO après 30 jours de contradiction, peuvent
            être publiées. Les classes C et D ne le sont jamais.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {[decided, published].some((q) => q.isError && !q.data) && (
            <LoadError error={decided.error ?? published.error} onRetry={() => [decided, published].forEach((q) => void q.refetch())} />
          )}
          <ul className="divide-y divide-border text-sm">
            {[...(decided.data ?? []), ...(published.data ?? [])].map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span>
                  <span className="font-medium text-foreground">{d.entityName}</span> · {d.site || "site non renseigné"} · classe{" "}
                  {d.classification}
                  {d.attestationNumber ? ` · ${d.attestationNumber}` : ""}
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <Badge tone={LSO_STAGE_LABELS[d.stage].tone}>{LSO_STAGE_LABELS[d.stage].label}</Badge>
                  {d.attestationStatus && (
                    <Badge tone={ATTESTATION_STATUS_LABELS[d.attestationStatus].tone}>{ATTESTATION_STATUS_LABELS[d.attestationStatus].label}</Badge>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setSelected(selected === d.id ? null : d.id)}>
                    {selected === d.id ? "Fermer" : "Ouvrir"}
                  </Button>
                </span>
              </li>
            ))}
          </ul>
          {selected && <SelectedDecision id={selected} />}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Journal des actions sur l&apos;index</CardTitle>
          <CardDescription>Auteur, confirmateur, date et heure de chaque demande ; non modifiable.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="table-stack w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs uppercase text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">État</th>
                <th className="px-4 py-3">Demandée par</th>
                <th className="px-4 py-3">Confirmée par</th>
                <th className="px-4 py-3">Motif</th>
              </tr>
            </thead>
            <tbody>
              {state.journal.map((e) => (
                <tr key={e.id} className="border-b border-border/60 last:border-0">
                  <td data-primary className="px-4 py-3 font-medium">{e.actionLabel}</td>
                  <td data-label="État" className="px-4 py-3">{e.statusLabel}</td>
                  <td data-label="Demandée par" className="px-4 py-3">
                    {e.requestedByName ?? "–"}, {formatDateFr(e.requestedAt, true)}
                  </td>
                  <td data-label="Confirmée par" className="px-4 py-3">
                    {e.confirmedByName ? `${e.confirmedByName}, ${formatDateFr(e.confirmedAt, true)}` : e.closedByName ? `${e.closedByName} (clôture)` : "–"}
                  </td>
                  <td data-label="Motif" className="px-4 py-3">{e.reason || "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

function SelectedDecision({ id }: { id: string }) {
  const { data, isLoading, isError, error, refetch } = useDecision(id);
  if (isLoading) return <Skeleton className="mt-4 h-64 w-full" />;
  if (isError && !data) {
    return (
      <div className="mt-4">
        <LoadError error={error} onRetry={() => void refetch()} />
      </div>
    );
  }
  if (!data) return null;
  return (
    <div className="mt-4">
      <DecisionView decision={data} mode="coordination" />
    </div>
  );
}
