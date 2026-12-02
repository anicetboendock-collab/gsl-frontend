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
import { HelpText, Input, Label, Select } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { INSTITUTION_TYPE_LABELS, InstitutionTypeControl } from "@/components/admin-v75/institution-type-control";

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
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AdminInstitutionsPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY_FORM);
  const [status, setStatus] = useState("");
  const [creating, setCreating] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const { data: invitations, isLoading } = useQuery({
    queryKey: ["admin", "institutions", "invitations", status],
    queryFn: async () =>
      (await apiClient.get<InstitutionInvitation[]>(`/admin/institutions/invitations${status ? `?status=${status}` : ""}`)).data ?? [],
  });
  const { data: accounts, isLoading: accountsLoading } = useQuery({
    queryKey: ["admin", "institutions", "comptes"],
    queryFn: async () => (await apiClient.get<InstitutionAccount[]>("/admin/institutions/comptes")).data ?? [],
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin", "institutions"] });
  const set = (key: keyof typeof EMPTY_FORM) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  const valid =
    form.organizationName.trim().length >= 2 && form.contactName.trim().length >= 2 && EMAIL_RE.test(form.email.trim());

  async function invite(event: React.FormEvent) {
    event.preventDefault();
    if (!valid) return;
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
        title: "Invitation envoyée",
        description: res.data?.hasAccount
          ? "Un compte existe déjà à cette adresse : la personne se connecte puis accepte l'invitation."
          : "La personne de contact a reçu son lien d'inscription (valable 30 jours).",
        variant: "success",
      });
      setForm(EMPTY_FORM);
      setInviteOpen(false);
      void refresh();
    } catch (error) {
      push({ title: "Invitation impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setCreating(false);
    }
  }

  async function act(invitation: InstitutionInvitation, action: "renvoyer" | "revoquer") {
    if (action === "revoquer" && !window.confirm(`Révoquer l'invitation de ${invitation.organizationName ?? invitation.email} ?`)) return;
    setBusy(`${invitation.id}:${action}`);
    try {
      await apiClient.post(`/admin/institutions/invitations/${invitation.id}/${action}`);
      push({
        title: action === "renvoyer" ? "Invitation renvoyée" : "Invitation révoquée",
        description: action === "renvoyer" ? "Un nouveau lien, valable 30 jours, remplace le précédent." : "Le lien ne fonctionne plus.",
        variant: "success",
      });
      void refresh();
    } catch (error) {
      push({ title: "Action impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <Reveal className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Institutions</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Les comptes « Institutions » (ministères, régulateurs, organismes et entreprises publics) ne sont ouverts que par
            l&apos;équipe du Programme : aucune inscription libre. La personne de contact reçoit par e-mail un lien
            personnel, valable 30 jours, pour créer son compte ; si elle a déjà un compte, elle se connecte et accepte
            l&apos;invitation.
          </p>
        </div>
        <Button type="button" onClick={() => setInviteOpen(true)}>
          Inviter une institution
        </Button>
      </Reveal>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Inviter une institution"
        description="Le nom de l'institution devient celui de son espace ; il reste corrigeable à l'inscription."
        size="lg"
        locked={creating}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setInviteOpen(false)} disabled={creating}>
              Annuler
            </Button>
            <Button type="submit" form="institution-invite-form" loading={creating} disabled={!valid}>
              Envoyer l&apos;invitation
            </Button>
          </>
        }
      >
        <form id="institution-invite-form" onSubmit={invite} className="grid gap-3 sm:grid-cols-2" noValidate data-testid="institution-invite-form">
          <div className="min-w-0 sm:col-span-2">
            <Label htmlFor="institution-name">Nom de l&apos;institution</Label>
            <Input id="institution-name" required value={form.organizationName} onChange={set("organizationName")} />
          </div>
          <div className="min-w-0">
            <Label htmlFor="institution-contact-name">Nom du contact</Label>
            <Input id="institution-contact-name" required autoComplete="off" value={form.contactName} onChange={set("contactName")} />
          </div>
          <div className="min-w-0">
            <Label htmlFor="institution-contact-title">Fonction du contact (facultatif)</Label>
            <Input id="institution-contact-title" autoComplete="off" value={form.contactTitle} onChange={set("contactTitle")} />
          </div>
          <div className="min-w-0 sm:col-span-2">
            <Label htmlFor="institution-type">Type d&apos;institution (validé ensuite par l&apos;Incubateur)</Label>
            <Select id="institution-type" value={form.institutionType} onChange={(e) => setForm((f) => ({ ...f, institutionType: e.target.value }))}>
              {Object.entries(INSTITUTION_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0 sm:col-span-2">
            <Label htmlFor="institution-contact-email">Adresse e-mail du contact</Label>
            <Input
              id="institution-contact-email"
              type="email"
              required
              autoComplete="off"
              value={form.email}
              onChange={set("email")}
            />
            <HelpText>Le compte sera créé à cette adresse, qui reçoit l&apos;invitation.</HelpText>
          </div>
        </form>
      </Modal>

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
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : !invitations || invitations.length === 0 ? (
          <EmptyState title="Aucune invitation" />
        ) : (
          <Card>
            <ul className="divide-y divide-border" data-testid="institution-invitations">
              {invitations.map((invitation) => {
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
                            aria-label={`Renvoyer l'invitation de ${invitation.organizationName ?? invitation.email}`}
                          >
                            Renvoyer
                          </Button>
                        )}
                        {invitation.status === "PENDING" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => act(invitation, "revoquer")}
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
        )}
      </section>

      <section aria-labelledby="institution-accounts-title" className="space-y-3">
        <h2 id="institution-accounts-title" className="font-display text-lg font-semibold text-foreground">
          Comptes « Institutions »
        </h2>
        {accountsLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : !accounts || accounts.length === 0 ? (
          <EmptyState title="Aucun compte « Institutions »" />
        ) : (
          <Card>
            <ul className="divide-y divide-border" data-testid="institution-accounts">
              {accounts.map((account) => {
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
        )}
      </section>
    </div>
  );
}
