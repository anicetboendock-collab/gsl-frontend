"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Lock, Clock, LogOut, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { formatDateTime, PIECE_LABELS } from "@/lib/kyu/labels";
import { useKyuConfig, useKyuDossier, useRefreshKyu } from "@/lib/kyu/queries";
import type { KyuApplicantDossier, KyuConfiguration, KyuStep, PieceKind } from "@/lib/kyu/types";
import { useInvalidateSession } from "@/hooks/use-session";
import { StepAccount } from "@/components/kyu/journey/step-account";
import { StepIdentity } from "@/components/kyu/journey/step-identity";
import { StepIdDocument, StepLegitimacy, StepPresence, findPiece, VideoSlot, TranscriptSlots, AttestationSlots } from "@/components/kyu/journey/step-pieces";
import { StepUniversity } from "@/components/kyu/journey/step-university";
import { StepRecap, SubmitPanel } from "@/components/kyu/journey/step-recap";
import { PieceSlot } from "@/components/kyu/piece-slot";

/**
 * Parcours KYU du demandeur (spec §4) : six etapes de saisie puis la soumission,
 * dans n'importe quel ordre une fois l'etape 1 terminee, avec reprise a tout
 * moment (chaque etape est enregistree au serveur ; l'etape courante est dans l'URL).
 */

function Stepper({ steps, current, onSelect }: { steps: KyuStep[]; current: number; onSelect: (n: number) => void }) {
  return (
    <nav aria-label="Étapes du dossier" className="min-w-0">
      <ol className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
        {steps.map((s) => {
          const active = s.step === current;
          return (
            <li key={s.step} className="shrink-0 lg:shrink">
              <button
                type="button"
                disabled={s.locked}
                onClick={() => onSelect(s.step)}
                aria-current={active ? "step" : undefined}
                data-testid={`step-${s.step}`}
                data-complete={s.complete}
                className={cn(
                  "focus-ring flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                  active ? "border-primary bg-primary-50 text-primary-700" : "border-border bg-surface hover:bg-surface-muted",
                  s.locked && "cursor-not-allowed opacity-60",
                )}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                    s.complete ? "bg-success text-white" : active ? "bg-primary text-primary-foreground" : "bg-surface-muted text-muted-foreground",
                  )}
                >
                  {s.complete ? <CheckCircle2 className="h-4 w-4" /> : s.locked ? <Lock className="h-3 w-3" /> : s.step}
                </span>
                <span className="whitespace-nowrap lg:whitespace-normal">{s.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function ComplementView({ dossier, config, onChange }: { dossier: KyuApplicantDossier; config: KyuConfiguration; onChange: () => void }) {
  const router = useRouter();
  const complement = dossier.status.complement;
  const kinds = dossier.editablePieces;
  const single = (kind: PieceKind) => (
    <PieceSlot key={kind} kind={kind} title={PIECE_LABELS[kind]} piece={findPiece(dossier, kind)} editable config={config} onUploaded={onChange} />
  );
  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-warning/10 p-4" data-testid="complement-banner">
        <p className="flex items-center gap-2 font-semibold text-foreground">
          <AlertTriangle className="h-4 w-4 text-warning" /> Complément demandé
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Renvoyez les pièces ci-dessous avant le <span className="font-medium text-foreground">{formatDateTime(complement?.deadline)}</span>.
          Passé ce délai, le dossier sera clos. Les autres éléments de votre dossier ne sont plus modifiables.
        </p>
        <ul className="mt-2 list-disc pl-5 text-sm text-foreground">
          {complement?.pieces.map((p) => (
            <li key={p.kind}>{p.label}</li>
          ))}
        </ul>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {kinds.filter((k) => !["VIDEO", "TRANSCRIPT", "ATTESTATION"].includes(k)).map(single)}
      </div>
      {kinds.includes("ATTESTATION") && <AttestationSlots dossier={dossier} config={config} onUploaded={onChange} />}
      {kinds.includes("TRANSCRIPT") && <TranscriptSlots dossier={dossier} config={config} onUploaded={onChange} />}
      {kinds.includes("VIDEO") && <VideoSlot dossier={dossier} config={config} onUploaded={onChange} />}
      <SubmitPanel
        dossier={dossier}
        label="Envoyer le complément"
        onSubmitted={() => {
          onChange();
          router.push("/kyu/statut");
        }}
      />
    </div>
  );
}

export function KyuJourney() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { push } = useToast();
  const invalidateSession = useInvalidateSession();
  const config = useKyuConfig();
  const dossierQuery = useKyuDossier();
  const refresh = useRefreshKyu();
  const [journeyModalOpen, setJourneyModalOpen] = useState(true);
  const dossier = dossierQuery.data;

  const firstOpen = useMemo(() => {
    if (!dossier) return 1;
    const s = dossier.steps.find((x) => !x.complete && !x.locked);
    return s?.step ?? 7;
  }, [dossier]);
  const requested = Number(searchParams.get("etape"));
  const current = dossier && requested >= 1 && requested <= 7 && !dossier.steps[requested - 1]?.locked ? requested : firstOpen;

  const statusCode = dossier?.status.status;
  useEffect(() => {
    if (statusCode && statusCode !== "BROUILLON" && statusCode !== "COMPLEMENT_DEMANDE") router.replace("/kyu/statut");
  }, [statusCode, router]);

  function select(step: number) {
    router.replace(`${pathname}?etape=${step}`, { scroll: false });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function later() {
    push({
      title: "Vos saisies sont enregistrées",
      description: "Reconnectez-vous quand vous voulez : le dossier reprendra à l'étape où vous l'avez laissé.",
      variant: "info",
    });
    await apiClient.post("/auth/logout").catch(() => undefined);
    invalidateSession();
    window.location.href = "/";
  }

  if (dossierQuery.isLoading || config.isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (dossierQuery.error || !dossier || !config.data) {
    const notFound = dossierQuery.error instanceof ApiClientError && (dossierQuery.error.status === 404 || dossierQuery.error.status === 403);
    return (
      <EmptyState
        title={notFound ? "Aucun dossier de vérification" : "Dossier indisponible"}
        description={
          notFound
            ? "Ce compte n'a pas de dossier KYU : le parcours de vérification concerne les comptes étudiants créés depuis sa mise en service."
            : "Le dossier n'a pas pu être chargé. Réessayez dans un instant."
        }
      />
    );
  }

  const cfg = config.data;
  const onChange = () => refresh();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-foreground">Mon dossier de vérification</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Référence {dossier.status.reference} · {dossier.status.label}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(statusCode === "BROUILLON" || statusCode === "COMPLEMENT_DEMANDE") && !journeyModalOpen && (
            <Button type="button" onClick={() => setJourneyModalOpen(true)}>
              Ouvrir le dossier
            </Button>
          )}
          {statusCode === "BROUILLON" && (
            <Button type="button" variant="outline" onClick={() => void later()}>
              <LogOut className="h-4 w-4" /> Reprendre plus tard
            </Button>
          )}
        </div>
      </div>

      {statusCode === "COMPLEMENT_DEMANDE" ? (
        <Modal
          open={journeyModalOpen}
          onClose={() => setJourneyModalOpen(false)}
          title="Complément de dossier KYU"
          description={`Référence ${dossier.status.reference} · ${dossier.status.label}`}
          size="lg"
        >
          <ComplementView dossier={dossier} config={cfg} onChange={onChange} />
        </Modal>
      ) : statusCode === "BROUILLON" ? (
        <Modal
          open={journeyModalOpen}
          onClose={() => setJourneyModalOpen(false)}
          title="Mon dossier de vérification"
          description={`Référence ${dossier.status.reference} · Étape ${current} sur 7`}
          size="lg"
          footer={
            <div className="flex w-full items-center justify-between gap-2">
              <Button type="button" variant="ghost" disabled={current === 1} onClick={() => select(current - 1)}>
                Précédent
              </Button>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => void later()}>
                  <LogOut className="h-4 w-4" /> Reprendre plus tard
                </Button>
                {current < 7 && (
                  <Button type="button" disabled={dossier.steps[current]?.locked} onClick={() => select(current + 1)}>
                    Suivant
                  </Button>
                )}
              </div>
            </div>
          }
        >
          <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
            <div className="min-w-0 space-y-3">
              <Stepper steps={dossier.steps} current={current} onSelect={select} />
              <Card className="hidden lg:block">
                <CardContent className="flex gap-2 pt-5 text-xs text-muted-foreground">
                  <Clock className="h-4 w-4 shrink-0" />
                  Un brouillon non soumis est supprimé 30 jours après sa création ; un rappel vous est envoyé avant.
                </CardContent>
              </Card>
            </div>
            <div className="min-w-0" data-testid={`step-panel-${current}`}>
              {current === 1 && <StepAccount dossier={dossier} onChange={onChange} />}
              {current === 2 && <StepIdentity key={dossier.status.dossierId} dossier={dossier} config={cfg} editable={dossier.editable} onSaved={onChange} />}
              {current === 3 && <StepIdDocument dossier={dossier} config={cfg} onUploaded={onChange} />}
              {current === 4 && <StepPresence dossier={dossier} config={cfg} onUploaded={onChange} />}
              {current === 5 && <StepUniversity key={dossier.status.dossierId} dossier={dossier} config={cfg} editable={dossier.editable} onSaved={onChange} />}
              {current === 6 && <StepLegitimacy dossier={dossier} config={cfg} onUploaded={onChange} />}
              {current === 7 && (
                <StepRecap
                  dossier={dossier}
                  config={cfg}
                  onSubmitted={() => {
                    onChange();
                    router.push("/kyu/statut");
                  }}
                />
              )}
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
