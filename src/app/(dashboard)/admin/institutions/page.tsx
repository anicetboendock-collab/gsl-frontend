"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import { USER_STATUS_LABELS } from "@/lib/status-labels";
import { Reveal } from "@/components/motion/reveal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { ConfirmModal, Field, FormError, QueryState } from "@/components/admin-programme/kit";
import { hasErrors, validateInstitutionInvite, type FieldErrors } from "@/lib/admin-programme";
import { useToast } from "@/components/ui/toast";
import { INSTITUTION_TYPE_LABELS, InstitutionTypeControl } from "@/components/admin-v75/institution-type-control";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

/**
 * Comptes « Institutions » (dossier v3.1, Partie C) : ouverts uniquement par l'administration, sur
 * invitation nominative (decision de la direction du 25 octobre 2026). La personne de contact recoit un
 * lien d'inscription (role INSTITUTION impose, institution pre-remplie, 30 jours, usage unique).
 */

type InvitationStatus = "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";

interface InstitutionInvitation {
  id: string;
  email: string;
  invitedName: string;
  contactTitle: string | null;
  organizationName: string | null;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  status: InvitationStatus;
  invitedByName: string;
  acceptedBy: { id: string; fullName: string; email: string } | null;
  hasAccount: boolean;
}

interface InstitutionAccount {
  id: string;
  email: string;
  fullName: string;
  status: string;
  createdAt: string;
  lastLoginAt: string | null;
  organizationName: string | null;
  // Dossier v7.5 : autorite ou acheteur public, valide par l'Incubateur.
  institutionType?: string | null;
  institutionTypeValidatedAt?: string | null;
}

const STATUS_LABELS: Record<InvitationStatus, { label: string; tone: "warning" | "success" | "muted" | "danger" }> = {
  PENDING: { label: "En attente", tone: "warning" },
  ACCEPTED: { label: "Acceptée", tone: "success" },
  EXPIRED: { label: "Expirée", tone: "muted" },
  REVOKED: { label: "Révoquée", tone: "danger" },
};

const EMPTY_FORM = { organizationName: "", contactName: "", contactTitle: "", email: "", institutionType: "AUTORITE" };

export default function AdminInstitutionsPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY_FORM);
  const [status, setStatus] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<InstitutionInvitation | null>(null);

  const invitationsQuery = useQuery({
    queryKey: ["admin", "institutions", "invitations", status],
    queryFn: async () =>
      (await apiClient.get<InstitutionInvitation[]>(`/admin/institutions/invitations${status ? `?status=${status}` : ""}`)).data ?? [],
  });
  const accountsQuery = useQuery({
    queryKey: ["admin", "institutions", "comptes"],
    queryFn: async () => (await apiClient.get<InstitutionAccount[]>("/admin/institutions/comptes")).data ?? [],
  });

  const invitations = invitationsQuery.data;
  const accounts = accountsQuery.data;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin", "institutions"] });
  const set = (key: keyof typeof EMPTY_FORM) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  function openInvite() {
    setForm(EMPTY_FORM);
    setErrors({});
    setSubmitError(null);
    setInviteOpen(true);
  }

  async function invite() {
    setSubmitError(null);
    setCreating(true);
    try {
      const res = await apiClient.post<InstitutionInvitation>("/admin/institutions/invitations", {
        organizationName: form.organizationName.trim(),
        contactName: form.contactName.trim(),
        ...(form.contactTitle.trim() ? { contactTitle: form.contactTitle.trim() } : {}),
        email: form.email.trim(),
        institutionType: form.institutionType,
      });
      push({
        title: COURRIEL_BRANCHE ? "Invitation envoyée" : "Invitation enregistrée",
        description: res.data?.hasAccount
          ? "Un compte existe déjà à cette adresse : la personne se connecte puis accepte l'invitation."
          : COURRIEL_BRANCHE
            ? "La personne de contact a reçu son lien d'inscription (valable 30 jours)."
            : "L'envoi de courriels n'est pas encore actif : la personne de contact ne reçoit pas son lien d'inscription.",
        variant: "success",
      });
      setForm(EMPTY_FORM);
      setInviteOpen(false);
      void refresh();
    } catch (error) {
      setSubmitError(errorMessage(error));
      push({ title: "Invitation impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setCreating(false);
    }
  }

  async function act(invitation: InstitutionInvitation, action: "renvoyer" | "revoquer") {
    setBusy(`${invitation.id}:${action}`);
    try {
      await apiClient.post(`/admin/institutions/invitations/${invitation.id}/${action}`);
      push({
        title: action === "renvoyer" ? (COURRIEL_BRANCHE ? "Invitation renvoyée" : "Lien renouvelé") : "Invitation révoquée",
        description:
          action === "renvoyer"
            ? COURRIEL_BRANCHE
              ? "Un nouveau lien, valable 30 jours, remplace le précédent."
              : "Un nouveau lien remplace le précédent, mais il n'est pas reçu : l'envoi de courriels n'est pas encore actif."
            : "Le lien ne fonctionne plus.",
        variant: "success",
      });
      setRevoking(null);
      void refresh();
    } catch (error) {
      push({ title: "Action impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <Reveal>
        <h1 className="font-display text-2xl font-bold text-foreground">Institutions</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Les comptes « Institutions » (ministères, régulateurs, organismes et entreprises publics) ne sont ouverts que par
          l&apos;équipe du Programme : aucune inscription libre.{" "}
          {COURRIEL_BRANCHE
            ? "La personne de contact reçoit par e-mail un lien personnel, valable 30 jours, pour créer son compte ; si elle a déjà un compte, elle se connecte et accepte l'invitation."
            : "L'envoi de courriels n'est pas encore actif : le lien personnel d'inscription n'est ni reçu ni affiché. Une personne qui a déjà un compte se connecte pour accepter l'invitation."}
        </p>
      </Reveal>

      <div className="flex justify-end">
        <Button onClick={openInvite}>Inviter une institution</Button>
      </div>

      <MultiStepModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Inviter une institution"
        description="Le nom de l'institution devient celui de son espace ; il reste corrigeable à l'inscription."
        submitLabel={COURRIEL_BRANCHE ? "Envoyer l'invitation" : "Enregistrer l'invitation"}
        submitting={creating}
        onSubmit={invite}
        steps={[
          {
            id: "institution",
            label: "Institution",
            validate: () => {
              const found = validateInstitutionInvite(form);
              const own: FieldErrors = found.organizationName ? { organizationName: found.organizationName } : {};
              setErrors(own);
              return !hasErrors(own);
            },
            content: (
              <div className="grid gap-3 sm:grid-cols-2" data-testid="institution-invite-form">
                <Field id="institution-name" label="Nom de l'institution" error={errors.organizationName} className="min-w-0 sm:col-span-2">
                  <Input id="institution-name" required value={form.organizationName} onChange={set("organizationName")} />
                </Field>
                <Field id="institution-type" label="Type d'institution (validé ensuite par l'Incubateur)" className="min-w-0 sm:col-span-2">
                  <Select id="institution-type" value={form.institutionType} onChange={(e) => setForm((f) => ({ ...f, institutionType: e.target.value }))}>
                    {Object.entries(INSTITUTION_TYPE_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            ),
          },
          {
            id: "contact",
            label: "Personne de contact",
            validate: () => {
              const found = validateInstitutionInvite(form);
              setErrors(found);
              return !hasErrors(found);
            },
            content: (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="institution-contact-name" label="Nom du contact" error={errors.contactName}>
                  <Input id="institution-contact-name" required autoComplete="off" value={form.contactName} onChange={set("contactName")} />
                </Field>
                <Field id="institution-contact-title" label="Fonction du contact (facultatif)">
                  <Input id="institution-contact-title" autoComplete="off" value={form.contactTitle} onChange={set("contactTitle")} />
                </Field>
                <Field
                  id="institution-contact-email"
                  label="Adresse e-mail du contact"
                  error={errors.email}
                  help={COURRIEL_BRANCHE ? "Le compte sera créé à cette adresse, qui reçoit l'invitation." : "Le compte sera créé à cette adresse ; aucun courriel n'y est envoyé pour l'instant."}
                  className="min-w-0 sm:col-span-2"
                >
                  <Input id="institution-contact-email" type="email" required autoComplete="off" value={form.email} onChange={set("email")} />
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
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        onConfirm={() => (revoking ? act(revoking, "revoquer") : undefined)}
        title="Révoquer cette invitation ?"
        description={`Le lien envoyé à ${revoking?.organizationName ?? revoking?.email ?? ""} ne fonctionnera plus.`}
        confirmLabel="Révoquer l'invitation"
        danger
      />

      <section aria-labelledby="institution-invitations-title" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="institution-invitations-title" className="font-display text-lg font-semibold text-foreground">
            Invitations
          </h2>
          <div className="w-full max-w-xs">
            <Label htmlFor="institution-invitation-status">Statut</Label>
            <Select id="institution-invitation-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Toutes</option>
              <option value="PENDING">En attente</option>
              <option value="ACCEPTED">Acceptées</option>
              <option value="EXPIRED">Expirées</option>
              <option value="REVOKED">Révoquées</option>
            </Select>
          </div>
        </div>
        <QueryState
          isLoading={invitationsQuery.isLoading}
          error={invitationsQuery.error}
          onRetry={() => void invitationsQuery.refetch()}
          isEmpty={!invitations || invitations.length === 0}
          emptyTitle="Aucune invitation"
          emptyDescription={status ? "Aucune invitation ne correspond à ce statut." : "Invitez la première institution avec le bouton ci-dessus."}
          skeletonCount={2}
        >
          <Card>
            <ul className="divide-y divide-border" data-testid="institution-invitations">
              {(invitations ?? []).map((invitation) => {
                const label = STATUS_LABELS[invitation.status];
                const open = invitation.status === "PENDING" || invitation.status === "EXPIRED";
                return (
                  <li key={invitation.id} className="min-w-0 space-y-2 p-4" data-testid="institution-invitation">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words font-medium text-foreground">{invitation.organizationName}</p>
                        <p className="break-words text-sm text-muted-foreground">
                          {invitation.invitedName}
                          {invitation.contactTitle ? `, ${invitation.contactTitle}` : ""} · {invitation.email}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Invitée le {formatDate(invitation.createdAt)} par {invitation.invitedByName}
                          {invitation.status === "ACCEPTED"
                            ? ` · acceptée le ${formatDate(invitation.acceptedAt)}`
                            : invitation.status === "REVOKED"
                              ? ` · révoquée le ${formatDate(invitation.revokedAt)}`
                              : invitation.status === "EXPIRED"
                                ? ` · expirée le ${formatDate(invitation.expiresAt)}`
                                : ` · valable jusqu'au ${formatDate(invitation.expiresAt)}`}
                          {open && invitation.hasAccount ? " · compte existant à cette adresse" : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={label.tone}>{label.label}</Badge>
                        {open && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => act(invitation, "renvoyer")}
                            loading={busy === `${invitation.id}:renvoyer`}
                            aria-label={`${COURRIEL_BRANCHE ? "Renvoyer l'invitation" : "Renouveler le lien"} de ${invitation.organizationName ?? invitation.email}`}
                          >
                            {COURRIEL_BRANCHE ? "Renvoyer" : "Renouveler le lien"}
                          </Button>
                        )}
                        {invitation.status === "PENDING" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setRevoking(invitation)}
                            loading={busy === `${invitation.id}:revoquer`}
                            aria-label={`Révoquer l'invitation de ${invitation.organizationName ?? invitation.email}`}
                          >
                            Révoquer
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        </QueryState>
      </section>

      <section aria-labelledby="institution-accounts-title" className="space-y-3">
        <h2 id="institution-accounts-title" className="font-display text-lg font-semibold text-foreground">
          Comptes « Institutions »
        </h2>
        <QueryState
          isLoading={accountsQuery.isLoading}
          error={accountsQuery.error}
          onRetry={() => void accountsQuery.refetch()}
          isEmpty={!accounts || accounts.length === 0}
          emptyTitle="Aucun compte « Institutions »"
          emptyDescription="Un compte apparaît ici dès qu'une personne invitée a créé le sien."
          skeletonCount={2}
        >
          <Card>
            <ul className="divide-y divide-border" data-testid="institution-accounts">
              {(accounts ?? []).map((account) => {
                const accountStatus = USER_STATUS_LABELS[account.status] ?? { label: account.status, tone: "default" };
                return (
                  <li key={account.id} className="flex min-w-0 flex-wrap items-start justify-between gap-2 p-4">
                    <div className="min-w-0">
                      <p className="break-words font-medium text-foreground">{account.organizationName ?? "Institution sans profil"}</p>
                      <p className="break-words text-sm text-muted-foreground">
                        {account.fullName} · {account.email}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Compte créé le {formatDate(account.createdAt)}
                        {account.lastLoginAt ? ` · dernière connexion le ${formatDate(account.lastLoginAt)}` : " · jamais connecté"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <InstitutionTypeControl
                        userId={account.id}
                        institutionType={account.institutionType}
                        validatedAt={account.institutionTypeValidatedAt}
                      />
                      <Badge tone={accountStatus.tone}>{accountStatus.label}</Badge>
                      <Link
                        href={`/admin/utilisateurs?search=${encodeURIComponent(account.email)}`}
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        Voir l&apos;utilisateur
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        </QueryState>
      </section>
    </div>
  );
}
