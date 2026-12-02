"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, Save, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/cn";

export interface ServerStep {
  n: number;
  label: string;
  /** Nombre de points à compléter signalés par le serveur pour cette étape. */
  issues?: number;
}

/**
 * Modale d'un dossier long enregistré étape par étape sur le serveur (Elle Fournit, Réserve des ingénieurs) :
 * navigation libre entre les étapes, « Précédent » / « Enregistrer » / « Suivant », puis envoi confirmé dans la même
 * modale (pas de modale empilée). La saisie vit chez l'appelant : fermer la modale ne l'efface pas.
 */
export function ServerStepsModal({
  open,
  onClose,
  title,
  description,
  steps,
  step,
  onJump,
  onPrevious,
  onNext,
  onSave,
  saveLabel,
  saving,
  submitting,
  errors = [],
  submit,
  navTestId,
  testId,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  steps: ServerStep[];
  step: number;
  onJump: (n: number) => void;
  onPrevious: () => void;
  onNext: () => void;
  onSave: () => void;
  saveLabel: string;
  saving: boolean;
  submitting: boolean;
  /** Erreurs de saisie qui bloquent le passage à l'étape suivante. */
  errors?: string[];
  /** Envoi du dossier ; absent quand le dossier est déjà soumis. */
  submit?: {
    label: string;
    confirmLabel: string;
    confirmText: string;
    disabled?: boolean;
    confirming: boolean;
    onRequest: () => void;
    onCancel: () => void;
    onConfirm: () => void;
  };
  navTestId?: string;
  testId: string;
  children: ReactNode;
}) {
  const topRef = useRef<HTMLDivElement>(null);
  const confirming = !!submit?.confirming;
  useEffect(() => {
    topRef.current?.scrollIntoView?.({ block: "start" });
  }, [step, confirming]);

  const last = step === steps.length;
  const busy = saving || submitting;

  const footer = confirming ? (
    <>
      <Button type="button" variant="outline" onClick={submit!.onCancel} disabled={busy}>
        <ArrowLeft className="h-4 w-4" aria-hidden /> Revenir au dossier
      </Button>
      <Button type="button" onClick={submit!.onConfirm} loading={submitting}>
        <Send className="h-4 w-4" aria-hidden /> {submit!.confirmLabel}
      </Button>
    </>
  ) : (
    <>
      <Button type="button" variant="ghost" onClick={onPrevious} disabled={step === 1 || busy}>
        <ArrowLeft className="h-4 w-4" aria-hidden /> Précédent
      </Button>
      <Button type="button" variant="outline" onClick={onSave} loading={saving && !submitting}>
        <Save className="h-4 w-4" aria-hidden /> {saveLabel}
      </Button>
      {!last ? (
        <Button type="button" onClick={onNext} loading={saving && !submitting}>
          Suivant <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      ) : (
        submit && (
          <Button type="button" onClick={submit.onRequest} loading={busy} disabled={submit.disabled}>
            <Send className="h-4 w-4" aria-hidden /> {submit.label}
          </Button>
        )
      )}
    </>
  );

  return (
    <Modal open={open} onClose={onClose} locked={submitting} size="lg" title={title} description={description} footer={footer}>
      <div ref={topRef} className="space-y-5" data-testid={testId}>
        {confirming ? (
          <div className="space-y-3 text-sm" role="status">
            <p className="font-display text-lg font-semibold text-foreground">Confirmer l&apos;envoi</p>
            <p>{submit!.confirmText}</p>
          </div>
        ) : (
          <>
            <nav aria-label="Étapes du formulaire">
              <ol className="grid grid-cols-4 gap-2" data-testid={navTestId}>
                {steps.map((s) => (
                  <li key={s.n} className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onJump(s.n)}
                      disabled={busy}
                      aria-current={step === s.n ? "step" : undefined}
                      className={cn(
                        "focus-ring w-full rounded-lg border px-2 py-2 text-left text-xs",
                        step === s.n ? "border-primary bg-primary-50 text-foreground" : "border-border text-muted-foreground",
                      )}
                    >
                      <span className="block font-semibold">
                        {s.n}
                        {s.issues ? <span className="ml-1 text-warning">({s.issues})</span> : null}
                      </span>
                      <span className="block truncate">{s.label}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
            {errors.length > 0 && (
              <div role="alert" className="flex gap-2 rounded-lg bg-danger/5 p-3 text-sm text-danger">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <ul className="space-y-1">
                  {errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </div>
            )}
            {children}
            <p className="text-xs text-muted-foreground">
              Fermer la fenêtre garde votre saisie tant que la page reste ouverte ; « {saveLabel} » la conserve dans votre dossier.
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}
