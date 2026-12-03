import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { pageMetadata } from "@/lib/seo";
import { demandeInvitationHref } from "@/lib/public-links";
import { EVENT_TYPE_LABELS, formatEventDate, formatEventTime, loadEvent } from "@/lib/events";
import { AGENDA_PAGES, CAP_CONTENU_LOCAL_EVENT_TYPE } from "@/lib/agenda-programme";
import { CtaLink, CtaRow, H2, Prose, Section } from "@/components/public/ui";
import { InvitationForm } from "@/components/public-forms/invitation-form";
import { serverApi, ServerApiNotFound } from "@/lib/server-api";

/**
 * Fiche detaillee d'un evenement de l'agenda (note d'integration de la fiche B10) : date, heure,
 * lieu, programme, intervenants confirmes et bouton « Demander une invitation ». Aucun chiffre de
 * participation, aucun intervenant non confirme.
 */
interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const event = await loadEvent(id);
  if (!event) return { title: "Événement introuvable", robots: { index: false } };
  return pageMetadata({
    title: event.name,
    description: [formatEventDate(event), event.city, event.description].filter(Boolean).join(" · ").slice(0, 300),
    path: `/agenda/${event.id}`,
  });
}

/** Même lecture que la page du formulaire : l'API dit si l'événement accepte des demandes d'invitation. */
async function invitationState(id: string): Promise<"open" | "closed" | "unknown"> {
  try {
    await serverApi(`/formulaires/evenements/${encodeURIComponent(id)}`);
    return "open";
  } catch (error) {
    return error instanceof ServerApiNotFound ? "closed" : "unknown";
  }
}

function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n{2,}/)
        .filter((p) => p.trim())
        .map((p, i) => (
          <p key={i} className="whitespace-pre-line">
            {p}
          </p>
        ))}
    </>
  );
}

export default async function EventPage({ params }: Props) {
  const { id } = await params;
  const event = await loadEvent(id);
  if (!event) notFound();
  // Cap Contenu Local 2027 a sa page a adresse stable (QR codes) : l'evenement de l'administration n'y ouvre que les inscriptions.
  if (event.type === CAP_CONTENU_LOCAL_EVENT_TYPE) redirect(AGENDA_PAGES.capContenuLocal);
  const place = [event.location, event.city].filter(Boolean).join(", ");
  const invitation = event.isPast ? "closed" : await invitationState(event.id);

  return (
    <>
      <section className="border-b border-border bg-surface">
        <div className="container py-12 sm:py-16">
          <Link
            href={event.isPast ? "/agenda?periode=passes#evenements-passes" : "/agenda"}
            className="focus-ring inline-flex items-center gap-1.5 rounded text-sm font-medium text-muted-foreground hover:text-primary"
          >
            <ArrowLeft aria-hidden className="h-4 w-4" /> Agenda des événements
          </Link>
          <p className="mt-6 text-xs font-semibold uppercase tracking-wide text-kicker">
            {EVENT_TYPE_LABELS[event.type] ?? EVENT_TYPE_LABELS.AUTRE}
          </p>
          <h1 className="mt-2 max-w-3xl font-display text-display-md font-bold text-heading">
            {event.name}
          </h1>
          <dl className="mt-8 grid max-w-3xl gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-border p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Date</dt>
              <dd className="mt-1 font-medium">{formatEventDate(event)}</dd>
            </div>
            <div className="rounded-xl border border-border p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Heure</dt>
              <dd className="mt-1 font-medium">{formatEventTime(event)}</dd>
            </div>
            {place && (
              <div className="rounded-xl border border-border p-4">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Lieu</dt>
                <dd className="mt-1 font-medium">{place}</dd>
              </div>
            )}
            {event.audienceLabel && (
              <div className="rounded-xl border border-border p-4">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Public</dt>
                <dd className="mt-1 font-medium">{event.audienceLabel}</dd>
              </div>
            )}
          </dl>
          {event.description && (
            <Prose className="mt-8">
              <Paragraphs text={event.description} />
            </Prose>
          )}
          {!event.isPast && invitation === "open" && (
            <div className="mt-8">
              <InvitationForm eventId={event.id} eventName={event.name} label="Demander une invitation" hint={null} />
            </div>
          )}
          {!event.isPast && invitation === "closed" && (
            <p className="mt-8 max-w-3xl text-sm text-muted-foreground" data-testid="invitation-closed">
              Cet événement n&apos;est pas ouvert aux demandes d&apos;invitation.
            </p>
          )}
          {/* État inconnu : la page du formulaire revérifie et explique. */}
          {!event.isPast && invitation === "unknown" && (
            <CtaRow className="mt-8">
              <CtaLink href={demandeInvitationHref(event.id)} arrow>
                Demander une invitation
              </CtaLink>
            </CtaRow>
          )}
        </div>
      </section>

      {event.programme && (
        <Section title="Programme">
          <Prose>
            <Paragraphs text={event.programme} />
          </Prose>
        </Section>
      )}

      {event.speakers.length > 0 && (
        <Section title="Intervenants" muted>
          <ul className="grid max-w-4xl gap-3 sm:grid-cols-2">
            {event.speakers.map((speaker) => (
              <li key={`${speaker.name}-${speaker.role}`} className="rounded-xl border border-border bg-surface p-4">
                <p className="font-semibold">{speaker.name}</p>
                {speaker.role && <p className="mt-1 text-sm text-muted-foreground">{speaker.role}</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {event.isPast && event.report && (
        <Section>
          <H2>Compte rendu</H2>
          <Prose className="mt-6">
            <Paragraphs text={event.report} />
          </Prose>
        </Section>
      )}
    </>
  );
}
