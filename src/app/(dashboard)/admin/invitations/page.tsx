"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { INVITATION_STATUS_LABELS } from "@/lib/public-forms";
import { AdminHeading, formatDateTime, query, StatusBadge } from "@/components/public-forms/admin-kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { FormModal, MotifModal } from "@/components/admin/motif-modal";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

interface EventSummary {
  id: string;
  name: string;
  location: string | null;
  city: string;
  startDate: string | null;
  isOpen: boolean;
  requests: { pending: number; accepted: number; refused: number };
}

interface InvitationRequest {
  id: string;
  reference: string;
  eventId: string;
  eventName: string;
  fullName: string;
  institution: string;
  function: string;
  email: string;
  motive: string;
  status: string;
  decidedAt: string | null;
  invitationSentAt: string | null;
  anonymizedAt: string | null;
  createdAt: string;
}

export default function AdminInvitationsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <InvitationsView />
    </Suspense>
  );
}

function InvitationsView() {
  const params = useSearchParams();
  const [eventId, setEventId] = useState(params.get("evenement") ?? "");
  const [status, setStatus] = useState("PENDING");

  const { data: events, isLoading: loadingEvents, isError: eventsError } = useQuery({
    queryKey: ["admin", "invitations", "evenements"],
    queryFn: async () => (await apiClient.get<EventSummary[]>("/admin/invitations/evenements")).data ?? [],
  });
  const { data: requests, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "invitations", eventId, status],
    queryFn: async () => (await apiClient.get<InvitationRequest[]>(`/admin/invitations${query({ eventId, status })}`)).data ?? [],
  });

  return (
    <div className="min-w-0 space-y-6">
      <AdminHeading title="Demandes d'invitation">
        {COURRIEL_BRANCHE
          ? "Tous les événements se tiennent sur invitation. Accepter une demande envoie l'invitation nominative par courriel ; refuser envoie une réponse courtoise."
          : "Tous les événements se tiennent sur invitation. L'envoi de courriels n'est pas encore actif : la décision est enregistrée, mais ni l'invitation nominative ni la réponse ne parviennent au demandeur."}
      </AdminHeading>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="invitation-events">
        {loadingEvents && <Skeleton className="h-24" />}
        {eventsError && <EmptyState title="Événements indisponibles" description="La liste des événements n'a pas pu être chargée." />}
        {!loadingEvents && !eventsError && (events ?? []).length === 0 && (
          <EmptyState title="Aucun événement" description="Les événements sont créés depuis l'agenda." />
        )}
        {(events ?? []).map((event) => (
          <button
            key={event.id}
            type="button"
            onClick={() => setEventId((id) => (id === event.id ? "" : event.id))}
            aria-pressed={eventId === event.id}
            className="focus-ring min-w-0 rounded-2xl border border-border bg-surface p-4 text-left hover:bg-surface-muted/60 aria-pressed:border-primary"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={event.isOpen ? "success" : "muted"}>{event.isOpen ? "Ouvert" : "Fermé"}</Badge>
              {event.requests.pending > 0 && <Badge tone="warning">{event.requests.pending} en attente</Badge>}
            </div>
            <p className="mt-2 truncate font-medium text-foreground">{event.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {formatDateTime(event.startDate)}
              {[event.location, event.city].filter(Boolean).length ? ` · ${[event.location, event.city].filter(Boolean).join(", ")}` : ""}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {event.requests.accepted} acceptée(s) · {event.requests.refused} refusée(s)
            </p>
          </button>
        ))}
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2">
          <div className="min-w-0">
            <Label htmlFor="inv-event">Événement</Label>
            <Select id="inv-event" value={eventId} onChange={(e) => setEventId(e.target.value)}>
              <option value="">Tous les événements</option>
              {(events ?? []).map((event) => (
                <option key={event.id} value={event.id}>
                  {event.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="inv-status">Statut</Label>
            <Select id="inv-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tous les statuts</option>
              {Object.entries(INVITATION_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3" data-testid="invitation-requests">
        {isLoading && <Skeleton className="h-24" />}
        {isError && (
          <EmptyState
            title="Chargement impossible"
            description="Les demandes n'ont pas pu être récupérées."
            action={
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                Réessayer
              </Button>
            }
          />
        )}
        {!isLoading && !isError && (requests ?? []).length === 0 && (
          <EmptyState title="Aucune demande" description="Aucune demande ne correspond aux filtres." />
        )}
        {(requests ?? []).map((request) => (
          <RequestCard key={request.id} request={request} />
        ))}
      </div>
    </div>
  );
}

function RequestCard({ request }: { request: InvitationRequest }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<"accepter" | "refuser" | null>(null);

  async function decide(decision: "ACCEPTED" | "REFUSED"): Promise<void> {
    setBusy(true);
    try {
      await apiClient.post(`/admin/invitations/${request.id}/decision`, { decision });
      push({
        title: decision === "ACCEPTED" ? (COURRIEL_BRANCHE ? "Invitation envoyée" : "Demande acceptée") : "Demande refusée",
        description:
          decision === "ACCEPTED"
            ? COURRIEL_BRANCHE
              ? `L'invitation nominative part à ${request.email}.`
              : `L'envoi de courriels n'est pas encore actif : rien n'est reçu à ${request.email}.`
            : undefined,
        variant: "success",
      });
      void queryClient.invalidateQueries({ queryKey: ["admin", "invitations"] });
      setDialog(null);
    } catch (error) {
      push({ title: "Décision impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={request.status} labels={INVITATION_STATUS_LABELS} />
          <span className="font-mono text-xs text-muted-foreground">{request.reference}</span>
          <span className="text-xs text-muted-foreground">{formatDateTime(request.createdAt)}</span>
        </div>
        <div className="min-w-0">
          <p className="font-medium text-foreground">{request.anonymizedAt ? "Demande anonymisée" : request.fullName}</p>
          <p className="text-sm text-muted-foreground">
            {request.function}
            {request.institution ? `, ${request.institution}` : ""} · <span className="break-all">{request.email}</span>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">Événement : {request.eventName}</p>
          {request.motive && (
            <p className="mt-2 whitespace-pre-line break-words rounded-xl bg-surface-muted/60 p-3 text-sm">{request.motive}</p>
          )}
        </div>
        {request.status === "PENDING" && !request.anonymizedAt ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setDialog("accepter")} disabled={busy}>
              {COURRIEL_BRANCHE ? "Accepter et envoyer l'invitation" : "Accepter la demande"}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setDialog("refuser")} disabled={busy}>
              Refuser
            </Button>
          </div>
        ) : (
          request.decidedAt && <p className="text-xs text-muted-foreground">Décision du {formatDateTime(request.decidedAt)}</p>
        )}
      </CardContent>
      <FormModal
        open={dialog === "accepter"}
        onClose={() => setDialog(null)}
        title="Accepter la demande"
        description={`Demande ${request.reference}`}
        size="sm"
        submitLabel={COURRIEL_BRANCHE ? "Accepter et envoyer l'invitation" : "Confirmer l'acceptation"}
        onSubmit={() => decide("ACCEPTED")}
      >
        {COURRIEL_BRANCHE ? (
          <p className="text-sm text-foreground">
            L&apos;invitation nominative pour « {request.eventName} » part par courriel à{" "}
            <span className="break-all font-medium">{request.email}</span>. Cet envoi ne peut pas être annulé.
          </p>
        ) : (
          <p className="text-sm text-foreground">
            Vous acceptez la demande pour « {request.eventName} ». L&apos;envoi de courriels n&apos;est pas encore actif :
            l&apos;invitation nominative ne parvient pas à <span className="break-all font-medium">{request.email}</span>. La
            décision ne peut pas être annulée.
          </p>
        )}
      </FormModal>
      <MotifModal
        open={dialog === "refuser"}
        onClose={() => setDialog(null)}
        title="Refuser la demande"
        description={`Demande ${request.reference}. ${COURRIEL_BRANCHE ? "Une réponse courtoise est envoyée au demandeur" : "La réponse ne parvient pas au demandeur (courriel pas encore actif)"} ; la décision est définitive.`}
        confirmLabel="Refuser la demande"
        danger
        help="Au moins 10 caractères. L'API n'a pas de champ pour ce motif : il n'est pas transmis. Consignez-le dans votre suivi interne."
        onConfirm={() => decide("REFUSED")}
      />
    </Card>
  );
}
