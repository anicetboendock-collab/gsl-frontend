"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, FilePlus2, UserPlus } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate, formatDateTime } from "@/lib/ecoute";
import {
  COLLEGE_DOC_LABELS,
  EXPENSE_STATUS_LABELS,
  MANDATE_STATUS_LABELS,
  type CollegeDocument,
  type CollegeMeeting,
  type ParrainMandate,
} from "@/lib/parrains";
import {
  PARRAIN_INVITATION_LABELS,
  hasErrors,
  parseFronts,
  statusInfo,
  validateCollegeDocument,
  validateMeeting,
  validateParrainIdentity,
  validateParrainMandate,
  type FieldErrors,
} from "@/lib/admin-programme";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";
import { ConfirmModal, Field, FormError, QueryState } from "@/components/admin-programme/kit";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

interface AdminMandate extends ParrainMandate {
  invitationStatus: string | null;
  declarationsCount: number;
  engagementReportsCount: number;
  expensesPending: number;
}
interface AdminExpense {
  id: string;
  parrain: string;
  spentOn: string;
  nature: string;
  amount: string;
  currency: string;
  status: string;
}

const EMPTY_INVITE = { title: "", fullName: "", email: "", designationDate: "", startDate: "", endDate: "", fronts: "" };
const EMPTY_MEETING = { title: "", startsAt: "", location: "" };
const EMPTY_DOC = { kind: "AGENDA", title: "", meetingId: "" };

const EXPENSE_TONES: Record<string, "warning" | "success" | "primary" | "danger"> = {
  SUBMITTED: "warning",
  APPROVED: "primary",
  REIMBURSED: "success",
  REJECTED: "danger",
};

/**
 * Collège des Parrains institutionnels : comptes ouverts uniquement par l'équipe du Programme après la désignation
 * par le Conseil d'administration ; documents du Collège ; notes de frais ; fin de mandat (lecture seule, archivage).
 * Tous les formulaires et décisions s'ouvrent en modale.
 */
export default function AdminParrainsPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["admin-parrains"] });
  const onError = (error: unknown) => push({ title: "Opération impossible", description: errorMessage(error), variant: "error" });
  const mandates = useQuery({ queryKey: ["admin-parrains", "list"], queryFn: async () => (await apiClient.get<AdminMandate[]>("/admin/parrains")).data ?? [] });
  const college = useQuery({
    queryKey: ["admin-parrains", "college"],
    queryFn: async () => (await apiClient.get<{ meetings: CollegeMeeting[]; documents: CollegeDocument[] }>("/admin/parrains/college")).data,
  });
  const expenses = useQuery({ queryKey: ["admin-parrains", "frais"], queryFn: async () => (await apiClient.get<AdminExpense[]>("/admin/parrains/frais")).data ?? [] });

  const [modal, setModal] = useState<null | "invite" | "meeting" | "document">(null);
  const [invite, setInvite] = useState(EMPTY_INVITE);
  const [meeting, setMeeting] = useState(EMPTY_MEETING);
  const [doc, setDoc] = useState(EMPTY_DOC);
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [statusTarget, setStatusTarget] = useState<{ mandate: AdminMandate; value: string } | null>(null);
  const [expenseTarget, setExpenseTarget] = useState<{ expense: AdminExpense; status: string } | null>(null);

  function openModal(kind: "invite" | "meeting" | "document") {
    setErrors({});
    setSubmitError(null);
    if (kind === "invite") setInvite(EMPTY_INVITE);
    if (kind === "meeting") setMeeting(EMPTY_MEETING);
    if (kind === "document") {
      setDoc(EMPTY_DOC);
      setFile(null);
    }
    setModal(kind);
  }

  const inviteMutation = useMutation({
    mutationFn: () => apiClient.post("/admin/parrains", { ...invite, fronts: parseFronts(invite.fronts) }),
    onSuccess: () => {
      setModal(null);
      push({
        title: COURRIEL_BRANCHE ? "Invitation envoyée" : "Invitation enregistrée",
        description: COURRIEL_BRANCHE ? "Le parrain a reçu son lien personnel (30 jours)." : "L'envoi de courriels n'est pas encore actif : le parrain ne reçoit pas son lien personnel.",
        variant: "success",
      });
      refresh();
    },
    onError: (error) => {
      setSubmitError(errorMessage(error));
      onError(error);
    },
  });
  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => apiClient.post(`/admin/parrains/${id}/statut`, { status }),
    onSuccess: () => {
      setStatusTarget(null);
      push({ title: "Statut du mandat mis à jour", variant: "success" });
      refresh();
    },
    onError,
  });
  const meetingMutation = useMutation({
    mutationFn: () => apiClient.post("/admin/parrains/college/reunions", { ...meeting, startsAt: new Date(meeting.startsAt).toISOString() }),
    onSuccess: () => {
      setModal(null);
      push({ title: "Réunion programmée", variant: "success" });
      refresh();
    },
    onError: (error) => {
      setSubmitError(errorMessage(error));
      onError(error);
    },
  });
  const docMutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("Choisissez le fichier à publier.");
      const data = new FormData();
      data.append("file", file);
      const documentId = (await apiClient.upload<{ id: string }>("/documents", data)).data!.id;
      return apiClient.post("/admin/parrains/college/documents", { ...doc, meetingId: doc.meetingId || undefined, documentId });
    },
    onSuccess: () => {
      setModal(null);
      push({ title: "Document publié", variant: "success" });
      refresh();
    },
    onError: (error) => {
      setSubmitError(errorMessage(error));
      onError(error);
    },
  });
  const expenseMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => apiClient.post(`/admin/parrains/frais/${id}/decision`, { status }),
    onSuccess: () => {
      setExpenseTarget(null);
      push({ title: "Décision enregistrée", variant: "success" });
      refresh();
    },
    onError,
  });

  const check = (found: FieldErrors) => {
    setErrors(found);
    return !hasErrors(found);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">Collège des Parrains institutionnels</h1>
        <Button onClick={() => openModal("invite")}>
          <UserPlus className="h-4 w-4" aria-hidden /> Inviter un parrain
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Parrains et mandats</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          <QueryState
            isLoading={mandates.isLoading}
            error={mandates.error}
            onRetry={() => void mandates.refetch()}
            isEmpty={(mandates.data ?? []).length === 0}
            emptyTitle="Aucun parrain"
            emptyDescription="Invitez le premier parrain désigné par le Conseil d'administration."
            skeletonCount={2}
          >
            {(mandates.data ?? []).map((m) => {
              const invitation = statusInfo(PARRAIN_INVITATION_LABELS, m.invitationStatus);
              return (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="font-medium">
                      {m.title} {m.fullName} · {m.email}
                    </p>
                    <p className="text-muted-foreground">
                      {formatDate(m.startDate)} → {formatDate(m.endDate)} · invitation : {invitation.label} · {m.declarationsCount} déclaration(s) ·{" "}
                      {m.engagementReportsCount} compte(s) rendu(s) · {m.expensesPending} note(s) de frais en attente
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={m.status === "ACTIVE" ? "success" : "warning"}>{MANDATE_STATUS_LABELS[m.status] ?? "Statut non reconnu"}</Badge>
                    <Button size="sm" variant="outline" onClick={() => setStatusTarget({ mandate: m, value: m.status })}>
                      Changer le statut
                    </Button>
                  </div>
                </div>
              );
            })}
          </QueryState>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">Réunions du Collège</CardTitle>
            <Button size="sm" onClick={() => openModal("meeting")}>
              <CalendarPlus className="h-4 w-4" aria-hidden /> Programmer une réunion
            </Button>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <QueryState
              isLoading={college.isLoading}
              error={college.error}
              onRetry={() => void college.refetch()}
              isEmpty={(college.data?.meetings ?? []).length === 0}
              emptyTitle="Aucune réunion programmée"
              skeletonCount={1}
            >
              {(college.data?.meetings ?? []).map((x) => (
                <p key={x.id}>
                  {formatDateTime(x.startsAt)} · {x.title} · {x.location}
                </p>
              ))}
            </QueryState>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">Documents du Collège</CardTitle>
            <Button size="sm" onClick={() => openModal("document")}>
              <FilePlus2 className="h-4 w-4" aria-hidden /> Publier un document
            </Button>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <QueryState
              isLoading={college.isLoading}
              error={college.error}
              onRetry={() => void college.refetch()}
              isEmpty={(college.data?.documents ?? []).length === 0}
              emptyTitle="Aucun document publié"
              skeletonCount={1}
            >
              {(college.data?.documents ?? []).map((d) => (
                <p key={d.id}>
                  {COLLEGE_DOC_LABELS[d.kind] ?? "Document"} · {d.title} · {formatDate(d.publishedAt)}
                </p>
              ))}
            </QueryState>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Notes de frais</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          <QueryState
            isLoading={expenses.isLoading}
            error={expenses.error}
            onRetry={() => void expenses.refetch()}
            isEmpty={(expenses.data ?? []).length === 0}
            emptyTitle="Aucune note de frais"
            emptyDescription="Les notes déposées par les parrains apparaissent ici pour décision."
            skeletonCount={1}
          >
            {(expenses.data ?? []).map((x) => (
              <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {x.parrain} · {formatDate(x.spentOn)} · {x.nature} · {x.amount} {x.currency}
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <Badge tone={EXPENSE_TONES[x.status] ?? "default"}>{EXPENSE_STATUS_LABELS[x.status] ?? "Statut non reconnu"}</Badge>
                  {Object.entries(EXPENSE_STATUS_LABELS)
                    .filter(([value]) => value !== "SUBMITTED" && value !== x.status)
                    .map(([value, label]) => (
                      <Button key={value} size="sm" variant="outline" onClick={() => setExpenseTarget({ expense: x, status: value })}>
                        {label}
                      </Button>
                    ))}
                </span>
              </div>
            ))}
          </QueryState>
        </CardContent>
      </Card>

      <MultiStepModal
        open={modal === "invite"}
        onClose={() => setModal(null)}
        title="Inviter un parrain désigné par le Conseil d'administration"
        submitLabel={COURRIEL_BRANCHE ? "Envoyer l'invitation" : "Enregistrer l'invitation"}
        submitting={inviteMutation.isPending}
        onSubmit={() => inviteMutation.mutateAsync().then(() => undefined, () => undefined)}
        steps={[
          {
            id: "identite",
            label: "Identité",
            validate: () => check(validateParrainIdentity(invite)),
            content: (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="parrain-title" label="Titre" error={errors.title}>
                  <Input id="parrain-title" required value={invite.title} onChange={(e) => setInvite({ ...invite, title: e.target.value })} />
                </Field>
                <Field id="parrain-fullName" label="Nom" error={errors.fullName}>
                  <Input id="parrain-fullName" required value={invite.fullName} onChange={(e) => setInvite({ ...invite, fullName: e.target.value })} />
                </Field>
                <Field id="parrain-email" label="Adresse e-mail" error={errors.email} className="min-w-0 sm:col-span-2">
                  <Input id="parrain-email" type="email" required value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} />
                </Field>
              </div>
            ),
          },
          {
            id: "mandat",
            label: "Mandat",
            validate: () => check(validateParrainMandate(invite)),
            content: (
              <div className="grid gap-3 sm:grid-cols-3">
                <Field id="parrain-designationDate" label="Date de désignation (CA)" error={errors.designationDate}>
                  <Input id="parrain-designationDate" type="date" required value={invite.designationDate} onChange={(e) => setInvite({ ...invite, designationDate: e.target.value })} />
                </Field>
                <Field id="parrain-startDate" label="Début du mandat" error={errors.startDate}>
                  <Input id="parrain-startDate" type="date" required value={invite.startDate} onChange={(e) => setInvite({ ...invite, startDate: e.target.value })} />
                </Field>
                <Field id="parrain-endDate" label="Fin du mandat" error={errors.endDate}>
                  <Input id="parrain-endDate" type="date" required value={invite.endDate} onChange={(e) => setInvite({ ...invite, endDate: e.target.value })} />
                </Field>
                <Field id="parrain-fronts" label="Fronts d'engagement (séparés par des virgules)" className="min-w-0 sm:col-span-3">
                  <Input id="parrain-fronts" value={invite.fronts} onChange={(e) => setInvite({ ...invite, fronts: e.target.value })} />
                </Field>
                <div className="sm:col-span-3">
                  <FormError message={submitError} />
                </div>
              </div>
            ),
          },
        ]}
      />

      <MultiStepModal
        open={modal === "meeting"}
        onClose={() => setModal(null)}
        title="Programmer une réunion du Collège"
        submitLabel="Programmer"
        submitting={meetingMutation.isPending}
        onSubmit={() => meetingMutation.mutateAsync().then(() => undefined, () => undefined)}
        steps={[
          {
            id: "reunion",
            label: "Réunion",
            validate: () => check(validateMeeting(meeting)),
            content: (
              <div className="space-y-3">
                <Field id="meeting-title" label="Titre de la réunion" error={errors.title}>
                  <Input id="meeting-title" value={meeting.title} onChange={(e) => setMeeting({ ...meeting, title: e.target.value })} />
                </Field>
                <Field id="meeting-startsAt" label="Date et heure" error={errors.startsAt}>
                  <Input id="meeting-startsAt" type="datetime-local" value={meeting.startsAt} onChange={(e) => setMeeting({ ...meeting, startsAt: e.target.value })} />
                </Field>
                <Field id="meeting-location" label="Lieu" error={errors.location}>
                  <Input id="meeting-location" value={meeting.location} onChange={(e) => setMeeting({ ...meeting, location: e.target.value })} />
                </Field>
                <FormError message={submitError} />
              </div>
            ),
          },
        ]}
      />

      <MultiStepModal
        open={modal === "document"}
        onClose={() => setModal(null)}
        title="Publier un document du Collège"
        submitLabel="Publier"
        submitting={docMutation.isPending}
        onSubmit={() => docMutation.mutateAsync().then(() => undefined, () => undefined)}
        steps={[
          {
            id: "document",
            label: "Document",
            validate: () => check(validateCollegeDocument(doc, file)),
            content: (
              <div className="space-y-3">
                <Field id="doc-kind" label="Type de document">
                  <Select id="doc-kind" value={doc.kind} onChange={(e) => setDoc({ ...doc, kind: e.target.value })}>
                    {Object.entries(COLLEGE_DOC_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field id="doc-title" label="Titre du document" error={errors.title}>
                  <Input id="doc-title" value={doc.title} onChange={(e) => setDoc({ ...doc, title: e.target.value })} />
                </Field>
                <Field id="doc-meeting" label="Réunion">
                  <Select id="doc-meeting" value={doc.meetingId} onChange={(e) => setDoc({ ...doc, meetingId: e.target.value })}>
                    <option value="">Sans réunion</option>
                    {(college.data?.meetings ?? []).map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.title}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field id="doc-file" label="Fichier (PDF)" error={errors.file}>
                  <input id="doc-file" type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
                </Field>
                <FormError message={submitError} />
              </div>
            ),
          },
        ]}
      />

      <Modal
        open={statusTarget !== null}
        onClose={() => setStatusTarget(null)}
        title="Statut du mandat"
        description={statusTarget ? `${statusTarget.mandate.title} ${statusTarget.mandate.fullName}` : undefined}
        size="sm"
        locked={statusMutation.isPending}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setStatusTarget(null)} disabled={statusMutation.isPending}>
              Annuler
            </Button>
            <Button
              type="button"
              loading={statusMutation.isPending}
              disabled={!statusTarget || statusTarget.value === statusTarget.mandate.status}
              onClick={() => statusTarget && statusMutation.mutate({ id: statusTarget.mandate.id, status: statusTarget.value })}
            >
              Enregistrer le statut
            </Button>
          </>
        }
      >
        <Field id="mandate-status" label="Statut du mandat" help="Fin de mandat : le parrain passe en lecture seule, puis en archivage.">
          <Select id="mandate-status" value={statusTarget?.value ?? ""} onChange={(e) => setStatusTarget((t) => (t ? { ...t, value: e.target.value } : t))}>
            {Object.entries(MANDATE_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
      </Modal>

      <ConfirmModal
        open={expenseTarget !== null}
        onClose={() => setExpenseTarget(null)}
        onConfirm={async () => {
          if (expenseTarget) await expenseMutation.mutateAsync({ id: expenseTarget.expense.id, status: expenseTarget.status }).catch(() => undefined);
        }}
        title={`Note de frais : ${expenseTarget ? (EXPENSE_STATUS_LABELS[expenseTarget.status] ?? "").toLowerCase() : ""} ?`}
        description={
          expenseTarget
            ? `${expenseTarget.expense.parrain} · ${expenseTarget.expense.nature} · ${expenseTarget.expense.amount} ${expenseTarget.expense.currency}`
            : ""
        }
        confirmLabel="Confirmer la décision"
        danger={expenseTarget?.status === "REJECTED"}
      />
    </div>
  );
}
