import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { Kicker, PageHero } from "@/components/public/ui";
import { ExternalLink, HeartHandshake, MapPin, ShieldAlert, UserCheck } from "lucide-react";
import { ContactFormModal } from "@/components/public-forms/contact-form";
import { CONTACT_SLUGS } from "@/lib/public-forms";
import { PARTNERS_CONTACT, SPONSORING_CONTACT } from "@/components/public/contact-blocks";
import { CelluleEcouteBoutons } from "@/components/public/ecoute-blocks";
import { CELLULE_ECOUTE, ECOUTE_PAGE_PATH } from "@/lib/ecoute";

export const metadata: Metadata = pageMetadata({
  title: "Contact",
  description:
    "Une question, un projet, un partenariat ? Écrivez à Génération Contenu Local : contact@generationcontenulocal.cd, +243 82 999 0005, Boulevard Sendwe n° 5058, Kalamu, Kinshasa.",
  path: "/contact",
});

// Carte : la CSP interdit les iframes et scripts tiers ; lien vers OpenStreetMap, ouvert dans un nouvel onglet.
const MAP_URL = "https://www.openstreetmap.org/search?query=Boulevard%20Sendwe%2C%20Kalamu%2C%20Kinshasa";

const COORDINATES = [
  {
    for: "Toute demande",
    contact: (
      <>
        <a href="mailto:contact@generationcontenulocal.cd" className="break-all font-medium text-primary hover:underline">
          contact@generationcontenulocal.cd
        </a>{" "}
        ·{" "}
        <a href="tel:+243829990005" className="whitespace-nowrap font-medium text-primary hover:underline">
          +243 82 999 0005
        </a>
      </>
    ),
  },
  // Dossier v3.1, fiche B12 : contacts nominatifs des partenariats et dons, et du sponsoring des événements.
  {
    for: "Partenariats et dons : M. Kevin NGUNZA",
    contact: (
      <>
        <a href={`mailto:${PARTNERS_CONTACT.email}`} className="break-all font-medium text-primary hover:underline">
          {PARTNERS_CONTACT.email}
        </a>{" "}
        ·{" "}
        <a href={`tel:${PARTNERS_CONTACT.tel}`} className="whitespace-nowrap font-medium text-primary hover:underline">
          {PARTNERS_CONTACT.phone}
        </a>
      </>
    ),
  },
  {
    for: "Sponsoring des événements : M. Joël TSHILUMBA, responsable des événements",
    contact: (
      <>
        <a href={`mailto:${SPONSORING_CONTACT.email}`} className="break-all font-medium text-primary hover:underline">
          {SPONSORING_CONTACT.email}
        </a>{" "}
        ·{" "}
        <a href={`tel:${SPONSORING_CONTACT.tel}`} className="whitespace-nowrap font-medium text-primary hover:underline">
          {SPONSORING_CONTACT.phone}
        </a>
      </>
    ),
  },
  {
    for: "Une question technique (compte, connexion, formulaire, téléchargement)",
    contact: (
      <a href="mailto:support@generationcontenulocal.cd" className="break-all font-medium text-primary hover:underline">
        support@generationcontenulocal.cd
      </a>
    ),
  },
  {
    for: "Vos données personnelles",
    contact: (
      <a href="mailto:protection.donnees@generationcontenulocal.cd" className="break-all font-medium text-primary hover:underline">
        protection.donnees@generationcontenulocal.cd
      </a>
    ),
  },
  { for: "Accueil", contact: "Du lundi au vendredi, de 8 h 30 à 16 h 30" },
];

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ objet?: string }> }) {
  const { objet } = await searchParams;
  const preset = objet ? CONTACT_SLUGS[objet] : undefined;

  return (
    <>
      <PageHero title="Contact" lead="Une question, un projet, un partenariat ? Écrivez-nous." />

      <section className="py-16 sm:py-20">
        <div className="container grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:gap-14">
          <div className="min-w-0">
            <Kicker />
            <h2 className="font-display text-display-sm font-bold text-foreground">Nos coordonnées</h2>
            <p className="mt-5 font-semibold text-foreground">Incubateur Génération Contenu Local</p>
            <p className="text-muted-foreground">Boulevard Sendwe n° 5058, Kalamu, Kinshasa, République démocratique du Congo</p>
            <div className="mt-6 overflow-hidden rounded-lg border border-border">
              <table className="w-full text-left text-sm [&_tbody_tr:hover]:bg-surface-muted/60">
                <thead className="bg-ink text-ink-foreground">
                  <tr>
                    <th scope="col" className="w-2/5 px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em]">
                      Pour
                    </th>
                    <th scope="col" className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em]">
                      Contact
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-surface">
                  {COORDINATES.map((row) => (
                    <tr key={row.for} className="align-top">
                      <td className="px-4 py-3 font-semibold text-foreground">{row.for}</td>
                      <td className="min-w-0 px-4 py-3 text-muted-foreground">{row.contact}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/*
              Note GCL-SITE-2026-11-SM : ligne distincte de la cellule d'écoute, séparée des contacts généraux (numéro
              dédié, décision du 12 novembre 2026 ; boîte ecoute@ réservée aux professionnels de la cellule).
            */}
            <p
              id="cellule-ecoute"
              className="mt-6 rounded-lg bg-primary/[0.06] px-4 py-3 text-sm text-foreground"
            >
              <span className="font-semibold">Cellule d&apos;écoute (santé mentale et bien-être) :</span>{" "}
              <a href={CELLULE_ECOUTE.telHref} className="whitespace-nowrap font-medium text-primary hover:underline">
                {CELLULE_ECOUTE.phone}
              </a>{" "}
              (WhatsApp, 24 heures sur 24 :{" "}
              <a
                href={CELLULE_ECOUTE.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="whitespace-nowrap font-medium text-primary hover:underline"
              >
                {CELLULE_ECOUTE.phoneIntl}
              </a>
              ) ·{" "}
              <a href={CELLULE_ECOUTE.mailtoHref} className="break-all font-medium text-primary hover:underline">
                {CELLULE_ECOUTE.email}
              </a>
            </p>
          </div>

          <aside className="min-w-0" aria-labelledby="carte-titre">
            <h2 id="carte-titre" className="sr-only">
              Carte de localisation
            </h2>
            <div className="overflow-hidden rounded-lg border border-border bg-surface">
              <svg
                viewBox="0 0 320 180"
                role="img"
                aria-label="Boulevard Sendwe n° 5058, Kalamu, Kinshasa"
                className="block h-auto w-full bg-primary/5"
              >
                <path d="M-10 120 L330 70" stroke="currentColor" strokeOpacity="0.25" strokeWidth="14" className="text-primary" />
                <circle cx="160" cy="92" r="30" fill="currentColor" fillOpacity="0.16" className="text-flame" />
                <g transform="translate(160 92)" className="text-flame">
                  <path d="M0 -26 C-12 -26 -20 -18 -20 -7 C-20 6 0 22 0 22 C0 22 20 6 20 -7 C20 -18 12 -26 0 -26 Z" fill="currentColor" />
                  <circle cx="0" cy="-8" r="7" fill="white" />
                </g>
              </svg>
              <div className="space-y-3 p-5">
                <p className="flex gap-2 text-sm text-foreground">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-flame" aria-hidden />
                  <span>Boulevard Sendwe n° 5058, Kalamu, Kinshasa</span>
                </p>
                <a
                  href={MAP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-foreground/25 px-4 py-2 text-sm font-semibold text-foreground transition-colors duration-200 hover:border-foreground/60"
                >
                  Voir sur une carte <ExternalLink className="h-4 w-4" aria-hidden />
                  <span className="sr-only">(OpenStreetMap, nouvel onglet)</span>
                </a>
              </div>
            </div>
          </aside>
        </div>
      </section>

      <section id="ecrivez-nous" className="scroll-mt-24 border-t-4 border-accent bg-surface-muted py-16 sm:py-20">
        <div className="container max-w-3xl">
          <Kicker />
          <h2 className="font-display text-display-md font-bold text-foreground">Écrivez-nous</h2>
          <p className="mt-3 text-muted-foreground">
            Un court formulaire en trois étapes s&apos;ouvre dans une fenêtre : choisissez l&apos;objet de votre message,
            il sera transmis directement à la bonne personne. Nous lisons chaque message avec attention.
          </p>
          <div className="mt-8">
            <ContactFormModal
              key={objet ?? "aucun"}
              defaultOpen={Boolean(preset)}
              initialAudience={preset?.audience}
              initialSubject={preset?.subject}
            />
          </div>
        </div>
      </section>

      {/*
        Dossier v7.5, fiche B12 : « Besoin de parler ? », rappelé dans le pied de page. Le formulaire
        ci-dessus ne propose aucun objet « écoute » : le soutien passe uniquement par la ligne et ecoute@.
      */}
      <section id="besoin-de-parler" aria-labelledby="besoin-de-parler-titre" className="scroll-mt-24 py-16 sm:py-20">
        <div className="container max-w-5xl">
          <div className="relative overflow-hidden rounded-lg bg-primary/[0.06] p-6 sm:p-8">
            <HeartHandshake className="h-8 w-8 text-primary" aria-hidden />
            <h2 id="besoin-de-parler-titre" className="mt-4 font-display text-display-sm font-bold text-foreground">
              Besoin de parler ?
            </h2>
            <div className="mt-4 max-w-[65ch] space-y-4 text-[1.0625rem] leading-relaxed text-foreground/90">
              <p>
                Stress, épuisement, découragement, difficultés familiales ou financières : nous prenons tout au sérieux. La
                cellule d&apos;écoute du Programme (psychologues et assistants sociaux) vous écoute
                gratuitement et en toute confidentialité.
              </p>
              <p className="font-semibold text-foreground">
                Cellule d&apos;écoute, WhatsApp 24 heures sur 24 :{" "}
                <a
                  href={CELLULE_ECOUTE.whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="whitespace-nowrap text-primary hover:underline"
                >
                  {CELLULE_ECOUTE.phone}
                </a>{" "}
                ·{" "}
                <a href={CELLULE_ECOUTE.mailtoHref} className="break-all text-primary hover:underline">
                  {CELLULE_ECOUTE.email}
                </a>
              </p>
              <p>
                En cas de danger immédiat pour votre vie ou celle d&apos;un proche, contactez sans attendre un service
                d&apos;urgences ou le centre de santé le plus proche.
              </p>
              <p>
                <Link href={ECOUTE_PAGE_PATH} className="font-semibold text-primary underline underline-offset-4">
                  Santé mentale et bien-être : tout sur la cellule d&apos;écoute
                </Link>
              </p>
            </div>
            <CelluleEcouteBoutons className="mt-6" />
          </div>
        </div>
      </section>

      <section className="pb-16 sm:pb-20">
        <div className="container grid max-w-5xl gap-6 md:grid-cols-2">
          <div className="min-w-0 rounded-lg bg-malachite-tint p-6 sm:p-8">
            <ShieldAlert className="h-8 w-8 text-malachite" aria-hidden />
            <h2 className="mt-4 font-display text-xl font-bold text-foreground">Signaler un abus</h2>
            <p className="mt-3 text-[0.9375rem] leading-relaxed text-foreground/85">
              L&apos;inscription, le Parcours MPME, le Campus Tour et les bootcamps sont gratuits. Si quelqu&apos;un vous demande de
              l&apos;argent au nom de Génération Contenu Local, ou se présente comme son représentant sans pouvoir le prouver,
              signalez-le-nous. Votre signalement reste confidentiel.
            </p>
            <Link
              href="/contact?objet=abus#ecrivez-nous"
              className="focus-ring mt-6 inline-flex h-11 items-center rounded-md bg-malachite-600 px-5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-malachite-700"
            >
              Signaler un abus
            </Link>
          </div>
          <div className="min-w-0 rounded-lg border border-border bg-surface p-6 sm:p-8">
            <UserCheck className="h-8 w-8 text-heading" aria-hidden />
            <h2 className="mt-4 font-display text-xl font-bold text-foreground">Vos données personnelles</h2>
            <p className="mt-3 text-[0.9375rem] leading-relaxed text-muted-foreground">
              Pour exercer vos droits sur vos données (accès, rectification, effacement, opposition), écrivez à{" "}
              <a href="mailto:protection.donnees@generationcontenulocal.cd" className="break-all font-medium text-primary hover:underline">
                protection.donnees@generationcontenulocal.cd
              </a>{" "}
              ou consultez notre Politique de confidentialité.
            </p>
            <Link
              href="/confidentialite"
              className="focus-ring mt-6 inline-flex h-11 items-center rounded-md border border-foreground/25 px-5 text-sm font-semibold text-foreground transition-colors duration-200 hover:border-foreground/60"
            >
              Politique de confidentialité
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
