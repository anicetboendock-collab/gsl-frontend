"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CalendarPlus } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { KIND_LABELS, STATUS, type SessionDetail, type SessionItem, type SessionKind, type SessionMode, type SessionStatus } from "@/lib/juries";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { SessionCalendar } from "@/components/juries/shared";

/** Sessions de jury : planification et calendrier filtrable. */
export default function SuiviJurysSessionsPage() {
  const id = useId();
  const router = useRouter();
  const { push } = useToast();
  const [filter, setFilter] = useState({ kind: "", status: "" });
  const [form, setForm] = useState({ kind: "JURY_SPECIAL" as SessionKind, title: "", scheduledAt: "", mode: "PRESENTIEL" as SessionMode, place: "", videoLink: "" });
  const [busy, setBusy] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const list = useQuery({
    queryKey: ["suivi-jurys", "sessions", filter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filter.kind) params.set("kind", filter.kind);
      if (filter.status) params.set("status", filter.status);
      return (await apiClient.get<SessionItem[]>(`/suivi-jurys/sessions?${params}`)).data ?? [];
    },
  });

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiClient.post<SessionDetail>("/suivi-jurys/sessions", { ...form, scheduledAt: new Date(form.scheduledAt).toISOString() });
      push({ variant: "success", title: "Session planifiée", description: "Composez le jury et inscrivez les dossiers." });
      setCreateOpen(false);
      router.push(`/suivi-jurys/sessions/${res.data!.id}`);
    } catch (error) {
      push({ variant: "error", title: "Planification impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Sessions de jury</h1>
          <p className="text-sm text-muted-foreground">Planifiez une session, puis composez le jury et inscrivez les dossiers prêts.</p>
        </div>
        <Button type="button" onClick={() => setCreateOpen(true)}>
          <CalendarPlus className="h-4 w-4" aria-hidden /> Planifier une session
        </Button>
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Planifier une session"
        description="La session reprend la grille d'évaluation active de son type de jury."
        size="lg"
        locked={busy}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={busy}>
              Annuler
            </Button>
            <Button type="submit" form="create-jury-session-form" loading={busy}>
              <CalendarPlus className="h-4 w-4" aria-hidden /> Planifier
            </Button>
          </>
        }
      >
        <form id="create-jury-session-form" onSubmit={create} className="grid gap-4 sm:grid-cols-2" data-testid="session-form">
          <div className="min-w-0">
            <Label htmlFor={`${id}-kind`}>Type de jury</Label>
            <Select id={`${id}-kind`} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as SessionKind })}>
              {(Object.keys(KIND_LABELS) as SessionKind[]).map((k) => (
                <option key={k} value={k}>{KIND_LABELS[k]}</option>
              ))}
            </Select>
          </div>
          <div className="min-w-0 sm:col-span-2">
            <Label htmlFor={`${id}-title`}>Intitulé</Label>
            <Input id={`${id}-title`} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </div>
          <div className="min-w-0">
            <Label htmlFor={`${id}-date`}>Date et heure</Label>
            <Input id={`${id}-date`} type="datetime-local" value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} required />
          </div>
          <div className="min-w-0">
            <Label htmlFor={`${id}-mode`}>Modalité</Label>
            <Select id={`${id}-mode`} value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value as SessionMode })}>
              <option value="PRESENTIEL">Présentiel</option>
              <option value="VISIO">Visioconférence</option>
            </Select>
          </div>
          {form.mode === "VISIO" ? (
            <div className="min-w-0">
              <Label htmlFor={`${id}-link`}>Lien de visioconférence</Label>
              <Input id={`${id}-link`} type="url" value={form.videoLink} onChange={(e) => setForm({ ...form, videoLink: e.target.value })} />
            </div>
          ) : (
            <div className="min-w-0">
              <Label htmlFor={`${id}-place`}>Lieu</Label>
              <Input id={`${id}-place`} value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} />
            </div>
          )}
        </form>
      </Modal>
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
          {list.isLoading ? <Skeleton className="h-40 w-full" /> : <SessionCalendar sessions={list.data ?? []} hrefBase="/suivi-jurys/sessions" />}
        </CardContent>
      </Card>
    </div>
  );
}
