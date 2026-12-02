"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate, formatDateTime } from "@/lib/ecoute";
import { COLLEGE_DOC_LABELS, EXPENSE_STATUS_LABELS, MANDATE_STATUS_LABELS, type CollegeDocument, type CollegeMeeting, type ParrainMandate } from "@/lib/parrains";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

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

/**
 * Collège des Parrains institutionnels : comptes ouverts uniquement par l'équipe du Programme après la désignation
 * par le Conseil d'administration ; documents du Collège ; notes de frais ; fin de mandat (lecture seule, archivage).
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
  const [invite, setInvite] = useState(EMPTY_INVITE);
  const [meeting, setMeeting] = useState({ title: "", startsAt: "", location: "" });
  const [doc, setDoc] = useState({ kind: "AGENDA", title: "", meetingId: "" });
  const [file, setFile] = useState<File | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);

  const inviteMutation = useMutation({
    mutationFn: () => apiClient.post("/admin/parrains", { ...invite, fronts: invite.fronts.split(",").map((f) => f.trim()).filter(Boolean) }),
    onSuccess: () => {
      setInvite(EMPTY_INVITE);
      setInviteOpen(false);
      push({ title: "Invitation envoyée", description: "Le parrain a reçu son lien personnel (30 jours).", variant: "success" });
      refresh();
    },
    onError,
  });
  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => apiClient.post(`/admin/parrains/${id}/statut`, { status }),
    onSuccess: refresh,
    onError,
  });
  const meetingMutation = useMutation({
    mutationFn: () => apiClient.post("/admin/parrains/college/reunions", { ...meeting, startsAt: new Date(meeting.startsAt).toISOString() }),
    onSuccess: () => {
      setMeeting({ title: "", startsAt: "", location: "" });
      setMeetingOpen(false);
      refresh();
    },
    onError,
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
      setDoc({ kind: "AGENDA", title: "", meetingId: "" });
      setFile(null);
      setDocOpen(false);
      refresh();
    },
    onError,
  });
  const expenseMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => apiClient.post(`/admin/parrains/frais/${id}/decision`, { status }),
    onSuccess: refresh,
    onError,
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-2xl font-bold">Collège des Parrains institutionnels</h1>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => setInviteOpen(true)}>
            Inviter un parrain
          </Button>
          <Button type="button" variant="outline" onClick={() => setMeetingOpen(true)}>
            Programmer une réunion
          </Button>
          <Button type="button" variant="outline" onClick={() => setDocOpen(true)}>
            Publier un document
          </Button>
        </div>
      </div>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Inviter un parrain désigné par le Conseil d'administration"
        size="lg"
        locked={inviteMutation.isPending}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setInviteOpen(false)} disabled={inviteMutation.isPending}>
              Annuler
            </Button>
            <Button type="submit" form="parrain-invite-form" loading={inviteMutation.isPending}>
              Envoyer l&apos;invitation
            </Button>
          </>
        }
      >
        <form
          id="parrain-invite-form"
          className="grid gap-3 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            inviteMutation.mutate();
          }}
        >
          {(
            [
              ["title", "Titre", "text"],
              ["fullName", "Nom", "text"],
              ["email", "Adresse e-mail", "email"],
              ["designationDate", "Date de désignation (CA)", "date"],
              ["startDate", "Début du mandat", "date"],
              ["endDate", "Fin du mandat", "date"],
            ] as const
          ).map(([key, label, type]) => (
            <div key={key}>
              <Label htmlFor={`parrain-${key}`}>{label}</Label>
              <Input id={`parrain-${key}`} type={type} required value={invite[key]} onChange={(e) => setInvite({ ...invite, [key]: e.target.value })} />
            </div>
          ))}
          <div className="sm:col-span-3">
            <Label htmlFor="parrain-fronts">Fronts d&apos;engagement (séparés par des virgules)</Label>
            <Input id="parrain-fronts" value={invite.fronts} onChange={(e) => setInvite({ ...invite, fronts: e.target.value })} />
          </div>
        </form>
      </Modal>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Parrains et mandats</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {!mandates.data ? (
            <Spinner />
          ) : (
            mandates.data.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-medium">
                    {m.title} {m.fullName} · {m.email}
                  </p>
                  <p className="text-muted-foreground">
                    {formatDate(m.startDate)} → {formatDate(m.endDate)} · invitation : {m.invitationStatus ?? "-"} · {m.declarationsCount} déclaration(s) ·{" "}
                    {m.engagementReportsCount} compte(s) rendu(s) · {m.expensesPending} note(s) de frais en attente
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={m.status === "ACTIVE" ? "success" : "warning"}>{MANDATE_STATUS_LABELS[m.status]}</Badge>
                  <Select aria-label="Statut du mandat" value={m.status} onChange={(e) => statusMutation.mutate({ id: m.id, status: e.target.value })} className="h-8 text-xs">
                    {Object.entries(MANDATE_STATUS_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">Réunions du Collège</CardTitle>
            <Button type="button" size="sm" variant="outline" onClick={() => setMeetingOpen(true)}>
              Programmer
            </Button>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {(college.data?.meetings ?? []).map((x) => (
              <p key={x.id}>
                {formatDateTime(x.startsAt)} · {x.title}
              </p>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">Documents du Collège</CardTitle>
            <Button type="button" size="sm" variant="outline" onClick={() => setDocOpen(true)}>
              Publier
            </Button>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {(college.data?.documents ?? []).map((d) => (
              <p key={d.id}>
                {COLLEGE_DOC_LABELS[d.kind]} · {d.title} · {formatDate(d.publishedAt)}
              </p>
            ))}
          </CardContent>
        </Card>
      </div>

      <Modal
        open={meetingOpen}
        onClose={() => setMeetingOpen(false)}
        title="Programmer une réunion du Collège"
        locked={meetingMutation.isPending}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setMeetingOpen(false)} disabled={meetingMutation.isPending}>
              Annuler
            </Button>
            <Button
              type="button"
              loading={meetingMutation.isPending}
              disabled={!meeting.title || !meeting.startsAt || !meeting.location}
              onClick={() => meetingMutation.mutate()}
            >
              Programmer
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <Input aria-label="Titre de la réunion" placeholder="Titre" value={meeting.title} onChange={(e) => setMeeting({ ...meeting, title: e.target.value })} />
          <Input aria-label="Date et heure" type="datetime-local" value={meeting.startsAt} onChange={(e) => setMeeting({ ...meeting, startsAt: e.target.value })} />
          <Input aria-label="Lieu" placeholder="Lieu" value={meeting.location} onChange={(e) => setMeeting({ ...meeting, location: e.target.value })} />
        </div>
      </Modal>

      <Modal
        open={docOpen}
        onClose={() => setDocOpen(false)}
        title="Publier un document du Collège"
        locked={docMutation.isPending}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setDocOpen(false)} disabled={docMutation.isPending}>
              Annuler
            </Button>
            <Button type="button" loading={docMutation.isPending} disabled={!doc.title || !file} onClick={() => docMutation.mutate()}>
              Publier
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <Select aria-label="Type de document" value={doc.kind} onChange={(e) => setDoc({ ...doc, kind: e.target.value })}>
            {Object.entries(COLLEGE_DOC_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Input aria-label="Titre du document" placeholder="Titre" value={doc.title} onChange={(e) => setDoc({ ...doc, title: e.target.value })} />
          <Select aria-label="Réunion" value={doc.meetingId} onChange={(e) => setDoc({ ...doc, meetingId: e.target.value })}>
            <option value="">Sans réunion</option>
            {(college.data?.meetings ?? []).map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
          </Select>
          <input aria-label="Fichier" type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
      </Modal>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Notes de frais</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {(expenses.data ?? []).map((x) => (
            <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {x.parrain} · {formatDate(x.spentOn)} · {x.nature} · {x.amount} {x.currency}
              </span>
              <Select aria-label="Décision" value={x.status} onChange={(e) => expenseMutation.mutate({ id: x.id, status: e.target.value })} className="h-8 text-xs">
                {Object.entries(EXPENSE_STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value} disabled={value === "SUBMITTED"}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
