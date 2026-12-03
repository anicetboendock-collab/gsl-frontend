"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FIELDS, pushModal, shouldConfirmClose } from "@/components/ui/modal-stack";
import { cn } from "@/lib/cn";

/**
 * Boîte modale accessible (règle du projet : tout formulaire s'ouvre en modale).
 *
 * - `role="dialog"` + `aria-modal`, titre et description reliés par `aria-labelledby/-describedby`.
 * - Focus placé dans la modale à l'ouverture, piégé au clavier (Tab / Maj+Tab), rendu au
 *   déclencheur à la fermeture. Échap ferme la seule modale du dessus quand elles sont empilées.
 * - Option « modifications non enregistrées » : confirmation avant de fermer une modale remplie.
 * - Au-dessus de la page ; tant que le bandeau des cookies est affiché, la modale s'arrête au-dessus de lui
 *   pour qu'il reste utilisable (souris et clavier).
 * - Défilement de la page bloqué tant que la modale est ouverte.
 * - Plein écran sur téléphone, boîte centrée à partir de `sm`. Le pied de page reste visible.
 */
const SIZE_CLASSES = {
  sm: "sm:max-w-md",
  md: "sm:max-w-xl",
  lg: "sm:max-w-3xl",
} as const;

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  /**
   * Zone d'actions collée en bas (boutons Annuler / Envoyer, Précédent / Suivant…). En fonction, elle reçoit
   * `requestClose`, qui ferme en passant par la confirmation des modifications non enregistrées.
   */
  footer?: ReactNode | ((requestClose: () => void) => ReactNode);
  size?: keyof typeof SIZE_CLASSES;
  /** Empêche la fermeture (Échap, fond, croix) pendant un envoi. */
  locked?: boolean;
  /** Fermer en cliquant sur le fond. Désactivé par défaut : on évite de perdre une saisie. */
  closeOnBackdrop?: boolean;
  /**
   * Confirmer avant de fermer (Échap, croix, fond, `requestClose`) dès qu'un champ de la modale a été modifié.
   * La fermeture décidée par l'appelant (`open={false}`, après un envoi) ne demande rien.
   */
  guardUnsaved?: boolean;
  /** Dit explicitement s'il y a des modifications non enregistrées ; l'emporte sur la détection de `guardUnsaved`. */
  unsavedChanges?: boolean;
  /** Icône décorative (lucide) affichée à gauche du titre, dans une pastille aux couleurs de la charte. */
  icon?: ReactNode;
  className?: string;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  locked = false,
  closeOnBackdrop = false,
  guardUnsaved = false,
  unsavedChanges,
  icon,
  className,
}: ModalProps) {
  const reduceMotion = useReducedMotion();
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const typedRef = useRef(false);
  const [confirming, setConfirming] = useState(false);
  const guarded = guardUnsaved || unsavedChanges !== undefined;

  function requestClose() {
    if (locked) return;
    if (shouldConfirmClose({ unsavedChanges, guardUnsaved, typed: typedRef.current })) setConfirming(true);
    else onClose();
  }
  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  // Le portail n existe que cote client : on ne le monte qu apres l hydratation, sinon une modale ouverte des le
  // chargement (defaultOpen) cree une difference entre le HTML du serveur et celui du client.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !mounted || !panel) return;
    typedRef.current = false;
    setConfirming(false);
    const release = pushModal({
      panel,
      trigger: document.activeElement as HTMLElement | null,
      onEscape: () => requestCloseRef.current(),
    });
    // Premier champ de saisie s'il y en a un, sinon la boîte elle-même.
    (panel.querySelector<HTMLElement>(FIELDS) ?? panel).focus();
    return release;
  }, [open, mounted]);

  /** Saisie de l'utilisateur dans cette modale (les événements d'une modale empilée remontent aussi : ignorés). */
  function markTyped(event: FormEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.target as Node)) typedRef.current = true;
  }

  if (!mounted) return null;

  // Transitions courtes ; sans mouvement (opacité seule, quasi instantanée) si l'utilisateur le demande.
  const fade = { duration: reduceMotion ? 0 : 0.18, ease: "easeOut" } as const;
  const panelInitial = reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 };
  const panelShown = reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 };

  const footerContent = typeof footer === "function" ? footer(requestClose) : footer;

  const portal = createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={fade}
          className="fixed inset-x-0 bottom-[var(--cookie-banner-height,0px)] top-0 z-[70] flex items-end justify-center bg-overlay/50 sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (closeOnBackdrop && event.target === event.currentTarget) requestClose();
          }}
        >
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descId : undefined}
            tabIndex={-1}
            initial={panelInitial}
            animate={panelShown}
            exit={panelInitial}
            transition={fade}
            className={cn(
              "flex h-full w-full flex-col overflow-hidden border-t-4 border-accent bg-surface text-foreground shadow-xl outline-none sm:h-auto sm:max-h-[min(90vh,100%)] sm:rounded-2xl",
              SIZE_CLASSES[size],
              className,
            )}
          >
            <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
              <div className="flex min-w-0 items-start gap-3">
                {icon && (
                  <span
                    aria-hidden
                    className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary [&_svg]:h-5 [&_svg]:w-5"
                  >
                    {icon}
                  </span>
                )}
                <div className="min-w-0">
                  <h2 id={titleId} className="font-display text-xl font-semibold leading-snug text-heading">
                    {title}
                  </h2>
                  {description && (
                    <p id={descId} className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      {description}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={requestClose}
                disabled={locked}
                aria-label="Fermer"
                className="focus-ring -mr-2 rounded-lg p-2 text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground disabled:opacity-50 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6" onInput={markTyped} onChange={markTyped}>
              {children}
            </div>
            {footerContent && (
              <footer className="flex flex-col-reverse gap-2 border-t border-border bg-surface px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-footer sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-6 sm:shadow-none">
                {footerContent}
              </footer>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );

  return (
    <>
      {portal}
      {guarded && (
        <Modal
          open={open && confirming}
          onClose={() => setConfirming(false)}
          title="Fermer sans enregistrer ?"
          description="Vos modifications ne sont pas enregistrées et risquent d'être perdues."
          size="sm"
          footer={
            <>
              <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
                Continuer la saisie
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  setConfirming(false);
                  onClose();
                }}
              >
                Fermer sans enregistrer
              </Button>
            </>
          }
        >
          <p className="text-sm text-muted-foreground">Voulez-vous vraiment quitter ce formulaire ?</p>
        </Modal>
      )}
    </>
  );
}
