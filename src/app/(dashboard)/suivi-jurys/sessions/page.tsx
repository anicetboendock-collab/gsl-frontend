"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CalendarPlus } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { KIND_LABELS, STATUS, type SessionDetail, type SessionItem, type SessionKind, type SessionMode, type SessionStatus } from "@/lib/juries";
import { hasErrors, validateSessionIdentity, validateSessionSchedule, type FieldErrors } from "@/lib/juries-forms";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";
import { Field, FormError, QueryState } from "@/components/admin-programme/kit";
import { SessionCalendar } from "@/components/juries/shared";

const BLANK = { kind: "JURY_SPECIAL" as SessionKind, title: "", scheduledAt: "", mode: "PRESENTIEL" as SessionMode, place: "", videoLink: "" };

/** Sessions de jury : planification (en modale) et calendrier filtrable. */
export default function SuiviJurysSessionsPage() {
  const id = useId();
  const router = useRouter();
  const { push } = useToast();
  const [filter, setFilter] = useState({ kind: "", status: "" });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(BLANK);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const list = useQuery({
    queryKey: ["suivi-jurys", "sessions", filter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filter.kind) params.set("kind", filter.kind);
      if (filter.status) params.set("status", filter.status);
      return (await apiClient.get<SessionItem[]>(`/suivi-jurys/sessions?${params}`)).data ?? [];
    },
  });

  // Le lien « Planifier une session » de la vue d'ensemble ouvre directement la modale (/suivi-jurys/sessions#nouvelle).
  useEffect(() => {
    if (window.location.hash === "#nouvelle") setOpen(true);
  }, []);

  function openModal() {
    setForm(BLANK);
    setErrors({});
    setError(null);
    setOpen(true);
  }

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const res = await apiClient.post<SessionDetail>("/suivi-jurys/sessions", { ...form, scheduledAt: new Date(form.scheduledAt).toISOString() });
      push({ variant: "success", title: "Session planifiée", description: "Composez le jury et inscrivez les dossiers." });
      setOpen(false);
      router.push(`/suivi-jurys/sessions/${res.data!.id}`);
    } catch (e) {
      setError(errorMessage(e));
      push({ variant: "error", title: "Planification impossible", description: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight">Sessions de jury</h1>
          <p className="text-sm text-muted-foreground">Planifiez une session, puis composez le jury et inscrivez les dossiers prêts.</p>
        </div>
        <Button className="shrink-0" onClick={openModal}>
          <CalendarPlus className="h-4 w-4" aria-hidden /> Planifier une session
        </Button>
      </div>
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <CardTitle>Calendrier</CardTitle>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="min-w-0">
              <Label htmlFor={`${id}-fkind`} className="sr-only">Type de jury</Label>
              <Select id={`${id}-fkind`} value={filter.kind} onChange={(e) => setFilter({ ...filter, kind: e.target.value })}>
                <option value="">Tous les jurys</option>
                {(Object.keys(KIND_LABELS) as SessionKind[]).map((k) => (
                  <option key={k} value={k}>{KIND_LABELS[k]}</option>
                ))}
              </Select>
            </div>
            <div className="min-w-0">
              <Label htmlFor={`${id}-fstatus`} className="sr-only">Statut</Label>
              <Select id={`${id}-fstatus`} value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })}>
                <option value="">Tous les statuts</option>
                {(Object.keys(STATUS) as SessionStatus[]).map((s) => (
                  <option key={s} value={s}>{STATUS[s].label}</option>
                ))}
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <QueryState
            isLoading={list.isLoading}
            error={list.error}
            onRetry={() => void list.refetch()}
            isEmpty={(list.data ?? []).length === 0}
            emptyTitle="Aucune session"
            emptyDescription={filter.kind || filter.status ? "Aucune session ne correspond à ces filtres." : "Planifiez la première session de jury."}
          >
            <SessionCalendar sessions={list.data ?? []} hrefBase="/suivi-jurys/sessions" />
          </QueryState>
        </CardContent>
      </Card>

      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title="Planifier une session"
        description="La session reprend la grille d'évaluation active de son type de jury."
        size="lg"
        submitLabel="Planifier"
        submitting={busy}
        onSubmit={create}
        steps={[
          {
            id: "identity",
            label: "Type et intitulé",
            validate: () => {
              const e = validateSessionIdentity(form);
              setErrors(e);
              return !hasErrors(e);
            },
            content: (
              <div className="space-y-4" data-testid="session-form">
                <Field id={`${id}-kind`} label="Type de jury">
                  <Select id={`${id}-kind`} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as SessionKind })}>
                    {(Object.keys(KIND_LABELS) as SessionKind[]).map((k) => (
                      <option key={k} value={k}>{KIND_LABELS[k]}</option>
                    ))}
                  </Select>
                </Field>
                <Field id={`${id}-title`} label="Intitulé" error={errors.title}>
                  <Input id={`${id}-title`} value={form.title} aria-invalid={Boolean(errors.title)} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </Field>
              </div>
            ),
          },
          {
            id: "schedule",
            label: "Date et lieu",
            validate: () => {
              const e = validateSessionSchedule({ ...form, endsAt: "" });
              setErrors(e);
              return !hasErrors(e);
            },
            content: (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id={`${id}-date`} label="Date et heure" error={errors.scheduledAt}>
                  <Input id={`${id}-date`} type="datetime-local" value={form.scheduledAt} aria-invalid={Boolean(errors.scheduledAt)} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} />
                </Field>
                <Field id={`${id}-mode`} label="Modalité">
                  <Select id={`${id}-mode`} value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value as SessionMode })}>
                    <option value="PRESENTIEL">Présentiel</option>
                    <option value="VISIO">Visioconférence</option>
                  </Select>
                </Field>
                {form.mode === "VISIO" ? (
                  <Field id={`${id}-link`} label="Lien de visioconférence" error={errors.videoLink} className="min-w-0 sm:col-span-2">
                    <Input id={`${id}-link`} type="url" placeholder="https://…" value={form.videoLink} aria-invalid={Boolean(errors.videoLink)} onChange={(e) => setForm({ ...form, videoLink: e.target.value })} />
                  </Field>
                ) : (
                  <Field id={`${id}-place`} label="Lieu" className="min-w-0 sm:col-span-2">
                    <Input id={`${id}-place`} value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} />
                  </Field>
                )}
                <div className="sm:col-span-2">
                  <FormError message={error} />
                </div>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
