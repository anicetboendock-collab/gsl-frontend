"use client";

import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, HelpText, Label, Textarea } from "@/components/ui/form-fields";

/**
 * Formulaire de motif (revision, contestation, arbitrage d'une contestation) :
 * un bouton ouvre un champ de texte ; la validation locale reprend les
 * bornes de l'API (10 a 3000 caracteres par defaut).
 */
export function ReasonForm({
  trigger,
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
    const trimmed = value.trim();
    if (trimmed.length < minLength) {
      setError(`${minLength} caractères au moins.`);
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      await onSubmit(trimmed);
      setValue("");
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <Button type="button" variant={variant} size="sm" onClick={() => setOpen(true)}>
        {trigger}
      </Button>
    );
  }

  return (
    <div className="w-full rounded-xl border border-border bg-surface-muted/40 p-4">
      <Label htmlFor={id}>{label}</Label>
      <Textarea id={id} value={value} maxLength={maxLength} onChange={(e) => setValue(e.target.value)} />
      {help && <HelpText>{help}</HelpText>}
      <FieldError message={error} />
      {extra}
      <div className="mt-3 flex gap-2">
        <Button type="button" size="sm" variant={variant === "outline" ? "primary" : variant} loading={busy} onClick={submit}>
          {submitLabel}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Annuler
        </Button>
      </div>
    </div>
  );
}
