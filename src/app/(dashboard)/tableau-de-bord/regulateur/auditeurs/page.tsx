"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FieldError, HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/arbitrage/badges";
import { errorMessage, useEntities, useInvitations } from "@/components/arbitrage/queries";
import { formatDate, type Invitation } from "@/lib/arbitrage";

function invitationState(i: Invitation) {
  if (i.revokedAt) return { label: "Révoquée", tone: "muted" as const };
  if (new Date(i.expiresAt).getTime() < Date.now()) return { label: "Expirée", tone: "muted" as const };
  return { label: "Active", tone: "success" as const };
}

export default function RegulateurAuditeursPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <AuditeursContent />
    </Suspense>
  );
}

function AuditeursContent() {
  const invitations = useInvitations();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);

  async function revoke(id: string) {
    try {
      await apiClient.post(`/arbitrage/auditeurs/invitations/${id}/revoquer`);
      push({ title: "Invitation révoquée", description: "L'auditeur perd immédiatement l'accès à l'entité.", variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["arbitrage", "invitations"] });
    } catch (error) {
      push({ title: "Révocation impossible", description: errorMessage(error), variant: "error" });
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Auditeurs invités"
        description="Invitations nominatives, limitées dans le temps, émises par la Coordination Générale ou l'ARSP, jamais par l'entité auditée (MoU §13.1)."
        action={
          <Button type="button" onClick={() => setInviteOpen(true)}>
            <UserPlus className="h-4 w-4" /> Inviter un auditeur
          </Button>
        }
      />
      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
      <Card>
        <CardHeader>
          <CardTitle>Invitations</CardTitle>
        </CardHeader>
        <CardContent>
          {invitations.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : (invitations.data ?? []).length === 0 ? (
            <EmptyState title="Aucune invitation" />
          ) : (
            <ul className="divide-y divide-border" data-testid="invitations">
              {invitations.data!.map((i) => {
                const st = invitationState(i);
                return (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">
                        {i.auditorName} → {i.entityName}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Du {formatDate(i.startsAt)} au {formatDate(i.expiresAt)} · {i.mission}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={st.tone}>{st.label}</Badge>
                      {st.label === "Active" && (
                        <Button size="sm" variant="outline" onClick={() => revoke(i.id)}>
                          Révoquer
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function InviteModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const params = useSearchParams();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const entities = useEntities();
  const auditors = useQuery({
    queryKey: ["arbitrage", "auditeurs", "comptes"],
    queryFn: async () => (await apiClient.get<{ id: string; fullName: string; email: string }[]>("/arbitrage/auditeurs")).data ?? [],
  });
  const [form, setForm] = useState({ auditorId: "", entityId: params.get("entite") ?? "", mission: "", days: "30" });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.auditorId) return setError("Choisissez l'auditeur.");
    if (!form.entityId) return setError("Choisissez l'entité à auditer.");
    if (form.mission.trim().length < 10) return setError("Décrivez la mission (10 caractères au moins).");
    setError(undefined);
    setBusy(true);
    try {
      await apiClient.post("/arbitrage/auditeurs/invitations", {
        auditorId: form.auditorId,
        entityId: form.entityId,
        mission: form.mission.trim(),
        days: Number(form.days),
      });
      push({ title: "Auditeur invité", description: "Une notification lui a été envoyée.", variant: "success" });
      setForm((f) => ({ ...f, auditorId: "", mission: "" }));
      onClose();
      await queryClient.invalidateQueries({ queryKey: ["arbitrage", "invitations"] });
    } catch (err) {
      push({ title: "Invitation impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nouvelle invitation"
      description="L'auditeur accède à l'entité, à ses évaluations et à leurs pièces pendant la durée de la mission."
      size="lg"
      locked={busy}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" form="auditor-invite-form" loading={busy}>
            <UserPlus className="h-4 w-4" /> Inviter
          </Button>
        </>
      }
    >
      <form id="auditor-invite-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="inv-auditor">Auditeur</Label>
          <Select id="inv-auditor" value={form.auditorId} onChange={(e) => setForm((f) => ({ ...f, auditorId: e.target.value }))}>
            <option value="">{auditors.isLoading ? "Chargement…" : "Choisir…"}</option>
            {(auditors.data ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.fullName} ({a.email})
              </option>
            ))}
          </Select>
          <HelpText>Comptes actifs accrédités comme auditeurs par la Coordination Générale.</HelpText>
        </div>
        <div>
          <Label htmlFor="inv-entity">Entité à auditer</Label>
          <Select id="inv-entity" value={form.entityId} onChange={(e) => setForm((f) => ({ ...f, entityId: e.target.value }))}>
            <option value="">Choisir…</option>
            {(entities.data ?? []).map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="inv-mission">Mission</Label>
          <Textarea id="inv-mission" maxLength={3000} value={form.mission} onChange={(e) => setForm((f) => ({ ...f, mission: e.target.value }))} />
        </div>
        <div>
          <Label htmlFor="inv-days">Durée (jours)</Label>
          <Input id="inv-days" type="number" min={1} max={180} value={form.days} onChange={(e) => setForm((f) => ({ ...f, days: e.target.value }))} />
        </div>
        <div className="sm:col-span-2">
          <FieldError message={error} />
        </div>
      </form>
    </Modal>
  );
}
