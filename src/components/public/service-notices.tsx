import Link from "next/link";
import type { ReactNode } from "react";
import { Note } from "@/components/public/ui";
import { contactHref } from "@/lib/public-links";

/**
 * Mentions honnêtes des pages publiques pour les fonctions fermées ou dépendant d'un service externe non branché
 * (docs/livrables/fonctions-plateforme-2026-11-25.md, catégories B et C). Passer le drapeau à `true` à l'ouverture du
 * service : la mention disparaît partout, et les écrans qui annoncent un envoi retrouvent leur texte d'origine
 * (branche « branché » de chaque condition).
 */
export const COURRIEL_BRANCHE: boolean = false;
export const SMS_BRANCHE: boolean = false;
export const REGISTRE_OUVERT: boolean = false;
export const PAIEMENT_EN_LIGNE: boolean = false;

const COURRIEL = {
  lettre: "L'envoi de courriels n'est pas encore actif : une inscription ne peut pas être confirmée et aucun message n'est envoyé pour l'instant.",
  manifeste: "L'envoi de courriels n'est pas encore actif : une signature reste en attente de confirmation et ne peut pas encore être publiée.",
  pack: "L'envoi de courriels n'est pas encore actif : si le fichier n'est pas encore disponible au téléchargement, il ne vous sera pas envoyé automatiquement.",
} as const;

export function CourrielNote({ objet, className }: { objet: keyof typeof COURRIEL; className?: string }) {
  if (COURRIEL_BRANCHE) return null;
  return <Note className={className}>{COURRIEL[objet]}</Note>;
}

/** Accusé de réception : `children` est le texte affiché quand le courriel sera branché. */
export function AccuseReception({ children, className }: { children: ReactNode; className?: string }) {
  if (COURRIEL_BRANCHE) return <>{children}</>;
  return (
    <p className={className}>
      L&apos;envoi de courriels n&apos;est pas encore actif : aucun accusé de réception ne vous est envoyé. Conservez votre
      numéro de référence.
    </p>
  );
}

/** Recours quand l'écran dépend d'un courriel qui ne part pas : le formulaire de contact, lui, est en service. */
export function LienContact({ children = "Contacter l'équipe du Programme" }: { children?: ReactNode }) {
  return (
    <Link href={contactHref("technique")} className="font-medium text-primary underline underline-offset-2">
      {children}
    </Link>
  );
}

export function RegistreNote({ className }: { className?: string }) {
  if (REGISTRE_OUVERT) return null;
  return (
    <Note className={className}>
      Le Registre GCL de la propriété réelle n&apos;est pas encore ouvert sur la plateforme : les déclarations, les
      vérifications et le partage des fiches décrits ici seront possibles à son ouverture.
    </Note>
  );
}

export function PaiementNote({ className }: { className?: string }) {
  if (PAIEMENT_EN_LIGNE) return null;
  return (
    <Note className={className}>
      La plateforme n&apos;encaisse aucun paiement en ligne : le formulaire enregistre votre intention de contribuer, et le
      versement se fait en dehors de la plateforme.
    </Note>
  );
}
