"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { EVENT_TYPE_LABELS, AUDIENCE_LABELS } from "@/lib/event-labels";
import type { EventAudience } from "@/lib/server-api";
import { useToast } from "@/components/ui/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HelpText, Input, Select, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { Field, FormError, QueryState } from "@/components/admin-programme/kit";
import { hasErrors, validateEventStep, type FieldErrors } from "@/lib/admin-programme";

/**
 * Administration de l'agenda des evenements (fiche B10) : creation, modification, publication.
 * Regles : un evenement n'est publie que s'il a une date confirmee ; seuls les intervenants
 * marques « confirmes » apparaissent sur le site ; aucun chiffre de participation n'est saisi.
 */
interface AdminEvent {
  id: string;
  name: string;
  type: string;
  location: string | null;
  city: string;
  startDate: string | null;
  endDate: string | null;
  description: string | null;
  programme: string;
  audiences: EventAudience[];
  audienceLabel: string;
  speakers: { name: string; role?: string; confirmed?: boolean }[];
  report: string;
  status: "PLANNED" | "ONGOING" | "COMPLETED" | "CANCELLED";
  isPublished: boolean;
}

interface FormState {
  name: string;
  type: string;
  location: string;
  city: string;
  start: string;
  end: string;
  description: string;
  programme: string;
  audiences: EventAudience[];
  audienceLabel: string;
  speakers: { name: string; role: string; confirmed: boolean }[];
  report: string;
  status: AdminEvent["status"];
  isPublished: boolean;
}

const EMPTY_FORM: FormState = {
  name: "",
  type: "CAMPUS_TOUR",
  location: "",
  city: "",
  start: "",
  end: "",
  description: "",
  programme: "",
  audiences: [],
  audienceLabel: "",
  speakers: [],
  report: "",
  status: "PLANNED",
  isPublished: false,
};

const STATUS_LABELS: Record<AdminEvent["status"], string> = {
  PLANNED: "Prévu",
  ONGOING: "En cours",
  COMPLETED: "Terminé",
  CANCELLED: "Annulé",
};

const TIME_ZONE = "Africa/Kinshasa";

/** Date ISO -> valeur d'un champ datetime-local, a l'heure de Kinshasa. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("sv-SE", { timeZone: TIME_ZONE }).slice(0, 16).replace(" ", "T");
}

/** Champ datetime-local saisi a l'heure de Kinshasa (UTC+1) -> date ISO. */
function fromLocalInput(value: string): string | null {
  return value ? `${value}:00+01:00` : null;
}

function formatDate(iso: string | null): string {
  if (!iso) return "Date à confirmer";
  return new Date(iso).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: TIME_ZONE });
}

export default function AdminEvenementsPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const queryKey = ["admin", "evenements"] as const;
  const eventsQuery = useQuery({
    queryKey,
    queryFn: async () => (await apiClient.get<AdminEvent[]>("/admin/evenements")).data ?? [],
  });
  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const events = eventsQuery.data;

  function startCreate() {
    setErrors({});
    setSubmitError(null);
    setForm(EMPTY_FORM);
    setEditingId("new");
  }

  function startEdit(event: AdminEvent) {
    setErrors({});
    setSubmitError(null);
    setForm({
      name: event.name,
      type: event.type,
      location: event.location ?? "",
      city: event.city,
      start: toLocalInput(event.startDate),
      end: toLocalInput(event.endDate),
      description: event.description ?? "",
      programme: event.programme,
      audiences: event.audiences,
      audienceLabel: event.audienceLabel,
      speakers: event.speakers.map((s) => ({ name: s.name, role: s.role ?? "", confirmed: !!s.confirmed })),
      report: event.report,
      status: event.status,
      isPublished: event.isPublished,
    });
    setEditingId(event.id);
  }

  async function onSubmit() {
    setSaving(true);
    setSubmitError(null);
    const payload = {
      name: form.name.trim(),
      type: form.type,
      location: form.location.trim() || null,
      city: form.city.trim(),
      startDate: fromLocalInput(form.start),
      endDate: fromLocalInput(form.end),
      description: form.description.trim() || null,
      programme: form.programme.trim(),
      audiences: form.audiences,
      audienceLabel: form.audienceLabel.trim(),
      speakers: form.speakers.filter((s) => s.name.trim().length >= 2).map((s) => ({ ...s, name: s.name.trim(), role: s.role.trim() })),
      report: form.report.trim(),
      status: form.status,
      isPublished: form.isPublished,
    };
    try {
      if (editingId === "new") await apiClient.post("/admin/evenements", payload);
      else await apiClient.patch(`/admin/evenements/${editingId}`, payload);
      push({ title: editingId === "new" ? "Événement créé" : "Événement mis à jour", variant: "success" });
      setEditingId(null);
      await queryClient.invalidateQueries({ queryKey });
    } catch (error) {
      setSubmitError(errorMessage(error));
      push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  const set = (key: keyof FormState) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Agenda des événements</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Seuls les événements publiés et datés apparaissent sur la page publique{" "}
            <Link href="/agenda" target="_blank" className="text-primary hover:underline">
              /agenda
            </Link>
            . Un événement passé bascule automatiquement dans les archives.
          </p>
        </div>
        <Button onClick={startCreate} className="inline-flex items-center gap-2">
          <CalendarPlus className="h-4 w-4" />
          Nouvel événement
        </Button>
      </div>

      <MultiStepModal
        open={editingId !== null}
        onClose={() => setEditingId(null)}
        title={editingId === "new" ? "Nouvel événement" : "Modifier l'événement"}
        description="Aucun chiffre de participation et aucun intervenant non confirmé ne sont publiés."
        size="lg"
        submitLabel="Enregistrer"
        submitting={saving}
        onSubmit={onSubmit}
        steps={[
          {
            id: "general",
            label: "Informations générales",
            validate: () => {
              const found = validateEventStep("general", form);
              setErrors(found);
              return !hasErrors(found);
            },
            content: (
              <div className="grid gap-5 sm:grid-cols-2">
                <Field id="ev-name" label="Intitulé" error={errors.name} className="min-w-0 sm:col-span-2">
                  <Input id="ev-name" required minLength={3} maxLength={200} value={form.name} onChange={set("name")} />
                </Field>
                <Field id="ev-type" label="Rendez-vous">
                  <Select id="ev-type" value={form.type} onChange={set("type")}>
                    {Object.entries(EVENT_TYPE_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field id="ev-status" label="Statut">
                  <Select id="ev-status" value={form.status} onChange={set("status")}>
                    {Object.entries(STATUS_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field id="ev-start" label="Début (heure de Kinshasa)" help="Laissez vide tant que la date n'est pas confirmée.">
                  <Input id="ev-start" type="datetime-local" value={form.start} onChange={set("start")} />
                </Field>
                <Field id="ev-end" label="Fin (optionnel)" error={errors.end}>
                  <Input id="ev-end" type="datetime-local" value={form.end} onChange={set("end")} />
                </Field>
                <Field id="ev-city" label="Ville">
                  <Input id="ev-city" maxLength={120} value={form.city} onChange={set("city")} />
                </Field>
                <Field id="ev-location" label="Lieu">
                  <Input id="ev-location" maxLength={255} value={form.location} onChange={set("location")} />
                </Field>
              </div>
            ),
          },
          {
            id: "contenu",
            label: "Public et programme",
            content: (
              <div className="space-y-5">
                <fieldset>
                  <legend className="mb-1.5 text-sm font-medium">Publics visés (filtre de l&apos;agenda)</legend>
                  <div className="flex flex-wrap gap-4">
                    {(Object.keys(AUDIENCE_LABELS) as EventAudience[]).map((audience) => (
                      <label key={audience} className="inline-flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="focus-ring h-4 w-4 rounded border-border"
                          checked={form.audiences.includes(audience)}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              audiences: event.target.checked
                                ? [...current.audiences, audience]
                                : current.audiences.filter((a) => a !== audience),
                            }))
                          }
                        />
                        {AUDIENCE_LABELS[audience]}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <Field id="ev-audience-label" label="Public affiché">
                  <Input id="ev-audience-label" maxLength={200} placeholder="Ex. Sur invitation" value={form.audienceLabel} onChange={set("audienceLabel")} />
                </Field>
                <Field id="ev-description" label="Présentation">
                  <Textarea id="ev-description" rows={3} maxLength={5000} value={form.description} onChange={set("description")} />
                </Field>
                <Field id="ev-programme" label="Programme">
                  <Textarea id="ev-programme" rows={5} maxLength={10000} value={form.programme} onChange={set("programme")} />
                </Field>
              </div>
            ),
          },
          {
            id: "intervenants",
            label: "Intervenants",
            content: (
              <fieldset className="space-y-3">
                <legend className="text-sm font-medium">Intervenants</legend>
                {form.speakers.length === 0 && <p className="text-sm text-muted-foreground">Aucun intervenant pour le moment.</p>}
                {form.speakers.map((speaker, index) => (
                  <div key={index} className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-center">
                    <Input
                      aria-label={`Nom de l'intervenant ${index + 1}`}
                      placeholder="Nom"
                      value={speaker.name}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          speakers: current.speakers.map((s, i) => (i === index ? { ...s, name: event.target.value } : s)),
                        }))
                      }
                    />
                    <Input
                      aria-label={`Fonction de l'intervenant ${index + 1}`}
                      placeholder="Fonction"
                      value={speaker.role}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          speakers: current.speakers.map((s, i) => (i === index ? { ...s, role: event.target.value } : s)),
                        }))
                      }
                    />
                    <label className="inline-flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="focus-ring h-4 w-4 rounded border-border"
                        checked={speaker.confirmed}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            speakers: current.speakers.map((s, i) => (i === index ? { ...s, confirmed: event.target.checked } : s)),
                          }))
                        }
                      />
                      Confirmé
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Retirer l'intervenant ${index + 1}`}
                      onClick={() => setForm((current) => ({ ...current, speakers: current.speakers.filter((_, i) => i !== index) }))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="inline-flex items-center gap-1.5"
                  onClick={() => setForm((current) => ({ ...current, speakers: [...current.speakers, { name: "", role: "", confirmed: false }] }))}
                >
                  <Plus className="h-4 w-4" />
                  Ajouter un intervenant
                </Button>
                <HelpText>Seuls les intervenants cochés « Confirmé » sont publiés.</HelpText>
              </fieldset>
            ),
          },
          {
            id: "publication",
            label: "Publication",
            validate: () => {
              const found = validateEventStep("publication", form);
              setErrors(found);
              return !hasErrors(found);
            },
            content: (
              <div className="space-y-5">
                <Field id="ev-report" label="Compte rendu (publié une fois l'événement passé)">
                  <Textarea id="ev-report" rows={4} maxLength={10000} value={form.report} onChange={set("report")} />
                </Field>
                <div>
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="focus-ring mt-0.5 h-4 w-4 rounded border-border"
                      checked={form.isPublished}
                      onChange={(event) => setForm((current) => ({ ...current, isPublished: event.target.checked }))}
                    />
                    <span>
                      Publier dans l&apos;agenda public <span className="text-muted-foreground">(date de début obligatoire)</span>
                    </span>
                  </label>
                  {errors.isPublished && (
                    <p role="alert" className="mt-1 text-sm text-danger">
                      {errors.isPublished}
                    </p>
                  )}
                </div>
                <FormError message={submitError} />
              </div>
            ),
          },
        ]}
      />

      <QueryState
        isLoading={eventsQuery.isLoading}
        error={eventsQuery.error}
        onRetry={() => void eventsQuery.refetch()}
        isEmpty={!events || events.length === 0}
        emptyTitle="Aucun événement pour le moment"
        emptyDescription="Créez le premier rendez-vous avec le bouton « Nouvel événement »."
        skeletonCount={2}
      >
        <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
          {(events ?? []).map((event) => (
            <li key={event.id} className="flex min-w-0 flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-kicker">
                  {EVENT_TYPE_LABELS[event.type] ?? event.type}
                </p>
                <p className="break-words font-medium">{event.name}</p>
                <p className="text-sm text-muted-foreground">
                  {formatDate(event.startDate)}
                  {event.city ? ` · ${event.city}` : ""}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <Badge tone={event.isPublished && event.startDate ? "success" : "muted"}>
                    {event.isPublished && event.startDate ? "Publié" : "Non publié"}
                  </Badge>
                  <Badge tone={event.status === "CANCELLED" ? "danger" : "default"}>{STATUS_LABELS[event.status]}</Badge>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {event.isPublished && event.startDate && event.status !== "CANCELLED" && (
                  <Link
                    href={`/agenda/${event.id}`}
                    target="_blank"
                    className="focus-ring inline-flex items-center gap-1 rounded px-2 py-1 text-sm font-medium text-primary hover:underline"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Voir
                  </Link>
                )}
                <Button size="sm" variant="outline" className="inline-flex items-center gap-1.5" onClick={() => startEdit(event)}>
                  <Pencil className="h-4 w-4" />
                  Modifier
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </QueryState>
    </div>
  );
}
