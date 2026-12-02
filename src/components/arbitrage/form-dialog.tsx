"use client";

import { useId, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Modal, type ModalProps } from "@/components/ui/modal";

/**
 * Formulaire court du moteur d'arbitrage dans une modale : « Annuler » et un bouton d'envoi dont
 * le libellé est propre à l'action (jamais identique au bouton qui ouvre la modale). Le formulaire
 * est un vrai `<form>` : Entrée envoie, et la validation reste à la charge de `onSubmit`.
 */
export function FormDialog({
  open,
  onClose,
  title,
  description,
  size = "md",
  icon,
  submitLabel,
  submitVariant = "primary",
  submitting = false,
  submitDisabled = false,
  onSubmit,
  children,
}: Pick<ModalProps, "open" | "onClose" | "title" | "description" | "size" | "icon"> & {
  submitLabel: string;
  submitVariant?: "primary" | "danger" | "accent";
  submitting?: boolean;
  submitDisabled?: boolean;
  onSubmit: () => void | Promise<void>;
  children: ReactNode;
}) {
  const formId = useId();

  function handle(event: FormEvent) {
    event.preventDefault();
    void onSubmit();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size={size}
      icon={icon}
      locked={submitting}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={submitting} className="text-muted-foreground">
            Annuler
          </Button>
          <Button type="submit" form={formId} variant={submitVariant} loading={submitting} disabled={submitDisabled} className="sm:min-w-32">
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handle} noValidate className="space-y-4">
        {children}
      </form>
    </Modal>
  );
}
