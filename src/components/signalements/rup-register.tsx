"use client";

import { useId, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDateTime } from "@/lib/ecoute";
import { RUP_CATEGORY_LABELS, RUP_MODE_LABELS, RUP_ORIGIN_LABELS, RUP_STATUS_LABELS, type RupDetail, type RupRow } from "@/lib/signalements";
import {
  EMPTY_RUP_TREATMENT,
  isRupClosure,
  RUP_CLOSING_MIN_LENGTH,
  validateRupTreatment,
  type RupTreatment,
  type RupTreatmentErrors,
} from "@/lib/signalements-forms";
import { QueryState } from "@/components/admin-programme/kit";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FieldError, HelpText, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

/**
 * Registre de l'organe compétent (RUP) : chaque organe ne voit que ses signalements ; consultation journalisée
 * (qui, quand), sans contenu. Accusé de réception attendu sous 48 heures.
 *
 * Confidentialité : le cloisonnement est assuré par l'API et la garde des espaces. Côté interface, rien n'est gardé
 * en cache après fermeture (`gcTime: 0`), ni placé dans l'adresse ou le stockage du navigateur.
 */
export function RupRegister({ title, intro }: { title: string; intro: string }) {
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["rup-register", status],
    queryFn: async () => (await apiClient.get<RupRow[]>(`/signalements/registre${status ? `?status=${status}` : ""}`)).data ?? [],
    gcTime: 0,
  });
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{intro}</p>
      </header>
      <div className="max-w-xs">
        <Label htmlFor="rup-filter">Statut</Label>
        <Select id="rup-filter" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Tous</option>
          {Object.entries(RUP_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      <QueryState
        isLoading={query.isLoading}
        error={query.data ? null : query.error}
        onRetry={() => void query.refetch()}
        isEmpty={!query.data?.length}
        emptyTitle="Aucun signalement"
      >
        <Card>
          <CardContent className="divide-y divide-border pt-2 text-sm">
            {(query.data ?? []).map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={selected === r.id}
                className="focus-ring flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left"
                onClick={() => setSelected(r.id)}
              >
                <span>
                  <span className="font-medium text-primary">{r.trackingCode}</span> · {RUP_CATEGORY_LABELS[r.category]} · {RUP_MODE_LABELS[r.identityMode]} ·{" "}
                  {RUP_ORIGIN_LABELS[r.origin] ?? r.origin}
                  <span className="block text-xs text-muted-foreground">Reçu le {formatDateTime(r.createdAt)}</span>
                </span>
                <span className="flex flex-wrap gap-2">
                  {r.concernsMinor && <Badge tone="danger">Mineur concerné</Badge>}
                  {r.acknowledgementOverdue && <Badge tone="danger">Accusé de réception en retard (48 h)</Badge>}
                  <Badge tone={r.status === "CLOSED" ? "muted" : "primary"}>{RUP_STATUS_LABELS[r.status]}</Badge>
                </span>
              </button>
            ))}
          </CardContent>
        </Card>
      </QueryState>
      {/* `key` : la saisie d'un traitement ne passe jamais d'un signalement à un autre. */}
      {selected && <RupDetailCard key={selected} id={selected} />}
    </div>
  );
}

function RupDetailCard({ id }: { id: string }) {
  const query = useQuery({
    queryKey: ["rup-detail", id],
    queryFn: async () => (await apiClient.get<RupDetail>(`/signalements/registre/${id}`)).data!,
    gcTime: 0,
  });
  const [treating, setTreating] = useState(false);
  const r = query.data;
  if (!r) {
    return (
      <QueryState
        isLoading={query.isLoading}
        error={query.error}
        onRetry={() => void query.refetch()}
        isEmpty
        emptyTitle="Signalement indisponible"
        skeletonCount={2}
      >
        {null}
      </QueryState>
    );
  }
  const who = r.reporter.fullName ? `${r.reporter.fullName} (${r.reporter.email})` : r.reporter.pseudonym ? `Pseudonyme : ${r.reporter.pseudonym}` : "Anonyme";
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {r.trackingCode} · {RUP_CATEGORY_LABELS[r.category]}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p>
          <strong>Auteur :</strong> {who}
          {r.contact ? ` · contact : ${r.contact}` : ""}
        </p>
        <p className="whitespace-pre-line break-words rounded-lg bg-surface-muted p-3">{r.description}</p>
        <p className="text-muted-foreground">
          Accusé de réception attendu avant le {formatDateTime(r.acknowledgeDueAt)}
          {r.acknowledgedAt ? ` · envoyé le ${formatDateTime(r.acknowledgedAt)}` : ""}
        </p>
        {r.response && <p className="whitespace-pre-line break-words">Réponse à l&apos;auteur : {r.response}</p>}
        {r.notes.map((n) => (
          <p key={n.id} className="break-words text-muted-foreground">
            {formatDateTime(n.createdAt)} · {n.author} : {n.content}
          </p>
        ))}
        {r.status !== "CLOSED" && (
          <>
            <Button type="button" onClick={() => setTreating(true)}>
              Traiter le signalement
            </Button>
            <RupTreatmentModal report={r} open={treating} onClose={() => setTreating(false)} />
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Traitement en modale ; la clôture, définitive, passe par un écran de confirmation dans la même boîte. */
function RupTreatmentModal({ report, open, onClose }: { report: RupDetail; open: boolean; onClose: () => void }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const formId = useId();
  const [form, setForm] = useState<RupTreatment>(EMPTY_RUP_TREATMENT);
  const [errors, setErrors] = useState<RupTreatmentErrors>({});
  const [confirming, setConfirming] = useState(false);
  const save = useMutation({
    mutationFn: async () =>
      (await apiClient.post<RupDetail>(`/signalements/registre/${report.id}/traiter`, { ...form, status: form.status || undefined })).data,
    onSuccess: (data) => {
      queryClient.setQueryData(["rup-detail", report.id], data);
      setForm(EMPTY_RUP_TREATMENT);
      close();
      push({ title: "Traitement enregistré", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["rup-register"] });
    },
    onError: (error) => push({ title: "Traitement impossible", description: errorMessage(error), variant: "error" }),
  });
  const closure = isRupClosure(form.status);

  function close() {
    setConfirming(false);
    setErrors({});
    onClose();
  }

  function change(patch: Partial<RupTreatment>) {
    setForm((f) => ({ ...f, ...patch }));
    setErrors({});
  }

  function submit(event?: FormEvent) {
    event?.preventDefault();
    const found = validateRupTreatment(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (closure && !confirming) {
      setConfirming(true);
      return;
    }
    save.mutate();
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title={confirming ? "Confirmer la clôture" : `Traiter le signalement ${report.trackingCode}`}
      description={confirming ? report.trackingCode : "La réponse est visible de l'auteur avec son code de suivi ; la note reste interne."}
      locked={save.isPending}
      footer={
        confirming ? (
          <>
            <Button key="back" type="button" variant="ghost" autoFocus onClick={() => setConfirming(false)} disabled={save.isPending}>
              Revenir à la saisie
            </Button>
            <Button key="confirm" type="button" variant="danger" loading={save.isPending} onClick={() => submit()}>
              Clore définitivement
            </Button>
          </>
        ) : (
          <>
            <Button key="cancel" type="button" variant="ghost" onClick={close} disabled={save.isPending}>
              Annuler
            </Button>
            <Button key="save" type="submit" form={formId} loading={save.isPending}>
              {closure ? "Continuer" : "Enregistrer"}
            </Button>
          </>
        )
      }
    >
      {confirming && (
        <div className="space-y-3 text-sm">
          <p>Le signalement sera clos : plus aucun traitement ne pourra être enregistré ensuite.</p>
          <p className="whitespace-pre-line break-words rounded-lg bg-surface-muted p-3">Réponse à l&apos;auteur : {form.response}</p>
        </div>
      )}
      <form id={formId} onSubmit={submit} noValidate hidden={confirming}>
        <div className="space-y-4">
          <div>
            <Label htmlFor="rup-treat-status">Nouveau statut</Label>
            <Select id="rup-treat-status" value={form.status} onChange={(e) => change({ status: e.target.value })}>
              <option value="">Statut inchangé</option>
              <option value="ACKNOWLEDGED">Accusé de réception envoyé</option>
              <option value="IN_PROGRESS">En traitement</option>
              <option value="CLOSED">Clos (réponse motivée)</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="rup-treat-response">Réponse à l&apos;auteur</Label>
            <Textarea
              id="rup-treat-response"
              placeholder="Réponse à l'auteur (visible avec son code de suivi)"
              rows={3}
              value={form.response}
              aria-invalid={errors.response ? true : undefined}
              aria-describedby={errors.response ? "rup-treat-response-error" : undefined}
              onChange={(e) => change({ response: e.target.value })}
            />
            <FieldError id="rup-treat-response-error" message={errors.response} />
            {closure && <HelpText>Obligatoire pour clore : {RUP_CLOSING_MIN_LENGTH} caractères au moins.</HelpText>}
          </div>
          <div>
            <Label htmlFor="rup-treat-note">Note interne</Label>
            <Textarea id="rup-treat-note" placeholder="Note interne (chiffrée)" rows={2} value={form.note} onChange={(e) => change({ note: e.target.value })} />
          </div>
          <FieldError message={errors.form} />
        </div>
      </form>
    </Modal>
  );
}
