import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";
import { FormPage } from "@/components/public-forms/page-layout";
import { InvitationForm } from "@/components/public-forms/invitation-form";
import { serverApi, ServerApiNotFound } from "@/lib/server-api";

export const metadata: Metadata = {
  title: "Demander une invitation",
  description: "Tous les événements du Programme Génération Contenu Local se tiennent sur invitation : demandez la vôtre.",
};

interface InvitationEvent {
  id: string;
  name: string;
  type: string;
  location: string | null;
  city?: string;
  startDate: string | null;
  endDate: string | null;
  description: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatDate(value: string | null): string | null {
  if (!value) return null;
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeStyle: "short", timeZone: "Africa/Kinshasa" }).format(new Date(value));
}

async function loadEvent(id: string | undefined): Promise<InvitationEvent | "closed" | "unavailable"> {
  if (!id || !UUID.test(id)) return "closed";
  try {
    return await serverApi<InvitationEvent>(`/formulaires/evenements/${id}`);
  } catch (error) {
    return error instanceof ServerApiNotFound ? "closed" : "unavailable";
  }
}

export default async function DemandeInvitationPage({ searchParams }: { searchParams: Promise<{ evenement?: string }> }) {
  const { evenement } = await searchParams;
  const event = await loadEvent(evenement);
  const intro = (
    <p>
      Tous les événements du Programme se tiennent sur invitation. Vous pouvez demander une invitation pour l&apos;événement qui vous
      concerne : le Programme examine chaque demande selon le public visé et le nombre de places disponibles.
    </p>
  );

  if (typeof event === "string") {
    return (
      <FormPage title="Demander une invitation" intro={intro}>
        <div role="status" className="space-y-4 text-sm text-muted-foreground" data-testid="invitation-closed">
          <p className="font-medium text-foreground">
            {event === "closed"
              ? "Cet événement n'est pas ouvert aux demandes d'invitation : il est introuvable, passé ou annulé."
              : "Le détail de l'événement est momentanément indisponible. Réessayez dans un instant."}
          </p>
          <Link href="/agenda" className="font-medium text-primary hover:underline">
            Voir l&apos;agenda des événements
          </Link>
        </div>
      </FormPage>
    );
  }

  const place = [event.location, event.city].filter(Boolean).join(", ");
  return (
    <FormPage
      title="Demander une invitation"
      intro={intro}
      aside={
        <div className="rounded-lg border border-border bg-surface p-5" data-testid="invitation-event">
          <h2 className="font-display text-lg font-semibold text-foreground">{event.name}</h2>
          {formatDate(event.startDate) && (
            <p className="mt-3 flex gap-2">
              <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-primary-500" aria-hidden />
              <span>{formatDate(event.startDate)}</span>
            </p>
          )}
          {place && (
            <p className="mt-2 flex gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
              <span>{place}</span>
            </p>
          )}
          {event.description && <p className="mt-3 whitespace-pre-line">{event.description}</p>}
        </div>
      }
    >
      <InvitationForm eventId={event.id} defaultOpen />
    </FormPage>
  );
}
