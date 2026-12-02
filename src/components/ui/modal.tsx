"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Boîte modale accessible (règle du projet : tout formulaire s'ouvre en modale).
 *
 * - `role="dialog"` + `aria-modal`, titre et description reliés par `aria-labelledby/-describedby`.
 * - Focus placé dans la modale à l'ouverture, piégé au clavier (Tab / Maj+Tab), rendu au
 *   déclencheur à la fermeture. Échap ferme.
 * - Défilement de la page bloqué tant que la modale est ouverte.
 * - Plein écran sur téléphone, boîte centrée à partir de `sm`. Le pied de page reste visible.
 */
const SIZE_CLASSES = {
  sm: "sm:max-w-md",
  md: "sm:max-w-xl",
  lg: "sm:max-w-3xl",
} as const;

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** Zone d'actions collée en bas (boutons Annuler / Envoyer, Précédent / Suivant…). */
  footer?: ReactNode;
  size?: keyof typeof SIZE_CLASSES;
  /** Empêche la fermeture (Échap, fond, croix) pendant un envoi. */
  locked?: boolean;
  /** Fermer en cliquant sur le fond. Désactivé par défaut : on évite de perdre une saisie. */
  closeOnBackdrop?: boolean;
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
  icon,
  className,
}: ModalProps) {
  const reduceMotion = useReducedMotion();
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const lockedRef = useRef(locked);
  onCloseRef.current = onClose;
  lockedRef.current = locked;

  // Le portail n existe que cote client : on ne le monte qu apres l hydratation, sinon une modale ouverte des le
  // chargement (defaultOpen) cree une difference entre le HTML du serveur et celui du client.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open || !mounted) return;
    const trigger = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const panel = panelRef.current;
    // Premier champ de saisie s'il y en a un, sinon la boîte elle-même.
    const first = panel?.querySelector<HTMLElement>(
      'input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled])',
    );
    (first ?? panel)?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (!lockedRef.current) {
          event.stopPropagation();
          onCloseRef.current();
        }
        return;
      }
      if (event.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => !el.hasAttribute("hidden") && el.offsetParent !== null,
      );
      if (items.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const firstItem = items[0]!;
      const lastItem = items[items.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey && (active === firstItem || active === panel)) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && active === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      trigger?.focus?.();
    };
  }, [open, mounted]);

  if (!mounted) return null;

  // Transitions courtes ; sans mouvement (opacité seule, quasi instantanée) si l'utilisateur le demande.
  const fade = { duration: reduceMotion ? 0 : 0.18, ease: "easeOut" } as const;
  const panelInitial = reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 };
  const panelShown = reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={fade}
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (closeOnBackdrop && !locked && event.target === event.currentTarget) onClose();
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
              "flex h-full w-full flex-col overflow-hidden border-t-4 border-accent bg-surface text-foreground shadow-xl outline-none sm:h-auto sm:max-h-[90vh] sm:rounded-2xl",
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
                onClick={onClose}
                disabled={locked}
                aria-label="Fermer"
                className="focus-ring -mr-2 rounded-lg p-2 text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground disabled:opacity-50 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
            {footer && (
              <footer className="flex flex-col-reverse gap-2 border-t border-border bg-surface px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_-8px_rgba(0,0,0,0.25)] sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-6 sm:shadow-none">
                {footer}
              </footer>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
