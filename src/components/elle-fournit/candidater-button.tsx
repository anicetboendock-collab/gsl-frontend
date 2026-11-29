import { CtaLink } from "@/components/public/ui";
import { ELLE_FOURNIT_FORM_PATH } from "@/lib/elle-fournit";

/**
 * Bouton « Candidater » du Bootcamp Elle Fournit 2027, réutilisable sur les pages publiques (/agenda/elle-fournit-2027...).
 * Il mène au formulaire de l'espace connecté ; un visiteur sans session est conduit à /connexion puis ramené au formulaire
 * (middleware : ?next=), avec un lien vers l'inscription qui conserve ce retour.
 */
export function ElleFournitCandidaterButton({
  label = "Candidater",
  variant = "primary",
  className,
}: {
  label?: string;
  variant?: "primary" | "outline" | "accent" | "ghost";
  className?: string;
}) {
  return (
    <CtaLink href={ELLE_FOURNIT_FORM_PATH} variant={variant} className={className} arrow>
      {label}
    </CtaLink>
  );
}
