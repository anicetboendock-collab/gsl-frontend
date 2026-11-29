"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Modal, type ModalProps } from "@/components/ui/modal";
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
 */
export function MultiStepModal({
  steps,
  onSubmit,
  submitLabel = "Envoyer",
  submitting = false,
  success,
  open,
  onClose,
  ...modalProps
}: MultiStepModalProps) {
  const [index, setIndex] = useState(0);
  const [checking, setChecking] = useState(false);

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

  async function next() {
    if (await runValidation()) setIndex((i) => Math.min(i + 1, steps.length - 1));
  }

  async function submit() {
    if (await runValidation()) await onSubmit();
  }

  const footer = success ? (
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
      <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
        Annuler
      </Button>
      {last ? (
        <Button type="button" onClick={submit} loading={busy}>
          {submitLabel}
        </Button>
      ) : (
        <Button type="button" onClick={next} loading={busy}>
          Suivant
        </Button>
      )}
    </>
  );

  return (
    <Modal open={open} onClose={onClose} locked={submitting} footer={footer} {...modalProps}>
      {success ?? (
        <>
          {steps.length > 1 && (
            <nav aria-label="Progression du formulaire" className="mb-5">
              <p className="mb-2 text-sm font-medium" aria-live="polite">
                Étape {index + 1} sur {steps.length} : {steps[index]?.label}
              </p>
              <ol className="flex gap-1.5">
                {steps.map((step, i) => (
                  <li
                    key={step.id}
                    aria-current={i === index ? "step" : undefined}
                    className={cn(
                      "flex h-1.5 flex-1 rounded-full transition-colors",
                      i <= index ? "bg-primary" : "bg-muted",
                    )}
                  >
                    <span className="sr-only">
                      {step.label}
                      {i < index ? " (terminée)" : i === index ? " (en cours)" : ""}
                    </span>
                  </li>
                ))}
              </ol>
            </nav>
          )}
          {steps.map((step, i) => (
            <section key={step.id} hidden={i !== index} aria-label={step.label}>
              {step.content}
            </section>
          ))}
        </>
      )}
    </Modal>
  );
}
