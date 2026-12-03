"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { ConfirmModal, Field, FormError, QueryState, AnnexError } from "@/components/admin-programme/kit";
import { hasErrors, validateCenter, type FieldErrors } from "@/lib/admin-programme";
import { useToast } from "@/components/ui/toast";
import { CenterStatusBadge, type ResearchCenter } from "@/components/supervision/research-center";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

interface AdminResearchCenter extends ResearchCenter {
  _count: { members: number; endorsements: number };
  pendingInvitations: { id: string; email: string; invitedName: string; expiresAt: string }[];
}

interface University {
  id: string;
  name: string;
}

const EMPTY_FORM = { name: "", acronym: "", universityId: "", city: "", province: "", responsibleName: "", responsibleEmail: "" };

export default function AdminCentresRecherchePage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [statusTarget, setStatusTarget] = useState<{ center: AdminResearchCenter; next: "ACTIVE" | "PENDING" } | null>(null);

  const centersQuery = useQuery({
    queryKey: ["admin", "centres-recherche", status],
    queryFn: async () =>
      (await apiClient.get<AdminResearchCenter[]>(`/admin/centres-recherche${status ? `?status=${status}` : ""}`)).data ?? [],
  });
  const universitiesQuery = useQuery({
    queryKey: ["universites"],
    queryFn: async () => (await apiClient.get<University[]>("/universites")).data ?? [],
  });
  const universities = universitiesQuery.data;

  const centers = centersQuery.data;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin", "centres-recherche"] });

  function openCreate() {
    setForm(EMPTY_FORM);
    setErrors({});
    setSubmitError(null);
    setCreateOpen(true);
  }

  async function create() {
    setCreating(true);
    setSubmitError(null);
    try {
      const responsible =
        form.responsibleEmail.trim() && form.responsibleName.trim()
          ? { responsible: { email: form.responsibleEmail.trim(), fullName: form.responsibleName.trim() } }
          : {};
      await apiClient.post("/admin/centres-recherche", {
        name: form.name.trim(),
        acronym: form.acronym.trim(),
        universityId: form.universityId || null,
        city: form.city.trim(),
        province: form.province.trim(),
        ...responsible,
      });
      push({ title: "Centre créé", description: "Il apparaît désormais dans la recherche des candidats.", variant: "success" });
      setForm(EMPTY_FORM);
      setCreateOpen(false);
      void refresh();
    } catch (error) {
      setSubmitError(errorMessage(error));
      push({ title: "Création impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setCreating(false);
    }
  }

  async function setCenterStatus(center: AdminResearchCenter, next: "ACTIVE" | "PENDING") {
    setBusyId(center.id);
    try {
      await apiClient.patch(`/admin/centres-recherche/${center.id}`, { status: next });
      push({ title: next === "ACTIVE" ? "Centre vérifié" : "Vérification retirée", variant: "success" });
      setStatusTarget(null);
      void refresh();
    } catch (error) {
      push({ title: "Action impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <Reveal>
        <h1 className="font-display text-2xl font-bold text-foreground">Centres de recherche</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Les candidats choisissent le centre qui accueille leur mémoire parmi les centres vérifiés. Un centre inscrit par
          invitation reste « à vérifier » : il répond déjà aux demandes reçues, mais n&apos;apparaît dans la recherche
          qu&apos;après votre vérification.
        </p>
      </Reveal>

      <div className="flex justify-end">
        <Button onClick={openCreate}>Ajouter un centre vérifié</Button>
      </div>

      <MultiStepModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Ajouter un centre vérifié"
        description={
          COURRIEL_BRANCHE
            ? "Le responsable indiqué est rattaché au centre s'il a déjà un compte ; sinon il reçoit une invitation par e-mail."
            : "Le responsable indiqué est rattaché au centre s'il a déjà un compte. Sinon, l'invitation ne lui parviendra pas : l'envoi de courriels n'est pas encore actif."
        }
        submitLabel="Créer le centre"
        submitting={creating}
        onSubmit={create}
        steps={[
          {
            id: "centre",
            label: "Centre",
            validate: () => {
              const found = validateCenter({ ...form, responsibleName: "", responsibleEmail: "" });
              setErrors(found);
              return !hasErrors(found);
            },
            content: (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="admin-center-name" label="Nom du centre" error={errors.name} className="min-w-0 sm:col-span-2">
                  <Input id="admin-center-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
                </Field>
                <Field id="admin-center-acronym" label="Sigle">
                  <Input id="admin-center-acronym" value={form.acronym} onChange={(e) => setForm((f) => ({ ...f, acronym: e.target.value }))} />
                </Field>
                <Field id="admin-center-university" label="Université">
                  <Select id="admin-center-university" value={form.universityId} onChange={(e) => setForm((f) => ({ ...f, universityId: e.target.value }))}>
                    <option value="">Aucune (centre indépendant)</option>
                    {(universities ?? []).map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </Select>
                  <AnnexError query={universitiesQuery} message="La liste des universités n'a pas pu être chargée." />
                </Field>
                <Field id="admin-center-city" label="Ville">
                  <Input id="admin-center-city" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
                </Field>
                <Field id="admin-center-province" label="Province">
                  <Input id="admin-center-province" value={form.province} onChange={(e) => setForm((f) => ({ ...f, province: e.target.value }))} />
                </Field>
              </div>
            ),
          },
          {
            id: "responsable",
            label: "Responsable",
            validate: () => {
              const found = validateCenter(form);
              setErrors(found);
              return !hasErrors(found);
            },
            content: (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="admin-center-responsible-name" label="Responsable (nom)" error={errors.responsibleName}>
                  <Input
                    id="admin-center-responsible-name"
                    value={form.responsibleName}
                    onChange={(e) => setForm((f) => ({ ...f, responsibleName: e.target.value }))}
                  />
                </Field>
                <Field
                  id="admin-center-responsible-email"
                  label="Responsable (e-mail)"
                  error={errors.responsibleEmail}
                  help="Facultatif : sans responsable, aucun membre ne peut répondre aux demandes."
                >
                  <Input
                    id="admin-center-responsible-email"
                    type="email"
                    value={form.responsibleEmail}
                    onChange={(e) => setForm((f) => ({ ...f, responsibleEmail: e.target.value }))}
                  />
                </Field>
                <div className="sm:col-span-2">
                  <FormError message={submitError} />
                </div>
              </div>
            ),
          },
        ]}
      />

      <ConfirmModal
        open={statusTarget !== null}
        onClose={() => setStatusTarget(null)}
        onConfirm={() => (statusTarget ? setCenterStatus(statusTarget.center, statusTarget.next) : undefined)}
        title={statusTarget?.next === "ACTIVE" ? "Vérifier ce centre ?" : "Retirer la vérification ?"}
        description={
          statusTarget
            ? statusTarget.next === "ACTIVE"
              ? `« ${statusTarget.center.name} » apparaîtra dans la recherche des candidats.`
              : `« ${statusTarget.center.name} » n'apparaîtra plus dans la recherche des candidats (il reste « à vérifier »).`
            : ""
        }
        confirmLabel={statusTarget?.next === "ACTIVE" ? "Vérifier le centre" : "Retirer la vérification"}
      />

      <div className="max-w-xs">
        <Label htmlFor="admin-center-status">Statut</Label>
        <Select id="admin-center-status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Tous</option>
          <option value="PENDING">À vérifier</option>
          <option value="ACTIVE">Vérifiés</option>
        </Select>
      </div>

      <QueryState
        isLoading={centersQuery.isLoading}
        error={centersQuery.error}
        onRetry={() => void centersQuery.refetch()}
        isEmpty={!centers || centers.length === 0}
        emptyTitle="Aucun centre"
        emptyDescription={status ? "Aucun centre ne correspond à ce statut." : "Ajoutez le premier centre avec le bouton ci-dessus."}
        skeletonCount={2}
      >
        <Card>
          <ul className="divide-y divide-border" data-testid="admin-research-centers">
            {(centers ?? []).map((center) => (
              <li key={center.id} className="min-w-0 space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words font-medium text-foreground">
                      {center.name} {center.acronym && <span className="text-muted-foreground">({center.acronym})</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {[center.university?.name, center.city, center.province].filter(Boolean).join(" · ") || "Coordonnées non renseignées"}
                      {` · ${center._count.members} membre${center._count.members > 1 ? "s" : ""} · ${center._count.endorsements} demande${
                        center._count.endorsements > 1 ? "s" : ""
                      } reçue${center._count.endorsements > 1 ? "s" : ""}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CenterStatusBadge status={center.status} />
                    {center.status === "PENDING" ? (
                      <Button size="sm" onClick={() => setStatusTarget({ center, next: "ACTIVE" })} loading={busyId === center.id}>
                        Vérifier
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => setStatusTarget({ center, next: "PENDING" })} loading={busyId === center.id}>
                        Retirer la vérification
                      </Button>
                    )}
                  </div>
                </div>
                {center.members.length > 0 && (
                  <ul className="space-y-0.5 text-xs text-muted-foreground">
                    {center.members.map((m) => (
                      <li key={m.id} className="break-words">
                        {m.fullName} · {m.roleLabel}
                        {m.email ? ` · ${m.email}` : ""}
                      </li>
                    ))}
                  </ul>
                )}
                {center.pendingInvitations.length > 0 && (
                  <p className="break-words text-xs text-muted-foreground">
                    Invitation en attente : {center.pendingInvitations.map((i) => `${i.invitedName} <${i.email}>`).join(", ")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </QueryState>
    </div>
  );
}
