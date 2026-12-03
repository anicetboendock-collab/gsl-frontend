"use client";

import { useState, type ComponentType, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

/**
 * Déclencheur commun des formulaires publics (règle : tout formulaire s'ouvre en modale).
 * `defaultOpen` ouvre la modale d'emblée : les routes `/formulaires/*` gardent leur page (titre, explication)
 * et un bouton pour rouvrir le formulaire après fermeture. Le formulaire n'est monté que modale ouverte :
 * une réouverture repart d'un formulaire vierge.
 */
export function FormLauncher({
  defaultOpen = false,
  label,
  icon: Icon,
  hint = "Le formulaire s'ouvre dans une fenêtre. Si vous la fermez, rouvrez-le avec le bouton ci-dessous.",
  testId,
  variant = "primary",
  children,
}: {
  defaultOpen?: boolean;
  label: string;
  icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  hint?: ReactNode;
  testId?: string;
  variant?: "primary" | "outline";
  children: (onClose: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="space-y-4">
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      <Button type="button" size="lg" variant={variant} onClick={() => setOpen(true)} data-testid={testId}>
        {Icon && <Icon className="h-4 w-4" aria-hidden />} {label}
      </Button>
      {open && children(() => setOpen(false))}
    </div>
  );
}
