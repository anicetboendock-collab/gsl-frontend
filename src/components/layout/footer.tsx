import Link from "next/link";
import { HeartHandshake, Mail, MapPin, Phone } from "lucide-react";
import { ManageCookiesButton } from "@/components/cookies/manage-cookies-button";
import { GclLogo } from "@/components/layout/gcl-logo";
import { CELLULE_ECOUTE, ECOUTE_PAGE_PATH } from "@/lib/ecoute";
import { ACTUALITES_LISTE_PATH } from "@/lib/actualites";

/**
 * Pied de page de toutes les pages publiques (dossier des contenus v3.1, mode d'emploi
 * sections 4 et 5, Partie A, sections 6 et 7) : logo officiel (version blanche), mention de
 * portage, mention de propriete, liens vers les quatre pages legales, coordonnees, liens
 * A propos, Investisseurs, Parcours MPME, Contact, Transparence et equite (B19), Ressources (B21) et Cellule d'ecoute
 * (/ecoute, note GCL-SITE-2026-11-SM). Aucune autre reference (ni organisme tiers, ni numero de
 * reference). « Documentation API » n'est pas liee ici. Intitules identiques a ceux du menu (« Agenda », « Ressources ») et
 * lien « Index public des Licences Sociales d'Opérer » sous Transparence (note GCL-SITE-2026-11-COR, sections 7 et 8).
 */
const COLUMNS = [
  {
    title: "Le Programme",
    links: [
      { href: "/a-propos", label: "À propos" },
      { href: "/guichets", label: "Guichets sectoriels" },
      { href: "/gouvernance", label: "Gouvernance" },
      { href: "/transparence", label: "Transparence et équité" },
      { href: "/index-lso", label: "Index public des Licences Sociales d'Opérer" },
      { href: "/resultats", label: "Résultats du Programme" },
      // Note GCL-SITE-2026-11-AO : « Appels d'offres » remplace « Actualités ».
      { href: "/appels-d-offres", label: "Appels d'offres" },
      { href: ACTUALITES_LISTE_PATH, label: "Toutes les actualités" },
      // Note GCL-SITE-2026-11-CAR : page « Carrières et engagement », rubrique « Le Programme ».
      { href: "/carrieres", label: "Carrières et engagement" },
      { href: "/ressources", label: "Ressources" },
    ],
  },
  {
    title: "Participer",
    links: [
      { href: "/pme", label: "Parcours MPME" },
      // Note GCL-SITE-2026-11-EF : parcours Elle Fournit 2027.
      { href: "/elle-fournit", label: "Elle Fournit" },
      { href: "/investisseurs", label: "Investisseurs" },
      { href: "/foi-et-prosperite", label: "Foi et Prospérité" },
      { href: "/agenda", label: "Agenda" },
      // Note GCL-SITE-2026-11-SM : lien vers la page de la cellule d'écoute (/ecoute).
      { href: ECOUTE_PAGE_PATH, label: "Cellule d'écoute" },
      { href: "/contact", label: "Contact" },
    ],
  },
  {
    title: "Plateforme",
    links: [
      { href: "/connexion", label: "Connexion" },
      { href: "/inscription", label: "Rejoindre le Programme" },
      { href: "/verifier", label: "Vérifier une attestation" },
      // Note GCL-SITE-2026-11-BAR : la rubrique remplace « Déposer une doléance », au même emplacement.
      { href: "/barometre", label: "Baromètre citoyen de l'acceptabilité" },
    ],
  },
];

const LEGAL_LINKS = [
  { href: "/mentions-legales", label: "Mentions légales" },
  { href: "/confidentialite", label: "Confidentialité" },
  { href: "/conditions-utilisation", label: "Conditions d'utilisation" },
  { href: "/charte-confidentialite", label: "Charte de confidentialité" },
];

export function Footer() {
  return (
    
    <footer className="">
      <div className='flex h-2 w-full px-8'>
        <span className='w-1/3 bg-gcl-blue' />
        <span className='w-1/3 bg-gcl-red' />
        <span className='w-1/3 bg-gcl-yellow' />
      </div>

      <div className="px-4 tone-ink">
        <div className=" container relative grid grid-cols-1 gap-x-8 gap-y-12 py-16 sm:grid-cols-3 lg:grid-cols-[1.5fr_1fr_1fr_1fr] lg:py-20">
        <div className="sm:col-span-3 lg:col-span-1">
          <Link href="/" className="focus-ring inline-flex rounded-md">
            <GclLogo variant="blanc" height={96} large />
          </Link>
          <address className="mt-7 space-y-3 text-[0.9375rem] not-italic text-muted-foreground">
            <p className="flex items-start gap-2">
              <Mail aria-hidden className="mt-1 h-4 w-4 shrink-0 text-sun" />
              <a href="mailto:contact@generationcontenulocal.cd" className="break-all underline-offset-4 hover:text-foreground hover:underline">
                contact@generationcontenulocal.cd
              </a>
            </p>
            <p className="flex items-start gap-2">
              <Phone aria-hidden className="mt-1 h-4 w-4 shrink-0 text-sun" />
              <a href="tel:+243829990005" className="underline-offset-4 hover:text-foreground hover:underline">
                +243 82 999 0005
              </a>
            </p>
            {/*
              Dossier v7.5, fiche B12 : rappel de la cellule d'écoute sur toutes les pages. Numéro dédié (note
              GCL-SITE-2026-11-SM, décision du 12 novembre 2026), distinct du numéro général ci-dessus.
            */}
            <p className="flex items-start gap-2">
              <HeartHandshake aria-hidden className="mt-1 h-4 w-4 shrink-0 text-sun" />
              <a
                href={CELLULE_ECOUTE.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="underline-offset-4 hover:text-foreground hover:underline"
              >
                Cellule d&apos;écoute, WhatsApp 24 h/24 : {CELLULE_ECOUTE.phone}
              </a>
            </p>
            <p className="flex items-start gap-2">
              <MapPin aria-hidden className="mt-1 h-4 w-4 shrink-0 text-sun" />
              <span>Boulevard Sendwe n° 5058, Kalamu, Kinshasa</span>
            </p>
          </address>
        </div>

        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-kicker">{col.title}</h2>
            <ul className="mt-5 space-y-1">
              {col.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-9 items-center text-[0.9375rem] text-foreground/85 underline-offset-4 transition-colors hover:text-foreground hover:underline"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="relative border-t border-border">
        <div className="container flex flex-col gap-4 py-7 text-xs text-muted-foreground lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <p>Génération Contenu Local est une initiative portée par l&apos;Incubateur Génération Contenu Local</p>
            <p>© 2026 Génération Contenu Local. Tous droits réservés</p>
          </div>
          <nav aria-label="Pages légales">
            <ul className="flex flex-wrap gap-x-4 gap-y-2">
              {LEGAL_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="underline-offset-4 hover:text-foreground hover:underline">
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <ManageCookiesButton className="focus-ring underline-offset-4 hover:text-foreground hover:underline" />
              </li>
            </ul>
          </nav>
        </div>
      </div>
      </div>
    </footer>
  );
}
