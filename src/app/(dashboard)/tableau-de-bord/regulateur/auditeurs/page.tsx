"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FieldError, HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { PageHeader } from "@/components/arbitrage/badges";
import { errorMessage, useEntities, useInvitations } from "@/components/arbitrage/queries";
import { validateInvitation } from "@/lib/arbitrage-forms";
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
        action={<InviteDialog />}
      />
      <Card>
        <CardHeader>
          <CardTitle>Invitations</CardTitle>
          <CardDescription>L&apos;auditeur accède à l&apos;entité, à ses évaluations et à leurs pièces pendant la durée de la mission.</CardDescription>
        </CardHeader>
        <CardContent>
          {invitations.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : invitations.isError ? (
            <EmptyState
              title="Invitations indisponibles"
              description={errorMessage(invitations.error)}
              action={
                <Button variant="outline" onClick={() => void invitations.refetch()}>
                  Réessayer
                </Button>
              }
            />
          ) : (invitations.data ?? []).length === 0 ? (
            <EmptyState title="Aucune invitation" description="Invitez un auditeur accrédité sur une entité pour lui ouvrir l'accès à ses évaluations." />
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

/**
 * Invitation d'un auditeur en modale à deux étapes (qui et où, puis mission et durée). La page garde son adresse :
 * `?entite=<id>` (lien « Inviter un auditeur » de la fiche entité) ouvre la modale avec l'entité déjà choisie.
 */
function InviteDialog() {
  const params = useSearchParams();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const entities = useEntities();
  const auditors = useQuery({
    queryKey: ["arbitrage", "auditeurs", "comptes"],
    queryFn: async () => (await apiClient.get<{ id: string; fullName: string; email: string }[]>("/arbitrage/auditeurs")).data ?? [],
  });
  const presetEntity = params.get("entite") ?? "";
  const [open, setOpen] = useState(!!presetEntity);
  const [form, setForm] = useState({ auditorId: "", entityId: presetEntity, mission: "", days: "30" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  /** Contrôle les seuls champs de l'étape courante. */
  function checkStep(keys: string[]): boolean {
    const mine = Object.fromEntries(Object.entries(validateInvitation(form)).filter(([k]) => keys.includes(k)));
    setErrors(mine);
    return Object.keys(mine).length === 0;
  }

  async function submit() {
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
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["arbitrage", "invitations"] });
    } catch (err) {
      push({ title: "Invitation impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button size="lg" onClick={() => setOpen(true)}>
        <UserPlus className="h-4 w-4" /> Inviter un auditeur
      </Button>
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title="Nouvelle invitation"
        description="L'auditeur accède à l'entité, à ses évaluations et à leurs pièces pendant la durée de la mission."
        icon={<UserPlus />}
        submitLabel="Envoyer l'invitation"
        submitting={busy}
        onSubmit={submit}
        steps={[
          {
            id: "qui",
            label: "Auditeur et entité",
            validate: () => checkStep(["auditorId", "entityId"]),
            content: (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="inv-auditor">Auditeur</Label>
                  <Select
                    id="inv-auditor"
                    value={form.auditorId}
                    aria-invalid={errors.auditorId ? true : undefined}
                    onChange={(e) => setForm((f) => ({ ...f, auditorId: e.target.value }))}
                  >
                    <option value="">{auditors.isLoading ? "Chargement…" : "Choisir…"}</option>
                    {(auditors.data ?? []).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.fullName} ({a.email})
                      </option>
                    ))}
                  </Select>
                  <HelpText>Comptes actifs accrédités comme auditeurs par la Coordination Générale.</HelpText>
                  {auditors.isError && <FieldError message="Liste des auditeurs indisponible : fermez la fenêtre et réessayez." />}
                  <FieldError message={errors.auditorId} />
                </div>
                <div>
                  <Label htmlFor="inv-entity">Entité à auditer</Label>
                  <Select
                    id="inv-entity"
                    value={form.entityId}
                    aria-invalid={errors.entityId ? true : undefined}
                    onChange={(e) => setForm((f) => ({ ...f, entityId: e.target.value }))}
                  >
                    <option value="">{entities.isLoading ? "Chargement…" : "Choisir…"}</option>
                    {(entities.data ?? []).map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </Select>
                  {entities.isError && <FieldError message="Liste des entités indisponible : fermez la fenêtre et réessayez." />}
                  <FieldError message={errors.entityId} />
                </div>
              </div>
            ),
          },
          {
            id: "mission",
            label: "Mission et durée",
            validate: () => checkStep(["mission", "days"]),
            content: (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="inv-mission">Mission</Label>
                  <Textarea
                    id="inv-mission"
                    maxLength={3000}
                    value={form.mission}
                    aria-invalid={errors.mission ? true : undefined}
                    onChange={(e) => setForm((f) => ({ ...f, mission: e.target.value }))}
                  />
                  <FieldError message={errors.mission} />
                </div>
                <div>
                  <Label htmlFor="inv-days">Durée (jours)</Label>
                  <Input
                    id="inv-days"
                    type="number"
                    min={1}
                    max={180}
                    value={form.days}
                    aria-invalid={errors.days ? true : undefined}
                    onChange={(e) => setForm((f) => ({ ...f, days: e.target.value }))}
                  />
                  <FieldError message={errors.days} />
                </div>
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
