"use client";

import { useState, type ReactNode } from "react";
import { MotifModal } from "@/components/admin/motif-modal";
import { KyuConfirmModal } from "@/components/kyu/confirm-modal";
import { Button, type ButtonProps } from "@/components/ui/button";

/** Envoie une mutation et indique si elle a réussi (l'échec est déjà signalé par `useDclAction`). */
export async function run<TBody>(mutation: { mutateAsync: (body: TBody) => Promise<unknown> }, body: TBody): Promise<boolean> {
  try {
    await mutation.mutateAsync(body);
    return true;
  } catch {
    return false;
  }
}

interface TriggerProps {
  label: ReactNode;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  disabled?: boolean;
  className?: string;
}

/** Bouton qui demande confirmation avant une action ; la modale reste ouverte si l'envoi échoue. */
export function ConfirmButton({
  label,
  variant = "outline",
  size = "sm",
  disabled,
  className,
  title,
  description,
  confirmLabel,
  danger,
  onConfirm,
}: TriggerProps & { title: string; description: string; confirmLabel: string; danger?: boolean; onConfirm: () => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant={variant} size={size} disabled={disabled} className={className} onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open && (
        <KyuConfirmModal
          open
          onClose={() => setOpen(false)}
          title={title}
          description={description}
          confirmLabel={confirmLabel}
          danger={danger}
          onConfirm={async () => {
            if (await onConfirm()) setOpen(false);
          }}
        >
          <p className="text-sm text-muted-foreground">Vérifiez avant de confirmer.</p>
        </KyuConfirmModal>
      )}
    </>
  );
}

/** Bouton d'une décision motivée : motif obligatoire (10 caractères au moins), envoyé tel que l'API l'attend. */
export function MotifButton({
  label,
  variant = "outline",
  size = "sm",
  disabled,
  className,
  title,
  description,
  confirmLabel,
  danger,
  motifLabel,
  help = "Au moins 10 caractères. Le motif est enregistré avec la décision.",
  onConfirm,
}: TriggerProps & {
  title: string;
  description?: string;
  confirmLabel: string;
  danger?: boolean;
  motifLabel?: string;
  help?: string;
  onConfirm: (motif: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant={variant} size={size} disabled={disabled} className={className} onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open && (
        <MotifModal
          open
          onClose={() => setOpen(false)}
          title={title}
          description={description}
          confirmLabel={confirmLabel}
          danger={danger}
          motifLabel={motifLabel}
          help={help}
          onConfirm={async (motif) => {
            if (await onConfirm(motif)) setOpen(false);
          }}
        />
      )}
    </>
  );
}

/** Bouton qui ouvre une modale de saisie : le formulaire n'est monté que modale ouverte (état neuf à chaque fois). */
export function ModalTrigger({
  label,
  variant = "outline",
  size = "sm",
  disabled,
  className,
  children,
}: TriggerProps & { children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant={variant} size={size} disabled={disabled} className={className} onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open && children(() => setOpen(false))}
    </>
  );
}
