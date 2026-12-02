"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, HelpText, Label, Textarea } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { MIN_DECISION_REASON, validateDecisionReason } from "@/lib/kyu/forms";

/**
 * Décision de revue en modale : motif obligatoire (10 caractères au moins côté interface, le serveur reste juge),
 * champs supplémentaires facultatifs au-dessus du motif (`children`) et contrôle propre à la décision (`beforeConfirm`).
 * L'envoi est fait par `onConfirm(motif)` ; la modale se ferme si elle ne renvoie pas `false`.
 */
export function KyuReasonModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  reasonLabel = "Motif de la décision",
  placeholder,
  help,
  minLength = MIN_DECISION_REASON,
  danger = false,
  size = "md",
  beforeConfirm,
  validate,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void | boolean | Promise<void | boolean>;
  title: string;
  description?: string;
  confirmLabel: string;
  reasonLabel?: string;
  placeholder?: string;
  help?: ReactNode;
  minLength?: number;
  danger?: boolean;
  size?: "sm" | "md" | "lg";
  /** Contrôle des champs supplémentaires ; renvoie `false` pour empêcher l'envoi (l'erreur est montrée par l'appelant). */
  beforeConfirm?: () => boolean;
  /** Contrôle du texte (par défaut : motif de `minLength` caractères). */
  validate?: (text: string) => string | undefined;
  children?: ReactNode;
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
    const problem = validate ? validate(reason) : validateDecisionReason(reason, minLength);
    setError(problem);
    const extraOk = beforeConfirm ? beforeConfirm() : true;
    if (problem || !extraOk) return;
    setBusy(true);
    try {
      const result = await onConfirm(reason.trim());
      if (result !== false) onClose();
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
      size={size}
      locked={busy}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="button" variant={danger ? "danger" : "primary"} loading={busy} onClick={() => void confirm()}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {children}
        <div>
          <Label htmlFor="kyu-decision-reason">{reasonLabel}</Label>
          <Textarea
            id="kyu-decision-reason"
            rows={4}
            maxLength={2000}
            value={reason}
            placeholder={placeholder}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "kyu-decision-reason-error" : undefined}
            onChange={(e) => setReason(e.target.value)}
          />
          <FieldError id="kyu-decision-reason-error" message={error} />
          <HelpText>{help ?? `Obligatoire : ${minLength} caractères au moins.`}</HelpText>
        </div>
      </div>
    </Modal>
  );
}
