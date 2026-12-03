import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { demandeInvitationHref } from "@/lib/public-links";
import { loadEvents } from "@/lib/events";
import {
  CAP_CONTENU_LOCAL_EVENT_TYPE,
  capContenuLocalAvec,
  capContenuLocalPresentation,
} from "@/lib/agenda-programme";
import { CtaLink, CtaRow, PageHero, Prose, Section } from "@/components/public/ui";
import { EventFacts } from "@/components/public/event-page";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";

/**
 * Page de Cap Contenu Local 2027 (note GCL-SITE-2026-11-TRA, section 6.0) : adresse stable.
 *
 * Noms de l'ARSP et de l'ARMP : affichés seulement après leur accord (interrupteurs `PARTENAIRES_CONFIRMES`,
 * lib/agenda-programme.ts) ; sans accord, le texte 6.0 s'arrête à « réunit décideurs publics et entreprises ».
 * Inscriptions : fermées par défaut ; elles s'ouvrent quand la Coordination Générale fait publier dans
 * l'administration un événement de rendez-vous « Cap Contenu Local » (bouton « S'inscrire » vers le formulaire
 * d'invitation de cet événement). Aucun budget, aucun TDR.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Cap Contenu Local 2027",
  description:
    "Mardi 29 décembre 2026, à Kinshasa : une journée pour savoir ce que la loi sur le contenu local change, pour qui, et à partir de quand. Participation gratuite, sur inscription.",
  path: "/agenda/cap-contenu-local-2027",
});

/** Événement « Cap Contenu Local » publié et à venir dans l'administration : son existence ouvre les inscriptions. */
async function openRegistrationEventId(): Promise<{ eventId: string | null; indisponible?: boolean }> {
  const { events, indisponible } = await loadEvents({ periode: "a-venir" });
  return { eventId: events.find((e) => e.type === CAP_CONTENU_LOCAL_EVENT_TYPE)?.id ?? null, indisponible };
}

export default async function CapContenuLocalPage() {
  const { eventId, indisponible } = await openRegistrationEventId();
  const avec = capContenuLocalAvec();
  return (
    <>
      <PageHero
        eyebrow="Agenda des événements"
        title="Cap Contenu Local 2027"
        lead={`« De la loi à la pratique : ce qui change pour les entreprises et les acheteurs publics »${avec ? `, ${avec}` : ""}.`}
        intro={<p>{capContenuLocalPresentation()}</p>}
      >
        <EventFacts
          facts={[
            { kind: "date", label: "Date", value: "Mardi 29 décembre 2026" },
            { kind: "heure", label: "Heure", value: "De 8 h 30 à 17 h 00" },
            { kind: "lieu", label: "Lieu", value: "Kinshasa (salle à préciser)" },
            { kind: "public", label: "Public", value: "Décideurs publics et entreprises" },
          ]}
        />
      </PageHero>

      <Section id="inscription" title="Inscription">
        {indisponible ? (
          <ServiceUnavailable>L&apos;état des inscriptions est momentanément indisponible.</ServiceUnavailable>
        ) : eventId ? (
          <>
            <Prose>
              <p>Les inscriptions sont ouvertes. La participation est gratuite.</p>
            </Prose>
            <CtaRow className="mt-8">
              <CtaLink href={demandeInvitationHref(eventId)} arrow>
                S&apos;inscrire
              </CtaLink>
            </CtaRow>
          </>
        ) : (
          <Prose>
            <p data-inscription="fermee">
              Les inscriptions ne sont pas encore ouvertes. Leur ouverture sera annoncée sur cette page. La participation
              sera gratuite.
            </p>
          </Prose>
        )}
        <CtaRow className="mt-8">
          <CtaLink href="/agenda" variant="outline">
            Agenda des événements
          </CtaLink>
        </CtaRow>
      </Section>
    </>
  );
}
