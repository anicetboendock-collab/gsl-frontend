"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Flag, Inbox, KeyRound, PlayCircle, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { apiClient, errorMessage } from "@/lib/api-client";
import { AGENT_ROLE_LABELS, DOSSIER_STATUS_LABELS, EXCLUSION_KIND_LABELS, formatDateTime } from "@/lib/kyu/labels";
import type {
  KyuAgent,
  KyuDashboard,
  KyuDossierBrief,
  KyuExclusionEntry,
  KyuQueueOverview,
  KyuReviewerDossier,
  KyuSupervisionOverview,
  KyuWebAuthnKey,
} from "@/lib/kyu/types";
import { AGENT_PROBE_KEY, useAgent } from "@/components/kyu/review/agent-gate";
import { presentSecurityKey, registerSecurityKey, webauthnErrorMessage } from "@/lib/kyu/webauthn";

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: "danger" | "warning" }) {
  return (
    <Card>
      <CardContent className="pt-5">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className={`mt-1 font-display text-3xl font-bold ${tone === "danger" ? "text-danger" : tone === "warning" ? "text-warning" : "text-foreground"}`}>{value}</p>
      </CardContent>
    </Card>
  );
}

/** File de revue (KYU-REV-01/03) : compteurs seulement ; le verificateur prend le dossier suivant, sans choisir. */
export function ReviewQueue() {
  const router = useRouter();
  const { push } = useToast();
  const { isSupervisor } = useAgent();
  const [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: AGENT_PROBE_KEY,
    queryFn: async () => (await apiClient.get<KyuQueueOverview>("/kyu/revue/file")).data!,
    refetchInterval: 30_000,
  });

  async function takeNext() {
    setBusy(true);
    try {
      const res = await apiClient.post<KyuReviewerDossier | null>("/kyu/revue/prendre");
      if (res.data) router.push(`/kyu-revue/dossiers/${res.data.id}`);
      else push({ title: "File vide", description: "Aucun dossier en attente pour vous.", variant: "info" });
    } catch (e) {
      push({ title: "Prise impossible", description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  const o = q.data;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">File de revue KYU</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Les dossiers sont attribués par ordre d&apos;échéance (72 h), les escalades en tête. Vous ne choisissez pas le dossier : vous prenez
          le suivant, verrouillé à votre nom pendant la durée du verrou.
        </p>
      </div>
      {!o ? (
        <Skeleton className="h-28 w-full" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-3" data-testid="queue-counters">
          <Stat label="En attente" value={o.waiting} />
          <Stat label="En escalade (48 h)" value={o.escalated} tone={o.escalated ? "warning" : undefined} />
          {o.supervisorQueue !== null && <Stat label="File du superviseur" value={o.supervisorQueue} tone={o.supervisorQueue ? "danger" : undefined} />}
        </div>
      )}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5">
          {o?.currentDossierId ? (
            <>
              <p className="text-sm">
                Vous avez un dossier en cours, verrouillé jusqu&apos;à {formatDateTime(o.currentLockedUntil)}.
              </p>
              <Link href={`/kyu-revue/dossiers/${o.currentDossierId}`}>
                <Button>Reprendre le dossier en cours</Button>
              </Link>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {isSupervisor ? "Votre file propre (alertes « exclusion », dépassements de 72 h) est servie en premier." : "Prêt à instruire un dossier ?"}
              </p>
              <Button loading={busy} onClick={() => void takeNext()}>
                <PlayCircle className="h-4 w-4" /> Prendre le dossier suivant
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function BriefTable({ rows, empty, testId }: { rows: KyuDossierBrief[]; empty: string; testId?: string }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="overflow-x-auto max-sm:px-1" data-testid={testId}>
      <table className="w-full min-w-[720px] text-left text-sm table-stack">
        <thead>
          <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
            <th className="px-3 py-2 font-medium">Dossier</th>
            <th className="px-3 py-2 font-medium">État</th>
            <th className="px-3 py-2 font-medium">Échéance SLA</th>
            <th className="px-3 py-2 font-medium">Écoulé</th>
            <th className="px-3 py-2 font-medium">Alertes</th>
            <th className="px-3 py-2 font-medium">Verrou</th>
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="px-3 py-2 font-medium" data-primary>
                {r.reference}{" "}
                {r.escalated && (
                  <Badge tone="danger" className="ml-1">
                    <Flag className="h-3 w-3" /> escalade
                  </Badge>
                )}
                {r.slaBreached && (
                  <Badge tone="danger" className="ml-1">
                    &gt; 72 h
                  </Badge>
                )}
              </td>
              <td className="px-3 py-2" data-label="État">
                <Badge tone={DOSSIER_STATUS_LABELS[r.status].tone}>{DOSSIER_STATUS_LABELS[r.status].label}</Badge>
              </td>
              <td className="px-3 py-2" data-label="Échéance SLA">
                {formatDateTime(r.slaDeadline)}
              </td>
              <td className="px-3 py-2" data-label="Écoulé">
                {r.slaElapsedHours.toFixed(1).replace(".", ",")} h
              </td>
              <td className="px-3 py-2" data-label="Alertes">
                {r.alertCodes.length ? r.alertCodes.join(", ") : "-"}
              </td>
              <td className="px-3 py-2" data-label="Verrou">
                {r.lockedBy ? r.lockedBy.fullName : "-"}
              </td>
              <td className="px-3 py-2 text-right">
                <Link href={`/kyu-revue/dossiers/${r.id}`} className="font-medium text-primary hover:underline">
                  Ouvrir
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** File du superviseur : contre-validations, file propre, escalades, dossiers en revue, recours. */
export function SupervisionView() {
  const q = useQuery({
    queryKey: ["kyu", "supervision", "file"],
    queryFn: async () => (await apiClient.get<KyuSupervisionOverview>("/kyu/supervision/file")).data!,
    refetchInterval: 30_000,
  });
  if (!q.data) return <Skeleton className="h-64 w-full" />;
  const o = q.data;
  const block = (title: string, rows: KyuDossierBrief[], empty: string, testId: string) => (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">
          {title} ({rows.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <BriefTable rows={rows} empty={empty} testId={testId} />
      </CardContent>
    </Card>
  );
  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-bold text-foreground">Supervision KYU</h1>
      {block("À contre-valider", o.counterValidation, "Aucune proposition en attente.", "counter-validation-list")}
      {block("Ma file (exclusion, dépassement de 72 h)", o.supervisorQueue, "File vide.", "supervisor-queue-list")}
      {block("Escalades (48 h)", o.escalated, "Aucune escalade.", "escalated-list")}
      {block("En revue", o.inReview, "Aucun dossier en revue.", "in-review-list")}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Recours ({o.appeals.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {o.appeals.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun recours en attente.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {o.appeals.map((a) => (
                <li key={a.dossierId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    {a.reference}, déposé le {formatDateTime(a.filedAt)} {!a.canDecide && <Badge tone="muted">vous avez traité ce dossier</Badge>}
                  </span>
                  <Link href={`/kyu-revue/dossiers/${a.dossierId}`} className="font-medium text-primary hover:underline">
                    Ouvrir
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** KYU-SLA-04 : file, delai median, part traitee dans les 72 h, depassements (aucune donnee personnelle). */
export function SlaDashboard() {
  const [days, setDays] = useState(30);
  const q = useQuery({
    queryKey: ["kyu", "dashboard", days],
    queryFn: async () => (await apiClient.get<KyuDashboard>(`/kyu/tableau-de-bord?jours=${days}`)).data!,
  });
  const o = q.data;
  return (
    <div className="space-y-5" data-testid="sla-dashboard">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-foreground">Tableau de bord du délai de 72 h</h1>
        <label className="text-sm text-muted-foreground">
          Fenêtre{" "}
          <select className="ml-1 rounded-lg border border-border bg-surface px-2 py-1" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[7, 30, 90, 365].map((d) => (
              <option key={d} value={d}>
                {d} jours
              </option>
            ))}
          </select>
        </label>
      </div>
      {!o ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Dossiers en file" value={o.queueSize} />
            <Stat label="Délai médian de décision" value={o.medianDelayHours === null ? "-" : `${o.medianDelayHours.toString().replace(".", ",")} h`} />
            <Stat label={`Traités dans les ${o.slaHours} h`} value={o.withinSlaRatio === null ? "-" : `${Math.round(o.withinSlaRatio * 100)} %`} />
            <Stat label="En dépassement" value={o.overdue.length} tone={o.overdue.length ? "danger" : undefined} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Escaladés" value={o.escalated} tone={o.escalated ? "warning" : undefined} />
            <Stat label="Compléments en attente" value={o.complementPending} />
            <Stat label={`Décidés (${o.windowDays} j)`} value={o.decided} />
          </div>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Répartition de la file</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="grid gap-2 text-sm sm:grid-cols-2">
                {Object.entries(o.byStatus).map(([k, v]) => (
                  <li key={k} className="flex justify-between gap-2 rounded-lg bg-surface-muted/60 px-3 py-2">
                    <span>{DOSSIER_STATUS_LABELS[k as keyof typeof DOSSIER_STATUS_LABELS]?.label ?? k}</span>
                    <span className="font-semibold">{v}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-4 w-4 text-danger" /> Dossiers en dépassement
              </CardTitle>
            </CardHeader>
            <CardContent>
              <OverdueTable rows={o.overdue} />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

/** Depassements sans lien vers le dossier (l'administrateur voit le tableau de bord, jamais les dossiers). */
function OverdueTable({ rows }: { rows: KyuDossierBrief[] }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Aucun dépassement.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm table-stack">
        <thead>
          <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
            <th className="px-3 py-2 font-medium">Dossier</th>
            <th className="px-3 py-2 font-medium">État</th>
            <th className="px-3 py-2 font-medium">Écoulé</th>
            <th className="px-3 py-2 font-medium">Superviseur</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="px-3 py-2 font-medium" data-primary>
                {r.reference}
              </td>
              <td className="px-3 py-2" data-label="État">
                {DOSSIER_STATUS_LABELS[r.status].label}
              </td>
              <td className="px-3 py-2" data-label="Écoulé">
                {r.slaElapsedHours.toFixed(1).replace(".", ",")} h
              </td>
              <td className="px-3 py-2" data-label="Superviseur">
                {r.supervisorQueue || r.assignedSupervisorId ? "affecté" : "-"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** KYU-EXC-01/02 : liste d'exclusion (valeurs masquees), retrait par un superviseur avec motif trace. */
export function ExclusionsView() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [includeRemoved, setIncludeRemoved] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const q = useQuery({
    queryKey: ["kyu", "exclusions", includeRemoved],
    queryFn: async () => (await apiClient.get<KyuExclusionEntry[]>(`/kyu/supervision/exclusions?includeRemoved=${includeRemoved}`)).data ?? [],
  });

  async function remove(id: string) {
    try {
      await apiClient.post(`/kyu/supervision/exclusions/${id}/retrait`, { reason: reason.trim() });
      push({ title: "Entrée retirée", variant: "success" });
      setRemoving(null);
      setReason("");
      void queryClient.invalidateQueries({ queryKey: ["kyu", "exclusions"] });
    } catch (e) {
      push({ title: "Retrait impossible", description: errorMessage(e), variant: "error" });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-foreground">Liste d&apos;exclusion</h1>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-primary" checked={includeRemoved} onChange={(e) => setIncludeRemoved(e.target.checked)} /> Afficher les entrées retirées
        </label>
      </div>
      {!q.data ? (
        <Skeleton className="h-40 w-full" />
      ) : q.data.length === 0 ? (
        <EmptyState title="Liste vide" description="Aucune entrée d'exclusion." />
      ) : (
        <Card>
          <div className="overflow-x-auto max-sm:px-4">
            <table className="w-full min-w-[760px] text-left text-sm table-stack">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Valeur</th>
                  <th className="px-4 py-3 font-medium">Nature</th>
                  <th className="px-4 py-3 font-medium">Dossier</th>
                  <th className="px-4 py-3 font-medium">Ajoutée</th>
                  <th className="px-4 py-3 font-medium">État</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {q.data.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3 font-mono" data-primary>
                      {e.valueMasked}
                    </td>
                    <td className="px-4 py-3" data-label="Nature">
                      {EXCLUSION_KIND_LABELS[e.kind] ?? e.kind}
                    </td>
                    <td className="px-4 py-3" data-label="Dossier">
                      {e.sourceDossier?.reference ?? "-"}
                    </td>
                    <td className="px-4 py-3" data-label="Ajoutée">
                      {formatDateTime(e.addedAt)} · {e.addedBy}
                    </td>
                    <td className="px-4 py-3" data-label="État">
                      {e.removedAt ? `Retirée (${e.removalReason})` : "Active"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!e.removedAt &&
                        (removing === e.id ? (
                          <div className="flex min-w-[16rem] flex-col gap-2">
                            <Textarea aria-label="Motif du retrait" className="min-h-[56px]" value={reason} onChange={(ev) => setReason(ev.target.value)} placeholder="Motif (10 caractères au moins)" />
                            <Button size="sm" variant="danger" disabled={reason.trim().length < 10} onClick={() => void remove(e.id)}>
                              Confirmer le retrait
                            </Button>
                          </div>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => setRemoving(e.id)}>
                            Retirer
                          </Button>
                        ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

/** Approbation des roles d'agents par un superviseur (pas le sien). */
export function AgentsApprovalView() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { agentId } = useAgent();
  const q = useQuery({
    queryKey: ["kyu", "supervision", "agents"],
    queryFn: async () => (await apiClient.get<KyuAgent[]>("/kyu/supervision/agents")).data ?? [],
  });

  async function approve(id: string) {
    try {
      await apiClient.post(`/kyu/supervision/agents/${id}/approbation`);
      push({ title: "Rôle approuvé", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["kyu", "supervision", "agents"] });
    } catch (e) {
      push({ title: "Approbation impossible", description: errorMessage(e), variant: "error" });
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-bold text-foreground">Agents KYU</h1>
      <p className="text-sm text-muted-foreground">Un rôle attribué par un administrateur reste inactif jusqu&apos;à l&apos;approbation d&apos;un autre superviseur.</p>
      {!q.data ? <Skeleton className="h-40 w-full" /> : <AgentsTable agents={q.data} action={(a) => (!a.approved && a.userId !== agentId ? <Button size="sm" onClick={() => void approve(a.assignmentId)}>Approuver</Button> : null)} />}
    </div>
  );
}

export function AgentsTable({ agents, action }: { agents: KyuAgent[]; action?: (a: KyuAgent) => React.ReactNode }) {
  if (!agents.length) return <EmptyState title="Aucun agent" />;
  return (
    <Card>
      <div className="overflow-x-auto max-sm:px-4">
        <table className="w-full min-w-[780px] text-left text-sm table-stack">
          <thead>
            <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-3 font-medium">Agent</th>
              <th className="px-4 py-3 font-medium">Rôle</th>
              <th className="px-4 py-3 font-medium">Approbation</th>
              <th className="px-4 py-3 font-medium">Clés</th>
              <th className="px-4 py-3 font-medium">Dernière connexion</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {agents.map((a) => (
              <tr key={a.assignmentId}>
                <td className="px-4 py-3" data-primary>
                  <p className="font-medium text-foreground">{a.fullName}</p>
                  <p className="text-xs text-muted-foreground">{a.email}</p>
                </td>
                <td className="px-4 py-3" data-label="Rôle">
                  {AGENT_ROLE_LABELS[a.role]}
                </td>
                <td className="px-4 py-3" data-label="Approbation">
                  {a.approved ? (
                    <Badge tone="success">{a.bootstrap ? "Amorçage serveur" : `Approuvé par ${a.approvedBy?.fullName ?? "-"}`}</Badge>
                  ) : (
                    <Badge tone="warning">En attente</Badge>
                  )}
                </td>
                <td className="px-4 py-3" data-label="Clés">
                  {a.securityKeys}
                </td>
                <td className="px-4 py-3" data-label="Dernière connexion">
                  {formatDateTime(a.lastLoginAt)}
                </td>
                <td className="px-4 py-3 text-right">{action?.(a)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/** Cles de securite de l'agent ; ajouter une cle exige une session deja verifiee par cle. */
export function SecurityKeysView() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [name, setName] = useState("Clé de secours");
  const [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ["kyu", "webauthn", "keys"],
    queryFn: async () => (await apiClient.get<KyuWebAuthnKey[]>("/kyu/webauthn/cles")).data ?? [],
  });

  async function add() {
    setBusy(true);
    try {
      await registerSecurityKey(name.trim() || "Clé de sécurité");
      await presentSecurityKey().catch(() => undefined);
      push({ title: "Clé ajoutée", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["kyu", "webauthn", "keys"] });
    } catch (e) {
      push({ title: "Ajout impossible", description: webauthnErrorMessage(e), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-bold text-foreground">Mes clés de sécurité</h1>
      <Card>
        <CardContent className="pt-5">
          {!q.data ? (
            <Skeleton className="h-20 w-full" />
          ) : (
            <ul className="divide-y divide-border text-sm">
              {q.data.map((k) => (
                <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-primary" /> {k.name} <span className="text-xs text-muted-foreground">({k.attachment || "-"})</span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Ajoutée le {formatDateTime(k.createdAt)} · utilisée le {formatDateTime(k.lastUsedAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="flex flex-col gap-2 pt-5 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor="new-key-name" className="mb-1.5 block text-sm font-medium">
              Ajouter une clé de secours
            </label>
            <Input id="new-key-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </div>
          <Button loading={busy} onClick={() => void add()}>
            Ajouter la clé
          </Button>
        </CardContent>
      </Card>
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Inbox className="h-4 w-4" /> Clé perdue : demandez à un administrateur de retirer vos clés, puis enregistrez-en une nouvelle.
      </p>
    </div>
  );
}
