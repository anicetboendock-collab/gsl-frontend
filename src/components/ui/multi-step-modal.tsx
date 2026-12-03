"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal, type ModalProps } from "@/components/ui/modal";
import { FIELDS, isEnterSubmitTarget } from "@/components/ui/modal-stack";
import { cn } from "@/lib/cn";

export interface ModalStep {
  id: string;
  /** Libellé court affiché dans l'indicateur d'étapes. */
  label: string;
  content: ReactNode;
  /**
   * Validation de l'étape (schéma Zod, champs requis…). Retourner `false` bloque le passage à
   * l'étape suivante. C'est à l'étape de montrer ses erreurs.
   */
  validate?: () => boolean | Promise<boolean>;
}

export interface MultiStepModalProps extends Omit<ModalProps, "children" | "footer" | "locked"> {
  steps: ModalStep[];
  /** Appelé au clic sur « Envoyer » après validation de la dernière étape. */
  onSubmit: () => void | Promise<void>;
  submitLabel?: string;
  submitting?: boolean;
  /** Affiché dans la modale à la place des étapes après un envoi réussi. */
  success?: ReactNode;
}

/**
 * Formulaire long en modale : une étape à la fois, boutons « Précédent » / « Suivant »,
 * le dernier « Suivant » devient « Envoyer ».
 *
 * Toutes les étapes restent montées (les non actives sont seulement masquées) : la saisie est
 * conservée en naviguant, et les champs masqués ne reçoivent pas le focus.
 * Une seule étape ? Le composant se comporte comme une modale simple avec « Envoyer ».
 * Entrée dans un champ d'une ligne vaut « Suivant » / « Envoyer ».
 * À plusieurs étapes, fermer après une saisie demande confirmation (`guardUnsaved={false}` pour s'en passer).
 */
export function MultiStepModal({
  steps,
  onSubmit,
  submitLabel = "Envoyer",
  submitting = false,
  success,
  open,
  onClose,
  guardUnsaved = steps.length > 1,
  unsavedChanges,
  ...modalProps
}: MultiStepModalProps) {
  const [index, setIndex] = useState(0);
  const [checking, setChecking] = useState(false);
  const reduceMotion = useReducedMotion();
  const stepsRef = useRef<HTMLDivElement>(null);
  // Verrou immédiat (l'état React n'est pas encore à jour entre deux frappes) : jamais deux envois.
  const runningRef = useRef(false);
  const shownIndexRef = useRef(0);

  // Une modale rouverte repart de la première étape.
  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  const last = index === steps.length - 1;
  const busy = submitting || checking;

  async function runValidation(): Promise<boolean> {
    const validate = steps[index]?.validate;
    if (!validate) return true;
    setChecking(true);
    try {
      return await validate();
    } finally {
      setChecking(false);
    }
  }

  async function advance() {
    if (runningRef.current || submitting) return;
    runningRef.current = true;
    try {
      if (!(await runValidation())) return;
      if (last) await onSubmit();
      else setIndex((i) => Math.min(i + 1, steps.length - 1));
    } finally {
      runningRef.current = false;
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Enter" || event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    // Les touches d'une modale empilée remontent jusqu'ici : elles ne concernent pas ce formulaire.
    if (!event.currentTarget.contains(event.target as Node) || !isEnterSubmitTarget(event.target)) return;
    event.preventDefault();
    if (!event.repeat) void advance();
  }

  // Changement d'étape : si le champ ou le bouton actif a disparu, le focus va au premier champ de la nouvelle étape.
  useEffect(() => {
    if (shownIndexRef.current === index) return;
    shownIndexRef.current = index;
    const container = stepsRef.current;
    const active = document.activeElement;
    if (!container || (active && active !== document.body && !active.closest("section[hidden]"))) return;
    const section = container.querySelector<HTMLElement>("section:not([hidden])");
    (section?.querySelector<HTMLElement>(FIELDS) ?? container.closest<HTMLElement>('[role="dialog"]'))?.focus();
  }, [index]);

  const footer = (requestClose: () => void) =>
    success ? (
      <Button type="button" onClick={onClose}>
        Fermer
      </Button>
    ) : (
      <>
        {index > 0 && (
          <Button type="button" variant="outline" onClick={() => setIndex((i) => i - 1)} disabled={busy}>
            Précédent
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={requestClose} disabled={busy} className="text-muted-foreground">
          Annuler
        </Button>
        {last ? (
          // Clés distinctes : « Suivant » ne devient pas « Envoyer » sous le doigt (Entrée maintenue, double clic).
          <Button key="submit" type="button" onClick={() => void advance()} loading={busy} className="sm:min-w-32">
            {submitLabel}
          </Button>
        ) : (
          <Button key="next" type="button" onClick={() => void advance()} loading={busy} className="sm:min-w-32">
            Suivant
          </Button>
        )}
      </>
    );

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={submitting}
      footer={footer}
      guardUnsaved={!success && guardUnsaved}
      unsavedChanges={success ? undefined : unsavedChanges}
      {...modalProps}
    >
      {success ?? (
        <>
          {steps.length > 1 && (
            <nav aria-label="Progression du formulaire" className="mb-6">
              <p className="mb-3 text-sm font-semibold text-heading" aria-live="polite">
                Étape {index + 1} sur {steps.length} : {steps[index]?.label}
              </p>
              {/* Mobile : barre compacte (les libellés tiendraient mal sur une ligne). */}
              <div aria-hidden className="flex gap-1.5 sm:hidden">
                {steps.map((step, i) => (
                  <span
                    key={step.id}
                    className={cn(
                      "h-1.5 flex-1 rounded-full transition-colors duration-300",
                      i < index ? "bg-primary" : i === index ? "bg-accent" : "bg-muted",
                    )}
                  />
                ))}
              </div>
              {/* Écran large : pastilles numérotées, coche pour une étape terminée. */}
              <ol className="hidden items-start sm:flex">
                {steps.map((step, i) => {
                  const done = i < index;
                  const current = i === index;
                  return (
                    <li
                      key={step.id}
                      aria-current={current ? "step" : undefined}
                      className={cn("flex items-start", i < steps.length - 1 && "flex-1")}
                    >
                      <span className="flex flex-col items-center gap-1.5">
                        <span
                          aria-hidden
                          className={cn(
                            "flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-semibold transition-colors duration-300",
                            done && "border-primary bg-primary text-primary-foreground",
                            current && "border-primary bg-accent text-accent-foreground",
                            !done && !current && "border-border bg-surface text-muted-foreground",
                          )}
                        >
                          {done ? <Check className="h-4 w-4" /> : i + 1}
                        </span>
                        <span
                          className={cn(
                            "max-w-[7rem] text-center text-xs leading-tight",
                            current ? "font-semibold text-foreground" : "text-muted-foreground",
                          )}
                        >
                          {step.label}
                          <span className="sr-only">{done ? " (terminée)" : current ? " (en cours)" : ""}</span>
                        </span>
                      </span>
                      {i < steps.length - 1 && (
                        <span
                          aria-hidden
                          className={cn(
                            "mx-2 mt-4 h-0.5 flex-1 rounded-full transition-colors duration-300",
                            done ? "bg-primary" : "bg-border",
                          )}
                        />
                      )}
                    </li>
                  );
                })}
              </ol>
            </nav>
          )}
          <div ref={stepsRef} onKeyDown={onKeyDown}>
            {steps.map((step, i) => (
              <motion.section
                key={step.id}
                hidden={i !== index}
                aria-label={step.label}
                initial={false}
                animate={i === index ? { opacity: 1, x: 0 } : { opacity: 0, x: reduceMotion ? 0 : 12 }}
                transition={{ duration: reduceMotion ? 0 : 0.22, ease: "easeOut" }}
              >
                {step.content}
              </motion.section>
            ))}
          </div>
          {steps.length > 1 && (
            <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
              Prenez votre temps : vos réponses sont conservées si vous revenez en arrière.
            </p>
          )}
        </>
      )}
    </Modal>
  );
}
