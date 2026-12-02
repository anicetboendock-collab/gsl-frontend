"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, HelpText, Label, Textarea } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { MOTIF_MAX_LENGTH, MOTIF_MIN_LENGTH, motifError } from "@/lib/admin-motif";

/**
 * Modale de confirmation avec motif obligatoire, pour une décision refusante ou irréversible
 * (clôture, refus, rejet). `onConfirm` reçoit le motif nettoyé ; une exception laisse la modale ouverte.
 */
export function MotifModal({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  danger = false,
  motifLabel = "Motif",
  help,
  minLength = MOTIF_MIN_LENGTH,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  confirmLabel: string;
  danger?: boolean;
  motifLabel?: string;
  help?: ReactNode;
  minLength?: number;
  onConfirm: (motif: string) => Promise<void> | void;
}) {
  const [motif, setMotif] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setMotif("");
      setTouched(false);
    }
  }, [open]);

  const error = touched ? motifError(motif, minLength) : null;

  async function submit() {
    setTouched(true);
    if (motifError(motif, minLength)) return;
    setBusy(true);
    try {
      await onConfirm(motif.trim());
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
          <Button type="button" variant={danger ? "danger" : "primary"} onClick={submit} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        noValidate
      >
        <Label htmlFor="motif-modal-text">{motifLabel} (obligatoire)</Label>
        <Textarea
          id="motif-modal-text"
          rows={4}
          maxLength={MOTIF_MAX_LENGTH}
          value={motif}
          aria-invalid={error ? true : undefined}
          aria-describedby="motif-modal-help motif-modal-error"
          onChange={(e) => setMotif(e.target.value)}
          onBlur={() => setTouched(true)}
        />
        <FieldError id="motif-modal-error" message={error ?? undefined} />
        <HelpText id="motif-modal-help">
          {help ?? `Au moins ${minLength} caractères. Le motif est conservé dans les notes internes.`}
        </HelpText>
      </form>
    </Modal>
  );
}

/** Modale simple pour un formulaire court : annuler / enregistrer, verrouillée pendant l'envoi. */
export function FormModal({
  open,
  onClose,
  title,
  description,
  submitLabel,
  onSubmit,
  canSubmit = true,
  size = "md",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  submitLabel: string;
  onSubmit: () => Promise<void> | void;
  canSubmit?: boolean;
  size?: "sm" | "md" | "lg";
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    try {
      await onSubmit();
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
          <Button type="button" onClick={submit} loading={busy} disabled={!canSubmit}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit && !busy) void submit();
        }}
      >
        {children}
      </form>
    </Modal>
  );
}
