import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { FORMS, demandeInvitationHref } from "@/lib/public-links";
import { AUDIENCE_LABELS, loadEvents } from "@/lib/events";
import { ACTUALITES_LISTE_PATH } from "@/lib/actualites";
import { AGENDA_PAGES, CAP_CONTENU_LOCAL_EVENT_TYPE, listProgrammedEvents } from "@/lib/agenda-programme";
import type { EventAudience } from "@/lib/server-api";
import { CtaLink, CtaRow, H3, PageHero, Prose, Section } from "@/components/public/ui";
import { EventList } from "@/components/public/event-list";
import { SponsoringContact } from "@/components/public/contact-blocks";
import { CourrielNote } from "@/components/public/service-notices";
import { SideIllustration } from "@/components/public/visuels";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";

/** Fiche B10 « Agenda des événements » du dossier développeur v7.5. */
export const metadata: Metadata = pageMetadata({
  title: "Agenda des événements",
  description:
    "Rencontrer, apprendre, conclure : les événements de Génération Contenu Local mettent en relation ceux qui achètent, ceux qui cherchent et ceux qui produisent. Tous se tiennent sur invitation.",
  path: "/agenda",
});

const RENDEZ_VOUS: { title: string; text: string; audience: string; href?: string }[] = [
  {
    title: "Campus Tour",
    text: "Le Programme se déplace dans les universités et instituts supérieurs pour présenter les sujets de recherche issus des besoins réels des entreprises et recueillir les candidatures. Le Campus Tour est gratuit pour les étudiants et pour toutes les universités.",
    audience: "étudiants, chercheurs, encadreurs scientifiques.",
  },
  {
    title: "Journées fournisseurs",
    text: "Une grande entreprise présente ses besoins d'achat, ses exigences de qualité et ses procédures de référencement. Les MPME congolaises rencontrent directement ses acheteurs.",
    audience: "MPME, donneurs d'ordre.",
  },
  {
    title: "Sessions du Jury Spécial",
    text: "Les étudiants-chercheurs présentent leur solution devant l'entreprise partenaire, des investisseurs et le Programme.",
    audience: "lauréats convoqués et invités du Programme.",
  },
  {
    title: "Bootcamps",
    text: "Les sessions du Bootcamp de renforcement des capacités (30 jours) et du Bootcamp industriel NMVF (4 mois), gratuits pour les participants.",
    audience: "participants sélectionnés.",
  },
  {
    title: "Ateliers contenu local",
    text: "Des séances pratiques sur la Loi n° 26/017 relative à la sous-traitance, la Loi n° 26/018 relative au contenu local et les outils du Programme : calcul du coût complet, Indice de Valeur Partagée, préparation d'un dossier fournisseur.",
    audience: "MPME, acheteurs, responsables conformité.",
  },
  {
    // Note GCL-SITE-2026-11-TRA, section 6 : le mot « Forum » n'est plus employé pour cet événement.
    title: "Conférence Nationale du Financement Participatif de la Recherche en Santé",
    text: "Le rendez-vous annuel consacré au financement de la recherche congolaise en santé : plénière, ateliers, rencontres B2B et présentations de projets.",
    audience: "chercheurs, entreprises, institutions.",
    href: AGENDA_PAGES.conferenceSante,
  },
  {
    title: "Local Content Share Award — Trophées du Contenu Local",
    text: "La cérémonie annuelle qui distingue les entreprises, les MPME, les chercheurs et les universités qui ont fait progresser le contenu local.",
    audience: "invités du Programme.",
    href: AGENDA_PAGES.localContentShareAward,
  },
];

interface Props {
  searchParams: Promise<{ public?: string; ville?: string; periode?: string }>;
}

export default async function AgendaPage({ searchParams }: Props) {
  const params = await searchParams;
  const audience = params.public && params.public in AUDIENCE_LABELS ? (params.public as EventAudience) : undefined;
  const city = params.ville?.slice(0, 120) || undefined;
  const showArchives = params.periode === "passes";

  const [upcoming, past] = await Promise.all([
    loadEvents({ periode: "a-venir", public: audience, ville: city }),
    showArchives ? loadEvents({ periode: "passes", public: audience, ville: city }) : Promise.resolve(null),
  ]);
  // Grands rendez-vous programmes (note GCL-SITE-2026-11-TRA, section 6) : pages a adresse stable. Un evenement
  // « Cap Contenu Local » publie dans l'administration ouvre seulement les inscriptions de sa page : il n'est pas
  // repete dans la liste.
  const programmedUpcoming = listProgrammedEvents({ periode: "a-venir", audience, city });
  const programmedPast = showArchives ? listProgrammedEvents({ periode: "passes", audience, city }) : null;
  const notProgrammed = (events: typeof upcoming.events) => events.filter((e) => e.type !== CAP_CONTENU_LOCAL_EVENT_TYPE);
  // Villes proposees : celles des evenements a venir (et passes si les archives sont ouvertes).
  const cities = [
    ...new Set([
      ...upcoming.cities,
      ...programmedUpcoming.cities,
      ...(past?.cities ?? []),
      ...(programmedPast?.cities ?? []),
      ...(city ? [city] : []),
    ]),
  ].sort();

  return (
    <>
      <PageHero
        title="Agenda des événements"
        lead="Rencontrer, apprendre, conclure."
        intro={
          <>
            <p>
              Les événements de Génération Contenu Local mettent en relation ceux qui achètent, ceux qui cherchent et ceux
              qui produisent. Chaque rencontre a un but concret : un sujet de recherche attribué, un projet évalué, un
              fournisseur référencé, un contrat signé.
            </p>
            <p>
              Tous les événements du Programme se tiennent sur invitation. Vous pouvez demander une invitation pour
              l&apos;événement qui vous concerne : le Programme examine chaque demande selon le public visé et le nombre de
              places disponibles.
            </p>
          </>
        }
      />

      <Section id="a-venir" title="À venir">
        <form method="get" action="/agenda#a-venir" className="mb-8 flex max-w-4xl flex-wrap items-end gap-4" aria-label="Filtrer l'agenda">
          {showArchives && <input type="hidden" name="periode" value="passes" />}
          <div className="flex min-w-[10rem] flex-1 flex-col gap-1.5 sm:flex-none">
            <label htmlFor="filtre-public" className="text-sm font-medium">
              Public
            </label>
            <select
              id="filtre-public"
              name="public"
              defaultValue={audience ?? ""}
              className="focus-ring h-11 rounded-md border border-border bg-surface px-3 text-sm"
            >
              <option value="">Tous les publics</option>
              {Object.entries(AUDIENCE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex min-w-[10rem] flex-1 flex-col gap-1.5 sm:flex-none">
            <label htmlFor="filtre-ville" className="text-sm font-medium">
              Ville
            </label>
            <select
              id="filtre-ville"
              name="ville"
              defaultValue={city ?? ""}
              className="focus-ring h-11 rounded-md border border-border bg-surface px-3 text-sm"
            >
              <option value="">Toutes les villes</option>
              {cities.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="focus-ring h-11 rounded-md border border-foreground/25 px-5 text-sm font-semibold transition-colors duration-200 hover:border-foreground/60"
          >
            Filtrer
          </button>
        </form>
        {upcoming.indisponible && (
          <ServiceUnavailable className="mb-6">L&apos;agenda des événements est momentanément incomplet.</ServiceUnavailable>
        )}
        {(!upcoming.indisponible || programmedUpcoming.events.length > 0) && (
          <EventList
            events={notProgrammed(upcoming.events)}
            programmed={programmedUpcoming.events}
            emptyText="Les prochaines dates seront annoncées ici."
          />
        )}
        <CtaRow className="mt-8">
          <CtaLink href={demandeInvitationHref()}>Demander une invitation</CtaLink>
          <CtaLink href={FORMS.newsletterAgenda} variant="outline">
            Recevoir l&apos;agenda par courriel
          </CtaLink>
          <CtaLink href={ACTUALITES_LISTE_PATH} variant="outline">
            Toutes les actualités
          </CtaLink>
        </CtaRow>
        <CourrielNote objet="lettre" className="mt-4" />
      </Section>

      <Section title="Nos rendez-vous" muted illustration={<SideIllustration name="carte-rdc-villes" />}>
        <ul className="grid gap-4 md:grid-cols-2">
          {RENDEZ_VOUS.map((item) => (
            <li
              key={item.title}
              className="relative min-w-0 rounded-lg border border-border bg-surface p-6"
            >
              <H3>{item.title}</H3>
              <p className="mt-2 text-sm leading-relaxed text-foreground/90">{item.text}</p>
              <p className="mt-3 text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">Public :</span> {item.audience}
              </p>
              {item.href && (
                <p className="mt-3 text-sm">
                  <Link href={item.href} className="focus-ring rounded font-semibold text-primary hover:underline">
                    Voir la page de l&apos;événement
                  </Link>
                </p>
              )}
            </li>
          ))}
        </ul>
      </Section>

      <Section id="evenements-passes" title="Événements passés">
        <Prose>
          <p>
            Comptes rendus, photos et résultats de chaque événement : sujets attribués, projets retenus, contrats
            annoncés.
          </p>
        </Prose>
        {past?.indisponible && (
          <ServiceUnavailable className="mt-6">Les archives des événements sont momentanément indisponibles.</ServiceUnavailable>
        )}
        {past && past.events.length + (programmedPast?.events.length ?? 0) > 0 && (
          <div className="mt-6">
            <EventList events={notProgrammed(past.events)} programmed={programmedPast?.events} order="desc" emptyText="" />
          </div>
        )}
        {!showArchives && (
          <CtaRow className="mt-8">
            <CtaLink href="/agenda?periode=passes#evenements-passes" variant="outline">
              Voir les archives
            </CtaLink>
          </CtaRow>
        )}
      </Section>

      <Section title="Organiser un événement avec nous" muted>
        <Prose>
          <p>
            Vous êtes une entreprise, une université ou une institution ? Accueillez une étape du Campus Tour, organisez
            une journée fournisseurs ou un atelier contenu local avec le Programme.
          </p>
        </Prose>
        <CtaRow className="mt-8">
          <CtaLink href={FORMS.partenariat}>Proposer un partenariat</CtaLink>
        </CtaRow>
      </Section>

      <Section id="sponsoring" title="Sponsoriser nos événements">
        <SponsoringContact />
      </Section>
    </>
  );
}
