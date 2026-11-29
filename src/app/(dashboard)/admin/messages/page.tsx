"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { AUDIENCE_LABELS, MESSAGE_STATUS_LABELS, SUBJECTS, SUBJECT_LABELS } from "@/lib/public-forms";
import { AdminHeading, formatDateTime, query, StatusBadge } from "@/components/public-forms/admin-kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

interface ContactMessage {
  id: string;
  reference: string;
  audience: string;
  subject: string;
  fullName: string;
  organization: string;
  function: string;
  email: string;
  phone: string;
  message: string;
  status: string;
  routedTo: string;
  assignedToId: string | null;
  assignedToName: string | null;
  adminNotes: string;
  closedAt: string | null;
  anonymizedAt: string | null;
  createdAt: string;
}

interface Assignable {
  id: string;
  fullName: string;
  email: string;
}

export default function AdminMessagesPage() {
  // useSearchParams exige une frontiere Suspense (rendu statique de Next.js).
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <MessagesView />
    </Suspense>
  );
}

function MessagesView() {
  const params = useSearchParams();
  const [subject, setSubject] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(params.get("id"));

  const { data: messages, isLoading } = useQuery({
    queryKey: ["admin", "messages", subject, status, search],
    queryFn: async () =>
      (await apiClient.get<ContactMessage[]>(`/admin/messages${query({ subject, status, q: search.trim() })}`)).data ?? [],
  });

  return (
    <div className="min-w-0 space-y-6">
      <AdminHeading title="Messages de contact">
        Messages reçus par le formulaire « Écrivez-nous ». Chaque message est routé vers l&apos;adresse interne de son objet (table de
        routage) ; l&apos;expéditeur a reçu un accusé de réception annonçant une réponse sous 5 jours ouvrables.
      </AdminHeading>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
          <div className="min-w-0">
            <Label htmlFor="messages-subject">Objet</Label>
            <Select id="messages-subject" value={subject} onChange={(e) => setSubject(e.target.value)}>
              <option value="">Tous les objets</option>
              {SUBJECTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="messages-status">Statut</Label>
            <Select id="messages-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tous les statuts</option>
              {Object.entries(MESSAGE_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="messages-search">Recherche</Label>
            <Input id="messages-search" placeholder="Nom, courriel, référence" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="min-w-0 space-y-3" data-testid="messages-list">
          {isLoading && <Skeleton className="h-24" />}
          {!isLoading && (messages ?? []).length === 0 && (
            <EmptyState title="Aucun message" description="Aucun message ne correspond aux filtres." />
          )}
          {(messages ?? []).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedId(m.id)}
              aria-pressed={selectedId === m.id}
              className="focus-ring block w-full min-w-0 rounded-2xl border border-border bg-surface p-4 text-left hover:bg-surface-muted/60 aria-pressed:border-primary"
            >
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={m.status} labels={MESSAGE_STATUS_LABELS} />
                <span className="font-mono text-xs text-muted-foreground">{m.reference}</span>
                <span className="text-xs text-muted-foreground">{formatDateTime(m.createdAt)}</span>
              </div>
              <p className="mt-2 truncate font-medium text-foreground">{m.anonymizedAt ? "Message anonymisé" : m.fullName}</p>
              <p className="truncate text-sm text-muted-foreground">{SUBJECT_LABELS[m.subject] ?? m.subject}</p>
            </button>
          ))}
        </div>
        <div className="min-w-0">{selectedId ? <MessageDetail id={selectedId} /> : <EmptyState title="Sélectionnez un message" />}</div>
      </div>
    </div>
  );
}

function MessageDetail({ id }: { id: string }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { data: message, isLoading } = useQuery({
    queryKey: ["admin", "message", id],
    queryFn: async () => (await apiClient.get<ContactMessage>(`/admin/messages/${id}`)).data!,
  });
  const { data: assignables } = useQuery({
    queryKey: ["admin", "messages", "attributaires"],
    queryFn: async () => (await apiClient.get<Assignable[]>("/admin/messages/attributaires")).data ?? [],
  });
  const [notes, setNotes] = useState("");
  const [routedTo, setRoutedTo] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (message) {
      setNotes(message.adminNotes);
      setRoutedTo(message.routedTo);
    }
  }, [message]);

  async function update(body: Record<string, unknown>, title: string) {
    setBusy(true);
    try {
      await apiClient.patch(`/admin/messages/${id}`, body);
      push({ title, variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["admin", "message", id] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "messages"] });
    } catch (error) {
      push({ title: "Modification impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !message) return <Skeleton className="h-64" />;
  const locked = Boolean(message.anonymizedAt);
  const rows: [string, string][] = [
    ["Vous êtes", AUDIENCE_LABELS[message.audience] ?? message.audience],
    ["Objet", SUBJECT_LABELS[message.subject] ?? message.subject],
    ["Nom et prénom", message.fullName],
    ["Institution ou entreprise", message.organization],
    ["Fonction", message.function],
    ["Courriel", message.email],
    ["Téléphone", message.phone],
    ["Reçu le", formatDateTime(message.createdAt)],
  ];

  return (
    <Card data-testid="message-detail">
      <CardContent className="space-y-5 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={message.status} labels={MESSAGE_STATUS_LABELS} />
          <span className="font-mono text-sm text-muted-foreground">{message.reference}</span>
        </div>
        {locked && (
          <p className="text-sm text-muted-foreground">Durée de conservation écoulée : les données personnelles ont été effacées.</p>
        )}
        <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0 break-words text-foreground">{value || "-"}</dd>
            </div>
          ))}
        </dl>
        <div>
          <p className="text-sm font-medium text-foreground">Message</p>
          <p className="mt-1 whitespace-pre-line break-words rounded-xl bg-surface-muted/60 p-3 text-sm text-foreground">
            {message.message || "-"}
          </p>
          {message.email && !locked && (
            <a
              href={`mailto:${message.email}?subject=${encodeURIComponent(`Votre message ${message.reference}`)}`}
              className="mt-2 inline-block text-sm font-medium text-primary hover:underline"
            >
              Répondre par courriel
            </a>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <Label htmlFor="message-assignee">Attribué à</Label>
            <Select
              id="message-assignee"
              disabled={locked || busy}
              value={message.assignedToId ?? ""}
              onChange={(e) => update({ assignedToId: e.target.value || null }, "Attribution enregistrée")}
            >
              <option value="">Personne</option>
              {(assignables ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="message-routed">Adresse de routage</Label>
            <div className="flex gap-2">
              <Input id="message-routed" type="email" disabled={locked} value={routedTo} onChange={(e) => setRoutedTo(e.target.value)} />
              <Button
                variant="outline"
                disabled={locked || busy || routedTo === message.routedTo}
                onClick={() => update({ routedTo }, "Routage modifié")}
              >
                OK
              </Button>
            </div>
          </div>
        </div>
        <div>
          <Label htmlFor="message-notes">Notes internes</Label>
          <Textarea id="message-notes" maxLength={5000} disabled={locked} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Button
            className="mt-2"
            variant="outline"
            size="sm"
            disabled={locked || busy || notes === message.adminNotes}
            onClick={() => update({ adminNotes: notes }, "Notes enregistrées")}
          >
            Enregistrer les notes
          </Button>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          {message.status !== "IN_PROGRESS" && (
            <Button
              variant="outline"
              disabled={locked || busy}
              onClick={() => update({ status: "IN_PROGRESS" }, "Message en cours de traitement")}
            >
              Marquer en cours
            </Button>
          )}
          {message.status !== "CLOSED" ? (
            <Button disabled={locked || busy} onClick={() => update({ status: "CLOSED" }, "Message clos")}>
              Clore le message
            </Button>
          ) : (
            <Button variant="outline" disabled={locked || busy} onClick={() => update({ status: "IN_PROGRESS" }, "Message rouvert")}>
              Rouvrir
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
