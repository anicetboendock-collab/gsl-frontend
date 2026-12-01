"use client";

import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { financeError } from "@/lib/finance";
import { Button } from "@/components/ui/button";
import { Modal, type ModalProps } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

/** Rappel affiché dans toute modale de paiement, d'encaissement ou de recette : ce sont des saisies. */
export function NoPaymentNotice({ children }: { children?: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-border bg-primary-50 px-3 py-2 text-sm text-foreground" role="note" data-testid="no-payment-notice">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" aria-hidden="true" />
      <span>
        {children ?? "Vous enregistrez ici une opération effectuée ailleurs (banque, Mobile Money, caisse)."} La plateforme ne déplace aucun argent : il n&apos;y a pas de paiement en ligne.
      </span>
    </p>
  );
}

/** Exécute une opération financière : jeton « occupé », message de réussite ou d'échec lisible, rafraîchissement des données. */
export function useFinanceSubmit(invalidateKeys: string[][] = [["finances"]]) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  async function submit<T>(call: () => Promise<T>, success: string, failureTitle = "Opération refusée"): Promise<T | null> {
    setBusy(true);
    try {
      const res = await call();
      push({ title: success, variant: "success" });
      await Promise.all(invalidateKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      return res;
    } catch (error) {
      push({ title: failureTitle, description: financeError(error), variant: "error" });
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { busy, submit };
}

type FormModalProps = Omit<ModalProps, "footer" | "locked" | "children"> & {
  formId: string;
  submitLabel: string;
  busy?: boolean;
  submitDisabled?: boolean;
  submitVariant?: "primary" | "danger";
  children: ReactNode;
};

/** Modale à une étape : `children` contient les champs ; le formulaire est soumis par le bouton du pied de page. */
export function FormModal({ formId, submitLabel, busy = false, submitDisabled = false, submitVariant = "primary", children, onClose, ...rest }: FormModalProps) {
  return (
    <Modal
      {...rest}
      onClose={onClose}
      locked={busy}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy} className="text-muted-foreground">
            Annuler
          </Button>
          <Button type="submit" form={formId} variant={submitVariant} loading={busy} disabled={submitDisabled} className="sm:min-w-32">
            {submitLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}

/** Attributs d'accessibilité d'un champ en erreur (à étaler sur Input / Select / Textarea). */
export function errProps(errors: Record<string, string>, key: string, id: string) {
  return errors[key] ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {};
}
