"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

/**
 * Confirmation d'une action définitive du KYU (soumission du dossier, rejet, révocation, retrait d'une
 * exclusion…). Le texte dit ce qui va se passer et ce qui ne pourra plus être défait ; le bouton de
 * confirmation porte un libellé distinct du bouton qui ouvre la modale.
 */
export function KyuConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  danger = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** Peut renvoyer `false` pour garder la modale ouverte (échec de l'envoi). */
  onConfirm: () => void | boolean | Promise<void | boolean>;
  title: string;
  description?: string;
  confirmLabel: string;
  danger?: boolean;
  children?: ReactNode;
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
          <Button type="button" variant={danger ? "danger" : "primary"} loading={busy} onClick={() => void confirm()}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children ?? <p className="text-sm text-muted-foreground">Vérifiez avant de confirmer : cette action ne peut pas être annulée.</p>}
    </Modal>
  );
}
