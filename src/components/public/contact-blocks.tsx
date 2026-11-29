import { Handshake, Mail, Megaphone, Phone } from "lucide-react";
import { cn } from "@/lib/cn";
import { CtaLink, CtaRow, H3 } from "@/components/public/ui";
import { contactHref } from "@/lib/public-links";

/**
 * Contacts nominatifs du dossier des contenus v3.1 (texte repris mot pour mot) :
 * - « Contact partenaires et donateurs » en fin des fiches B7, B8, B18 et B19 ;
 * - « Sponsoriser nos événements » sur la fiche B10 (Agenda), avec « Demander le Pack Sponsoring 2027 »
 *   qui ouvre le formulaire de contact, objet « Sponsoring d'un événement » (mode d'emploi, section 7).
 */
export const PARTNERS_CONTACT = {
  name: "Monsieur Kevin NGUNZA",
  role: "partenariats et dons",
  email: "partenariats@generationcontenulocal.cd",
  phone: "+243 82 36 74 598",
  tel: "+243823674598",
} as const;

export const SPONSORING_CONTACT = {
  name: "Monsieur Joël TSHILUMBA",
  role: "responsable des événements",
  email: "sponsoring@generationcontenulocal.cd",
  phone: "+243 82 039 1379",
  tel: "+243820391379",
} as const;

function ContactLine({ email, phone, tel }: { email: string; phone: string; tel: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base">
      <Mail aria-hidden className="h-4 w-4 shrink-0 text-heading" />
      <a href={`mailto:${email}`} className="break-all font-medium text-primary underline-offset-4 hover:underline">
        {email}
      </a>
      <span aria-hidden>-</span>
      <Phone aria-hidden className="h-4 w-4 shrink-0 text-heading" />
      <a href={`tel:${tel}`} className="whitespace-nowrap font-medium text-primary underline-offset-4 hover:underline">
        {phone}
      </a>
    </p>
  );
}

export function PartnersContact({ className }: { className?: string }) {
  return (
    <aside
      aria-labelledby="contact-partenaires"
      className={cn("relative max-w-3xl rounded-lg border border-border bg-surface p-6 sm:p-8", className)}
      data-contact="partenariats"
    >
      <Handshake aria-hidden className="h-7 w-7 text-flame" />
      <H3 id="contact-partenaires" className="mt-3 text-xl">
        Contact partenaires et donateurs
      </H3>
      <p className="mt-3 font-semibold text-foreground">
        {PARTNERS_CONTACT.name}, {PARTNERS_CONTACT.role}
      </p>
      <div className="mt-2">
        <ContactLine {...PARTNERS_CONTACT} />
      </div>
      <p className="mt-4 text-[0.9375rem] leading-relaxed text-muted-foreground">
        Pour un don anonyme, précisez-le dans votre message : votre identité restera confidentielle. L&apos;Incubateur ne
        vous demandera jamais de verser de l&apos;argent sur un compte personnel.
      </p>
    </aside>
  );
}

export function SponsoringContact({ className }: { className?: string }) {
  return (
    <div className={cn("max-w-3xl", className)} data-contact="sponsoring">
      <div className="flex items-start gap-3">
        <Megaphone aria-hidden className="mt-1 h-6 w-6 shrink-0 text-flame" />
        <div className="min-w-0">
          <p className="font-semibold text-foreground">
            {SPONSORING_CONTACT.name}, {SPONSORING_CONTACT.role}
          </p>
          <div className="mt-1">
            <ContactLine {...SPONSORING_CONTACT} />
          </div>
        </div>
      </div>
      <div className="mt-6 max-w-[65ch] space-y-4 text-[1.0625rem] leading-[1.75] text-foreground/90">
        <p>
          Lancement officiel, ateliers contenu local, journées fournisseurs, Campus Tour, Local Content Share Award — Trophées du Contenu Local : associez votre
          entreprise aux grands rendez-vous du contenu local.
        </p>
        <p>
          Le Pack Sponsoring 2027, qui présentera les formules de partenariat et leurs contreparties, sera bientôt disponible
          sur demande.
        </p>
      </div>
      <CtaRow className="mt-6">
        <CtaLink href={`${contactHref("sponsoring")}#ecrivez-nous`}>Demander le Pack Sponsoring 2027</CtaLink>
      </CtaRow>
    </div>
  );
}
