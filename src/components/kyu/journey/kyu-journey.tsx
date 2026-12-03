"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock, Lock, LogOut, PlayCircle, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { LAST_STEP, resolveCurrentStep, stepBlockMessage } from "@/lib/kyu/forms";
import { formatDateTime, PIECE_LABELS } from "@/lib/kyu/labels";
import { useKyuConfig, useKyuDossier, useRefreshKyu } from "@/lib/kyu/queries";
import type { KyuApplicantDossier, KyuConfiguration, KyuStep, PieceKind } from "@/lib/kyu/types";
import { useInvalidateSession } from "@/hooks/use-session";
import { KyuConfirmModal } from "@/components/kyu/confirm-modal";
import { StepAccount } from "@/components/kyu/journey/step-account";
import { StepIdentity } from "@/components/kyu/journey/step-identity";
import { StepIdDocument, StepLegitimacy, StepPresence, findPiece, VideoSlot, TranscriptSlots, AttestationSlots } from "@/components/kyu/journey/step-pieces";
import { StepUniversity } from "@/components/kyu/journey/step-university";
import { StepRecap, SubmitPanel, type SubmitControls } from "@/components/kyu/journey/step-recap";
import { PieceSlot } from "@/components/kyu/piece-slot";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

/**
 * Parcours KYU du demandeur (spec §4) : six étapes de saisie puis la soumission, dans une MODALE À ÉTAPES
 * (« Précédent » / « Suivant », le dernier « Suivant » devient « Soumettre mon dossier »).
 *
 * - L'URL `/kyu` ouvre la modale d'elle-même ; `?etape=N` choisit l'étape (reprise à tout moment).
 * - « Suivant » enregistre l'étape (identité, université : appels inchangés) puis relit le dossier : on ne
 *   passe à la suite que si le SERVEUR dit que l'étape est complète. Les saisies des étapes 1, 2 et 5 restent
 *   montées en changeant d'étape : rien n'est perdu en revenant en arrière.
 * - Cette modale n'utilise pas `MultiStepModal` : il repart toujours de la première étape et suit un ordre libre,
 *   alors qu'ici l'étape de départ vient de l'URL et que chaque étape se valide auprès du serveur.
 */

function Stepper({ steps, current, onSelect }: { steps: KyuStep[]; current: number; onSelect: (n: number) => void }) {
  return (
    <nav aria-label="Étapes du dossier" className="min-w-0">
      <ol className="flex gap-2 overflow-x-auto pb-2">
        {steps.map((s) => {
          const active = s.step === current;
          return (
            <li key={s.step} className="shrink-0">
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
                <span className="whitespace-nowrap">
                  {s.label}
                  <span className="sr-only">{s.complete ? " (terminée)" : s.locked ? " (verrouillée)" : ""}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Résumé de l'avancement sur la page (la saisie se fait dans la modale). */
function ProgressSummary({ steps }: { steps: KyuStep[] }) {
  return (
    <ol className="grid gap-2 sm:grid-cols-2" aria-label="Avancement du dossier">
      {steps.map((s) => (
        <li key={s.step} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
          <span className="min-w-0">
            <span className="text-muted-foreground">{s.step}. </span>
            {s.label}
          </span>
          {s.complete ? (
            <Badge tone="success">Terminée</Badge>
          ) : s.locked ? (
            <Badge tone="muted">
              <Lock className="h-3 w-3" /> Verrouillée
            </Badge>
          ) : (
            <Badge tone="warning">À faire</Badge>
          )}
        </li>
      ))}
    </ol>
  );
}

function ComplementBody({
  dossier,
  config,
  onChange,
  registerControls,
  onSubmitted,
}: {
  dossier: KyuApplicantDossier;
  config: KyuConfiguration;
  onChange: () => void;
  registerControls: (controls: SubmitControls | null) => void;
  onSubmitted: () => void;
}) {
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
      <div className="grid gap-4 lg:grid-cols-2">{kinds.filter((k) => !["VIDEO", "TRANSCRIPT", "ATTESTATION"].includes(k)).map(single)}</div>
      {kinds.includes("ATTESTATION") && <AttestationSlots dossier={dossier} config={config} onUploaded={onChange} />}
      {kinds.includes("TRANSCRIPT") && <TranscriptSlots dossier={dossier} config={config} onUploaded={onChange} />}
      {kinds.includes("VIDEO") && <VideoSlot dossier={dossier} config={config} onUploaded={onChange} />}
      <SubmitPanel dossier={dossier} label="Envoyer le complément" onSubmitted={onSubmitted} registerControls={registerControls} />
    </div>
  );
}

export function KyuJourney() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const invalidateSession = useInvalidateSession();
  const config = useKyuConfig();
  const dossierQuery = useKyuDossier();
  const refresh = useRefreshKyu();
  const dossier = dossierQuery.data;

  // La modale s'ouvre d'elle-même sur /kyu ; « Fermer » la range et la page propose de la rouvrir.
  const [open, setOpen] = useState(true);
  const [confirmSend, setConfirmSend] = useState(false);
  const [moving, setMoving] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(null);
  const saves = useRef<Record<number, (() => Promise<boolean>) | null>>({});
  const submitControls = useRef<SubmitControls | null>(null);
  const [canSend, setCanSend] = useState(false);

  const statusCode = dossier?.status.status;
  const current = dossier ? resolveCurrentStep(Number(searchParams.get("etape")), dossier.steps) : 1;

  // Redirection hors parcours quand le dossier n'est plus modifiable (soumis, validé, rejeté…).
  useEffect(() => {
    if (statusCode && statusCode !== "BROUILLON" && statusCode !== "COMPLEMENT_DEMANDE") router.replace("/kyu/statut");
  }, [statusCode, router]);

  function select(step: number) {
    setBlocked(null);
    router.replace(`${pathname}?etape=${step}`, { scroll: false });
    window.setTimeout(() => document.getElementById("kyu-step-top")?.scrollIntoView({ block: "start" }), 0);
  }

  function registerSave(step: number) {
    return (fn: (() => Promise<boolean>) | null) => {
      saves.current[step] = fn;
    };
  }

  function registerControls(controls: SubmitControls | null) {
    submitControls.current = controls;
    setCanSend((prev) => (prev === !!controls ? prev : !!controls));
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

  /** « Suivant » : enregistre l'étape quand elle a un formulaire, relit le dossier, n'avance que si le serveur la dit complète. */
  async function next() {
    setBlocked(null);
    setMoving(true);
    try {
      const save = saves.current[current];
      const savedOk = (current === 2 || current === 5) && save ? await save() : true;
      await queryClient.refetchQueries({ queryKey: ["kyu", "dossier"] });
      const fresh = queryClient.getQueryData<KyuApplicantDossier>(["kyu", "dossier"]);
      const message = fresh ? stepBlockMessage(current, fresh.steps) : null;
      if (!savedOk && (current === 2 || current === 5)) {
        // Les champs en erreur sont signalés dans l'étape ; on ajoute l'aide seulement si le serveur n'a rien à redire.
        if (message) setBlocked(message);
        return;
      }
      if (message) {
        setBlocked(message);
        return;
      }
      select(Math.min(current + 1, LAST_STEP));
    } finally {
      setMoving(false);
    }
  }

  function requestSend() {
    if (submitControls.current?.check()) setConfirmSend(true);
  }

  async function confirmedSend(): Promise<boolean> {
    const sent = (await submitControls.current?.submit()) ?? false;
    setConfirmSend(false);
    return sent;
  }

  if (dossierQuery.isLoading || config.isLoading) {
    return (
      <div className="space-y-3" role="status" aria-label="Chargement du dossier">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (dossierQuery.error || !dossier || !config.data) {
    const missing = dossierQuery.error instanceof ApiClientError && (dossierQuery.error.status === 404 || dossierQuery.error.status === 403);
    if (missing) {
      return (
        <EmptyState
          title="Aucun dossier de vérification"
          description="Ce compte n'a pas de dossier KYU : le parcours de vérification concerne les comptes étudiants créés depuis sa mise en service."
        />
      );
    }
    return (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-danger/30 bg-danger/5 p-4 text-sm">
        <p className="flex items-center gap-2 font-medium text-danger">
          <AlertTriangle className="h-4 w-4" aria-hidden /> Dossier indisponible
        </p>
        <p className="text-muted-foreground">Le dossier n&apos;a pas pu être chargé. Vos saisies déjà enregistrées ne sont pas perdues.</p>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            void dossierQuery.refetch();
            void config.refetch();
          }}
        >
          Réessayer
        </Button>
      </div>
    );
  }

  const cfg = config.data;
  const onChange = () => refresh();
  const isComplement = statusCode === "COMPLEMENT_DEMANDE";
  const editing = statusCode === "BROUILLON" || isComplement;
  const done = dossier.steps.filter((s) => s.complete).length;

  const submittedAndGo = () => {
    onChange();
    router.push("/kyu/statut");
  };

  const footer = isComplement ? (
    <>
      <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
        Fermer
      </Button>
      <Button type="button" disabled={!canSend} onClick={requestSend}>
        Envoyer le complément
      </Button>
    </>
  ) : (
    <>
      {current > 1 && (
        <Button type="button" variant="outline" onClick={() => select(current - 1)} disabled={moving}>
          Précédent
        </Button>
      )}
      <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={moving} className="text-muted-foreground">
        Fermer
      </Button>
      {current < LAST_STEP ? (
        <Button type="button" onClick={() => void next()} loading={moving} className="sm:min-w-32">
          Suivant
        </Button>
      ) : (
        <Button type="button" disabled={!canSend} onClick={requestSend} className="sm:min-w-32">
          Soumettre mon dossier
        </Button>
      )}
    </>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-foreground">Mon dossier de vérification</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Référence {dossier.status.reference} · {dossier.status.label}
          </p>
        </div>
        {statusCode === "BROUILLON" && (
          <Button type="button" variant="outline" onClick={() => void later()}>
            <LogOut className="h-4 w-4" /> Reprendre plus tard
          </Button>
        )}
      </div>

      {editing && (
        <Card>
          <CardContent className="space-y-4 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {isComplement
                  ? "Un agent vous demande de renvoyer certaines pièces."
                  : `${done} étape${done > 1 ? "s" : ""} terminée${done > 1 ? "s" : ""} sur ${dossier.steps.length - 1}. Chaque étape est enregistrée sur le serveur quand vous passez à la suivante.`}
              </p>
              <Button type="button" onClick={() => setOpen(true)}>
                <PlayCircle className="h-4 w-4" /> {isComplement ? "Répondre à la demande" : "Continuer mon dossier"}
              </Button>
            </div>
            {!isComplement && <ProgressSummary steps={dossier.steps} />}
            {!isComplement && (
              <p className="flex gap-2 text-xs text-muted-foreground">
                <Clock className="h-4 w-4 shrink-0" />
                {COURRIEL_BRANCHE
                  ? "Un brouillon non soumis est supprimé 30 jours après sa création ; un rappel vous est envoyé avant."
                  : "Un brouillon non soumis est supprimé 30 jours après sa création. L'envoi de courriels n'est pas encore actif : aucun rappel par courriel ne vous parviendra."}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {editing && (
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          size="lg"
          title={isComplement ? "Compléter mon dossier" : "Vérification de mon identité"}
          description={`Référence ${dossier.status.reference}`}
          icon={<ShieldCheck />}
          locked={moving}
          footer={footer}
        >
          <div id="kyu-step-top" />
          {isComplement ? (
            <ComplementBody dossier={dossier} config={cfg} onChange={onChange} registerControls={registerControls} onSubmitted={submittedAndGo} />
          ) : (
            <div className="space-y-5">
              <Stepper steps={dossier.steps} current={current} onSelect={select} />
              <p className="text-xs text-muted-foreground" aria-live="polite">
                Étape {current} sur {LAST_STEP}. Vos saisies sont conservées quand vous revenez en arrière ; fermer la fenêtre sans cliquer sur « Suivant » ou
                « Enregistrer » ne les enregistre pas.
              </p>
              {/* Étapes à saisie (1, 2, 5) : toujours montées, seulement masquées, pour garder le brouillon. */}
              <div data-testid="step-panel-1" hidden={current !== 1} className="min-w-0">
                <StepAccount dossier={dossier} onChange={onChange} />
              </div>
              <div data-testid="step-panel-2" hidden={current !== 2} className="min-w-0">
                <StepIdentity
                  key={dossier.status.dossierId}
                  dossier={dossier}
                  config={cfg}
                  editable={dossier.editable}
                  onSaved={onChange}
                  registerSave={registerSave(2)}
                />
              </div>
              <div data-testid="step-panel-5" hidden={current !== 5} className="min-w-0">
                <StepUniversity
                  key={dossier.status.dossierId}
                  dossier={dossier}
                  config={cfg}
                  editable={dossier.editable}
                  onSaved={onChange}
                  registerSave={registerSave(5)}
                />
              </div>
              {/* Étapes de pièces (caméra, fichiers) : montées seulement quand elles sont affichées. */}
              {current === 3 && (
                <div data-testid="step-panel-3" className="min-w-0">
                  <StepIdDocument dossier={dossier} config={cfg} onUploaded={onChange} />
                </div>
              )}
              {current === 4 && (
                <div data-testid="step-panel-4" className="min-w-0">
                  <StepPresence dossier={dossier} config={cfg} onUploaded={onChange} />
                </div>
              )}
              {current === 6 && (
                <div data-testid="step-panel-6" className="min-w-0">
                  <StepLegitimacy dossier={dossier} config={cfg} onUploaded={onChange} />
                </div>
              )}
              {current === 7 && (
                <div data-testid="step-panel-7" className="min-w-0">
                  <StepRecap dossier={dossier} config={cfg} onSubmitted={submittedAndGo} registerControls={registerControls} />
                </div>
              )}
              {blocked && (
                <p role="alert" data-testid="step-blocked" className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-foreground">
                  {blocked}
                </p>
              )}
            </div>
          )}
        </Modal>
      )}

      <KyuConfirmModal
        open={confirmSend}
        onClose={() => setConfirmSend(false)}
        onConfirm={confirmedSend}
        title={isComplement ? "Envoyer le complément ?" : "Soumettre votre dossier ?"}
        description={
          isComplement
            ? "Les pièces redemandées seront transmises à l'agent."
            : "Après la soumission, votre dossier ne pourra plus être modifié, sauf si un agent vous demande un complément."
        }
        confirmLabel="Confirmer la soumission"
      >
        <p className="text-sm text-muted-foreground">
          Vous certifiez sur l&apos;honneur l&apos;exactitude des informations et des pièces. Une fausse déclaration entraîne l&apos;exclusion définitive du
          programme. Le code d&apos;authentification saisi sera utilisé une seule fois.
        </p>
      </KyuConfirmModal>
    </div>
  );
}
