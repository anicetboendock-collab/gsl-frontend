"use client";

import type { ReactNode } from "react";
import { Modal as BaseModal, type ModalProps } from "@/components/ui/modal";

/**
 * Modale des calculateurs TCO (et de quelques pages d'administration) : habillage mince de
 * `ui/modal.tsx`, qui porte l'accessibilité (rôle, piège de focus, Échap, retour du focus).
 * Seule différence : la description peut être un contenu riche.
 */
export function Modal({
  description,
  children,
  ...props
}: Omit<ModalProps, "description" | "children"> & { description?: ReactNode; children: ReactNode }) {
  const plain = typeof description === "string" ? description : undefined;
  return (
    <BaseModal {...props} description={plain}>
      {description && plain === undefined && <div className="mb-4 text-sm text-muted-foreground">{description}</div>}
      {children}
    </BaseModal>
  );
}
