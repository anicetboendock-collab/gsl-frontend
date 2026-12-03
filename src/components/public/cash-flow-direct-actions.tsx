"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/hooks/use-session";
import { CtaLink, CtaRow } from "@/components/public/ui";
import { contactHref, inscriptionHref } from "@/lib/public-links";
import { CFD_CLOSED_MESSAGE, CFD_CLOSED_MESSAGE_SANS_AVIS } from "@/lib/cash-flow-direct";
import { REGISTRE_OUVERT } from "@/components/public/service-notices";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

/**
 * Boutons de la section « 10. Accéder au service » (fiche B17, dossier v7.5).
 *
 * - « Soumettre une facture » reste désactivé jusqu'au 31 décembre 2027, puis tant que l'établissement de crédit
 *   partenaire n'est pas en place (`CREDIT_PARTNER_READY`). Ensuite, il est réservé aux MPME connectées : la
 *   vérification de l'Attestation GCL et du statut « vérifiée » au Registre est faite dans l'espace MPME.
 * - « Obtenir l'Attestation GCL » et « Déclarer au Registre de la propriété réelle » ouvrent l'espace MPME pour
 *   une MPME connectée, sinon l'inscription des MPME. Le second reste désactivé tant que le Registre est fermé
 *   (`REGISTRE_OUVERT`).
 * - « Donneurs d'ordre : adhérer à la convention » ouvre le formulaire de contact, objet « Donneur d'ordre —
 *   convention Cash-Flow Direct » ; « Investir dans Cash-Flow Direct » la section de la page Investisseurs (B8).
 */
export const CFD_OPENING = new Date("2027-12-31T00:00:00+01:00");
/** A passer a `true` quand l'etablissement de credit partenaire est en place (note d'integration B17). */
export const CREDIT_PARTNER_READY = false;
const PME_SPACE = "/tableau-de-bord/pme";

export function CashFlowDirectActions() {
  const { hasRole } = useSession();
  const isPme = hasRole("SME");
  // Calcule apres hydratation : la page est statique, la date doit etre celle du visiteur.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(CREDIT_PARTNER_READY && Date.now() >= CFD_OPENING.getTime());
  }, []);

  const pmeHref = isPme ? PME_SPACE : inscriptionHref("pme");
  const submitHref = isPme ? PME_SPACE : `/connexion?next=${encodeURIComponent(PME_SPACE)}`;

  return (
    <CtaRow>
      {open ? (
        <CtaLink href={submitHref} arrow>
          Soumettre une facture
        </CtaLink>
      ) : (
        <span
          role="button"
          aria-disabled="true"
          aria-describedby="cfd-soumettre-info"
          className="inline-flex min-h-11 cursor-not-allowed items-center justify-center rounded-md border border-dashed border-foreground/30 px-5 py-2.5 text-center text-[0.9375rem] font-semibold text-muted-foreground"
        >
          Soumettre une facture (à partir du 31 décembre 2027)
        </span>
      )}
      <CtaLink href={pmeHref} variant="outline">
        Obtenir l&apos;Attestation GCL
      </CtaLink>
      {REGISTRE_OUVERT ? (
        <CtaLink href={pmeHref} variant="outline">
          Déclarer au Registre de la propriété réelle
        </CtaLink>
      ) : (
        <span
          role="button"
          aria-disabled="true"
          className="inline-flex min-h-11 cursor-not-allowed items-center justify-center rounded-md border border-dashed border-foreground/30 px-5 py-2.5 text-center text-[0.9375rem] font-semibold text-muted-foreground"
        >
          Déclarer au Registre de la propriété réelle (pas encore ouvert)
        </span>
      )}
      <CtaLink href={`${contactHref("convention-cash-flow-direct")}#ecrivez-nous`} variant="outline">
        Donneurs d&apos;ordre : adhérer à la convention
      </CtaLink>
      <CtaLink href="/investisseurs#cash-flow-direct" variant="outline">
        Investir dans Cash-Flow Direct
      </CtaLink>
      {!open && (
        <p id="cfd-soumettre-info" className="w-full text-sm font-medium text-foreground" data-testid="cfd-ferme-actions">
          {COURRIEL_BRANCHE ? CFD_CLOSED_MESSAGE : CFD_CLOSED_MESSAGE_SANS_AVIS}
        </p>
      )}
    </CtaRow>
  );
}
