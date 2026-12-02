"use client";

import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, HelpText, Label, Textarea } from "@/components/ui/form-fields";
import { validateReason } from "@/lib/arbitrage-forms";
import { FormDialog } from "./form-dialog";

/**
 * Formulaire de motif (révision, contestation, arbitrage d'une contestation, déblocage…) :
 * un bouton ouvre une modale avec le champ de texte ; la validation locale reprend les bornes de
 * l'API (10 à 3000 caractères par défaut). Si `onSubmit` échoue (il signale l'erreur lui-même),
 * la modale reste ouverte et la saisie est conservée.
 */
export function ReasonForm({
  trigger,
  title,
  label,
  help,
  submitLabel,
  minLength = 10,
  maxLength = 3000,
  variant = "outline",
  onSubmit,
  extra,
}: {
  trigger: ReactNode;
  /** Titre de la modale ; à défaut, le libellé du champ. */
  title?: string;
  label: string;
  help?: string;
  submitLabel: string;
  minLength?: number;
  maxLength?: number;
  variant?: "outline" | "primary" | "danger" | "secondary";
  onSubmit: (reason: string) => Promise<void>;
  extra?: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit() {
    const message = validateReason(value, minLength);
    if (message) {
      setError(message);
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      await onSubmit(value.trim());
      setValue("");
      setOpen(false);
    } catch {
      // L'appelant a déjà affiché l'erreur : on garde la modale ouverte pour permettre de corriger.
    } finally {
      setBusy(false);
    }
  }

  function close() {
    setOpen(false);
    setError(undefined);
  }

  return (
    <>
      <Button type="button" variant={variant} size="sm" onClick={() => setOpen(true)}>
        {trigger}
      </Button>
      <FormDialog
        open={open}
        onClose={close}
        title={title ?? label}
        submitLabel={submitLabel}
        submitting={busy}
        onSubmit={submit}
        submitVariant={variant === "danger" ? "danger" : "primary"}
      >
        <div>
          <Label htmlFor={id}>{label}</Label>
          <Textarea
            id={id}
            value={value}
            maxLength={maxLength}
            aria-invalid={error ? true : undefined}
            onChange={(e) => setValue(e.target.value)}
          />
          {help && <HelpText>{help}</HelpText>}
          <FieldError message={error} />
        </div>
        {extra}
      </FormDialog>
    </>
  );
}
