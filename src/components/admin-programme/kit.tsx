"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError, HelpText, Label, Textarea } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { ApiClientError, errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { validateReason } from "@/lib/admin-programme";

/** Briques communes des pages d'administration « gestion du programme » (états de liste, champs, décisions). */

/** Échec de lecture : on le dit, avec « Réessayer » ; jamais une liste vide ni des zéros à la place. */
export function LoadError({ error, onRetry }: { error?: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-danger/30 bg-danger/5 p-4 text-sm" data-testid="chargement-impossible">
      <p className="flex items-center gap-2 font-medium text-danger">
        <AlertTriangle className="h-4 w-4" aria-hidden /> Impossible de charger les données.
      </p>
      <p className="text-muted-foreground">{errorMessage(error)}</p>
      {onRetry && (
        <Button type="button" size="sm" variant="outline" onClick={onRetry}>
          Réessayer
        </Button>
      )}
    </div>
  );
}

/**
 * Refus de l'API (4xx : module fermé, profil sans accès) : un encart facultatif reste alors masqué.
 * Une panne (réseau, 5xx), elle, doit être signalée avec `LoadError`.
 */
export function isRefusal(error: unknown): boolean {
  return error instanceof ApiClientError && error.status >= 400 && error.status < 500;
}

type AnnexQuery = { isError: boolean; error: unknown; data: unknown; refetch: () => unknown };

/**
 * Échec de lecture d'une donnée annexe (liste déroulante, filtres, libellés) : message discret avec « Réessayer »,
 * sans bloquer le formulaire autour. Rien ne s'affiche tant que les données sont là. `hideRefusal` : encart facultatif,
 * laissé masqué sur un refus de l'API.
 */
export function AnnexError({
  query,
  message,
  hideRefusal = false,
  className,
}: {
  query: AnnexQuery | AnnexQuery[];
  message: string;
  hideRefusal?: boolean;
  className?: string;
}) {
  const failed = (Array.isArray(query) ? query : [query]).filter(
    (q) => q.isError && q.data === undefined && !(hideRefusal && isRefusal(q.error)),
  );
  if (failed.length === 0) return null;
  return (
    <div role="alert" data-testid="donnee-annexe-impossible" className={cn("mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-danger", className)}>
      <span className="min-w-0 break-words">
        {message} {errorMessage(failed[0]!.error, "")}
      </span>
      <button type="button" className="focus-ring min-h-6 rounded font-medium underline underline-offset-2" onClick={() => failed.forEach((q) => void q.refetch())}>
        Réessayer
      </button>
    </div>
  );
}

/** Chargement, erreur (avec « Réessayer ») et état vide d'une liste. */
export function QueryState({
  isLoading,
  error,
  onRetry,
  isEmpty,
  emptyTitle,
  emptyDescription,
  emptyAction,
  skeletonCount = 3,
  children,
}: {
  isLoading: boolean;
  error?: unknown;
  onRetry?: () => void;
  isEmpty: boolean;
  emptyTitle: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  skeletonCount?: number;
  children: ReactNode;
}) {
  if (isLoading) {
    return (
      <div className="space-y-3" role="status" aria-label="Chargement en cours">
        {Array.from({ length: skeletonCount }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    );
  }
  if (error) return <LoadError error={error} onRetry={onRetry} />;
  if (isEmpty) return <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  return <>{children}</>;
}

/** Libellé + champ + erreur ; `id` doit être celui du champ passé en enfant. */
export function Field({
  id,
  label,
  error,
  help,
  className,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  help?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className ?? "min-w-0"}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      <FieldError id={`${id}-error`} message={error} />
      {help && <HelpText>{help}</HelpText>}
    </div>
  );
}

/** Message d'échec d'envoi, affiché dans la modale (en plus de la notification). */
export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-4 rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
      {message}
    </p>
  );
}

/** Confirmation d'une action sans motif exigé par l'API (remplace `window.confirm`). */
export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  danger = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  async function confirm() {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      locked={busy}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="button" variant={danger ? "danger" : "primary"} onClick={() => void confirm()} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">Cette action est enregistrée dans le journal d&apos;audit.</p>
    </Modal>
  );
}

/** Décision de revue : le motif est obligatoire (10 caractères au moins) avant de pouvoir confirmer. */
export function ReasonModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  reasonLabel = "Motif de la décision",
  danger = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void | Promise<void>;
  title: string;
  description?: string;
  confirmLabel: string;
  reasonLabel?: string;
  danger?: boolean;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setReason("");
      setError(undefined);
    }
  }, [open]);

  async function confirm() {
    const problem = validateReason(reason);
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      await onConfirm(reason.trim());
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      locked={busy}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="button" variant={danger ? "danger" : "primary"} onClick={() => void confirm()} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <Field id="decision-reason" label={reasonLabel} error={error} help="Obligatoire : 10 caractères au moins.">
        <Textarea
          id="decision-reason"
          rows={4}
          maxLength={2000}
          value={reason}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "decision-reason-error" : undefined}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
    </Modal>
  );
}
