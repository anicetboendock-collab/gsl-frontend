"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock, Download, ShieldAlert } from "lucide-react";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { MfaSetupRequired } from "@/components/internal/mfa-gate";
import {
  MEASURE_KINDS,
  OUTCOME_LABELS,
  REQUEST_KINDS,
  STATUS_LABELS,
  STATUS_ORDER,
  formatDate,
  formatDateTime,
  pct,
  personName,
  type Detail,
  type Outcome,
  type Sector,
  type Summary,
} from "@/lib/ownership-registry";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton, Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { DeclarationReadView } from "./declaration-view";
import { ErrorNote, OutcomeBadge, PrivateToolNote, RegistryGate, Section, StatusBadge, downloadFile } from "./shared";
import { LoadError, AnnexError } from "@/components/admin-programme/kit";

export const REGISTRY_BASE = "/registre";

interface Context {
  roles: string[];
  permissions: string[];
  mfaEnabled: boolean;
  independentOfInvestments: boolean;
  declaredLinks: { kind: string; name: string; identifier: string; nature: string }[];
  enabled: boolean;
}

export function useRegistryContext() {
  return useQuery({ queryKey: ["registre", "contexte"], queryFn: async () => (await apiClient.get<Context>("/registre/contexte")).data! });
}

/** Double authentification obligatoire pour les agents, le Responsable et le Comité (Partie F §11). */
export function RegistryInternalGate({ children }: { children: ReactNode }) {
  const ctx = useRegistryContext();
  if (ctx.isLoading) {
    return (
      <div className="flex justify-center py-16" aria-live="polite">
        <Spinner />
        <span className="sr-only">Chargement…</span>
      </div>
    );
  }
  if (ctx.data && !ctx.data.mfaEnabled) return <MfaSetupRequired />;
  return <RegistryGate>{children}</RegistryGate>;
}

const can = (ctx: Context | undefined, p: string) => !!ctx?.permissions.includes(`registry:${p}`);

function useAction() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      push({ title: label, variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["registre"] });
      return true;
    } catch (e) {
      push({ title: "Action refusée", description: errorMessage(e), variant: "error" });
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

function DossierTable({ rows, empty = "Aucun dossier." }: { rows: Summary[]; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] text-sm">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th className="py-1 font-medium">Dossier</th>
            <th className="py-1 font-medium">Statut</th>
            <th className="py-1 font-medium">Délai (jours ouvrés)</th>
            <th className="py-1 font-medium">Agent</th>
            <th className="py-1 font-medium">PCR</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-border">
              <td className="py-1.5">
                <Link className="font-medium text-primary-700 hover:underline" href={`${REGISTRY_BASE}/dossiers/${r.id}`}>
                  {r.companyName}
                </Link>
                <span className="block text-xs text-muted-foreground">
                  {r.fileNumber} · v{r.version} {r.gclGroup && "· GCL Group SAS"} {r.isExample && "· EXEMPLE"}
                </span>
              </td>
              <td className="py-1.5">
                <StatusBadge status={r.status} /> <OutcomeBadge outcome={r.outcome} />
              </td>
              <td className={`py-1.5 tabular-nums ${r.sla?.late ? "font-semibold text-danger" : ""}`}>{r.sla?.elapsedBusinessDays != null ? `${r.sla.elapsedBusinessDays} / ${r.sla.limit}` : "-"}</td>
              <td className="py-1.5">{r.assignedAgent?.name ?? "Non affecté"}</td>
              <td className="py-1.5 tabular-nums">{pct(r.pcr)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface Dashboard {
  queues: { status: string; label: string; count: number; items: Summary[] }[];
  late: Summary[];
  unappreciated: (Summary & { signals: string[] })[];
  deadlines: { company: string; fileNumber: string; kind: string; due: string }[];
  appeals: Summary[];
  toValidate?: Summary[];
  unassigned?: Summary[];
  transmissions?: number;
  flagged?: { name: string; fileNumber: string }[];
  journal?: { intact: boolean; verifiedAt: string; brokenAtSequence: number | null } | null;
}

export function InternalDashboard() {
  const ctx = useRegistryContext();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["registre", "tableau-de-bord"], queryFn: async () => (await apiClient.get<Dashboard>("/registre/tableau-de-bord")).data! });
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (error) return <ErrorNote error={error} onRetry={() => void refetch()} />;
  const d = data!;
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold text-heading">Registre GCL de la propriété réelle : tableau de bord</h1>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile icon={Clock} label="Dossiers en retard (> 30 jours ouvrés hors « En attente »)" value={d.late.length} tone={d.late.length ? "danger" : "success"} />
        <Tile icon={AlertTriangle} label="Dossiers avec un signal non apprécié" value={d.unappreciated.length} tone={d.unappreciated.length ? "warning" : "success"} />
        <Tile icon={ShieldAlert} label="Dossiers en recours" value={d.appeals.length} tone="primary" />
        {d.toValidate && <Tile icon={CheckCircle2} label="Décisions à valider" value={d.toValidate.length} tone="primary" />}
      </div>
      {d.journal && (
        <p className={`text-sm ${d.journal.intact ? "text-success" : "font-semibold text-danger"}`}>
          Dernière vérification du journal chaîné ({formatDateTime(d.journal.verifiedAt)}) : {d.journal.intact ? "intègre" : `altération détectée à l'entrée n° ${d.journal.brokenAtSequence}`}.
        </p>
      )}
      {d.toValidate && (
        <Section title="Décisions à valider">
          <DossierTable rows={d.toValidate} empty="Aucune proposition en attente." />
        </Section>
      )}
      {d.unassigned && can(ctx.data, "manage") && (
        <Section title="Dossiers à affecter">
          <DossierTable rows={d.unassigned} empty="Tous les dossiers sont affectés." />
        </Section>
      )}
      <Section title="File d'attente par statut">
        {d.queues.length === 0 && <p className="text-sm text-muted-foreground">Aucun dossier dans votre périmètre.</p>}
        {d.queues.map((q) => (
          <details key={q.status} open={["DEPOSEE", "EN_INSTRUCTION", "EN_ATTENTE", "PROPOSITION"].includes(q.status)}>
            <summary className="cursor-pointer text-sm font-semibold">
              {q.label} ({q.count})
            </summary>
            <div className="mt-2">
              <DossierTable rows={q.items} />
            </div>
          </details>
        ))}
      </Section>
      <Section title="Signaux d'alerte non appréciés">
        <ul className="text-sm">
          {d.unappreciated.length === 0 && <li className="text-muted-foreground">Aucun.</li>}
          {d.unappreciated.map((u) => (
            <li key={u.id}>
              <Link className="text-primary-700 hover:underline" href={`${REGISTRY_BASE}/dossiers/${u.id}`}>
                {u.companyName}
              </Link>{" "}
              : {u.signals.join(" ; ")}
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Échéances à venir (60 jours)">
        <ul className="text-sm">
          {d.deadlines.length === 0 && <li className="text-muted-foreground">Aucune.</li>}
          {d.deadlines.map((x, i) => (
            <li key={i}>
              {formatDate(x.due)} · {x.kind} · {x.company} ({x.fileNumber})
            </li>
          ))}
        </ul>
      </Section>
      {!!d.flagged?.length && (
        <Section title="Retards signalés au Responsable" description="Aucune mesure n'est prise automatiquement : décidez s'il y a lieu d'engager une procédure contradictoire.">
          <ul className="text-sm">
            {d.flagged.map((f) => (
              <li key={f.fileNumber}>
                {f.name} ({f.fileNumber})
              </li>
            ))}
          </ul>
        </Section>
      )}
      <PrivateToolNote />
    </div>
  );
}

function Tile({ icon: Icon, label, value, tone }: { icon: typeof Clock; label: string; value: number; tone: "danger" | "warning" | "success" | "primary" }) {
  const cls = { danger: "bg-danger/10 text-danger", warning: "bg-warning/10 text-warning", success: "bg-success/10 text-success", primary: "bg-primary-50 text-primary-700" }[tone];
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${cls}`}>
          <Icon className="h-5 w-5" aria-hidden />
        </div>
        <div>
          <p className="text-2xl font-bold tabular-nums">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export function DossierList() {
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["registre", "dossiers", status, q],
    queryFn: async () => (await apiClient.get<{ results: Summary[] }>(`/registre/dossiers?status=${status}&q=${encodeURIComponent(q)}`)).data!.results,
  });
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold text-heading">Dossiers</h1>
      <div className="flex flex-wrap gap-3">
        <div>
          <Label htmlFor="filter-status">Statut</Label>
          <Select id="filter-status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tous</option>
            {STATUS_ORDER.filter((s) => s !== "BROUILLON").map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="filter-q">Entreprise ou n° de dossier</Label>
          <Input id="filter-q" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      {isError && !data ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <DossierTable rows={data ?? []} />
      )}
    </div>
  );
}

export function DossierPage({ id }: { id: string }) {
  const ctx = useRegistryContext();
  const { busy, run } = useAction();
  const query = useQuery({ queryKey: ["registre", "dossier", id], queryFn: async () => (await apiClient.get<Detail>(`/registre/dossiers/${id}`)).data!, retry: false });
  const needsCheck = query.error instanceof ApiClientError && query.error.code === "CONFLICT_CHECK_REQUIRED";
  if (query.isLoading) return <Skeleton className="h-96 w-full" />;
  if (needsCheck) {
    return (
      <Section title="Confirmation d'absence de lien (Art. 18)" description="Avant d'ouvrir ce dossier, confirmez n'avoir aucun lien personnel, familial ou d'affaires avec l'entreprise ou ses bénéficiaires effectifs. Cette confirmation est journalisée.">
        <Button loading={busy} onClick={() => run("Absence de lien confirmée", () => apiClient.post(`/registre/dossiers/${id}/absence-de-lien`, {}))}>
          Je confirme l&apos;absence de lien et j&apos;ouvre le dossier
        </Button>
        <p className="text-xs text-muted-foreground">
          Si vous avez un lien, ne confirmez pas : signalez-le au Responsable du Registre et mettez à jour{" "}
          <Link className="underline" href={`${REGISTRY_BASE}/mes-liens`}>
            vos liens déclarés
          </Link>
          .
        </p>
      </Section>
    );
  }
  if (query.error) return <ErrorNote error={query.error} onRetry={() => void query.refetch()} />;
  const d = query.data!;
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold text-heading">{d.companyName}</h1>
        <p className="text-sm text-muted-foreground">
          Dossier {d.fileNumber} · version {d.version} · {d.natureLabel}
          {d.sla?.elapsedBusinessDays != null ? ` · délai : ${d.sla.elapsedBusinessDays} / ${d.sla.limit} jours ouvrés (hors « En attente »)` : ""}
        </p>
      </header>
      {can(ctx.data, "manage") && <ManagerActions d={d} />}
      {can(ctx.data, "instruct") && <AgentActions d={d} />}
      {can(ctx.data, "appeal") && <CommitteeActions d={d} />}
      <DeclarationReadView detail={d} viewer="INTERNAL" />
      <PiecesInternal d={d} />
    </div>
  );
}

function ManagerActions({ d }: { d: Detail }) {
  const { busy, run } = useAction();
  const [agent, setAgent] = useState("");
  const [motivation, setMotivation] = useState("");
  return (
    <Section title="Responsable du Registre">
      {d.status !== "DECISION_NOTIFIEE" && (
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <Label htmlFor="assign-agent">Affecter à un agent</Label>
            <Select id="assign-agent" value={agent} onChange={(e) => setAgent(e.target.value)}>
              <option value="">Choisir</option>
              {(d.agents ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {a.independentOfInvestments ? " (sans lien avec les investissements)" : ""}
                  {!a.mfaEnabled ? " (MFA inactive)" : ""}
                </option>
              ))}
            </Select>
          </div>
          <Button variant="outline" disabled={!agent} loading={busy} onClick={() => run("Dossier affecté", () => apiClient.post(`/registre/dossiers/${d.id}/affectation`, { agentId: agent }))}>
            Affecter
          </Button>
          {d.gclGroup && <p className="text-xs text-warning">Participation de GCL Group SAS : seul un agent « sans lien avec les investissements » peut instruire ce dossier.</p>}
        </div>
      )}
      {d.status === "PROPOSITION" && d.instruction && (
        <div className="space-y-2 rounded-xl border border-border p-3">
          <p className="text-sm">
            Proposition : <span className="font-semibold">{d.instruction.proposalLabel}</span> : {d.instruction.proposalMotivation}
          </p>
          <Label htmlFor="validation-motivation">Motivation de la validation ou du renvoi</Label>
          <Textarea id="validation-motivation" value={motivation} onChange={(e) => setMotivation(e.target.value)} />
          <div className="flex gap-2">
            <Button loading={busy} onClick={() => run("Décision validée et notifiée", () => apiClient.post(`/registre/dossiers/${d.id}/validation`, { approve: true, motivation }))}>
              Valider et notifier
            </Button>
            <Button variant="outline" loading={busy} onClick={() => run("Renvoyé à l'instruction", () => apiClient.post(`/registre/dossiers/${d.id}/validation`, { approve: false, motivation }))}>
              Renvoyer à l&apos;instruction
            </Button>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={async () => {
            const data = (await apiClient.get(`/registre/dossiers/${d.id}/bods`)).data;
            const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
            const a = document.createElement("a");
            a.href = url;
            a.download = `bods-${d.fileNumber}.json`;
            a.click();
          }}
        >
          <Download className="h-4 w-4" aria-hidden /> Export BODS (journalisé)
        </Button>
        <Link className="inline-flex items-center px-3 text-sm text-primary-700 hover:underline" href={`${REGISTRY_BASE}/entreprises#${d.companyId}`}>
          Mesures et transmissions de l&apos;entreprise
        </Link>
      </div>
    </Section>
  );
}

function AgentActions({ d }: { d: Detail }) {
  const { busy, run } = useAction();
  const [missing, setMissing] = useState("");
  const [req, setReq] = useState({ kind: "PIECES", message: "", dueDate: "" });
  const [instr, setInstr] = useState({ interviewReport: d.instruction?.interviewReport ?? "", visitReport: d.instruction?.visitReport ?? "", documentaryReview: d.instruction?.documentaryReview ?? "", crossChecks: d.instruction?.crossChecks ?? "" });
  const [signals, setSignals] = useState(() => (d.signals ?? []).map((s) => ({ ...s })));
  const [proposal, setProposal] = useState<{ outcome: Outcome; motivation: string; reserveText: string; reserveDeadline: string }>({ outcome: (d.computation.suggestedOutcome as Outcome) ?? "VERIFIEE", motivation: "", reserveText: "", reserveDeadline: "" });
  const [sector, setSector] = useState({ code: d.sectorOverride?.code ?? "", reason: d.sectorOverride?.reason ?? "" });
  const sectors = useQuery({ queryKey: ["propriete-reelle", "referentiels"], queryFn: async () => (await apiClient.get<{ sectors: Sector[] }>("/propriete-reelle/referentiels")).data! });
  const base = `/registre/dossiers/${d.id}`;
  const active = d.status === "EN_INSTRUCTION" || d.status === "EN_ATTENTE";
  return (
    <div className="space-y-4">
      {d.status === "DEPOSEE" && (
        <Section title="Contrôle de recevabilité" description="Complétude du formulaire, présence des pièces et des consentements signés (Art. 14).">
          <Button loading={busy} onClick={() => run("Dossier recevable : instruction ouverte", () => apiClient.post(`${base}/recevabilite`, { decision: "RECEVABLE" }))}>
            Recevable
          </Button>
          <Label htmlFor="missing">Liste des manques (une ligne par élément) si incomplet</Label>
          <Textarea id="missing" value={missing} onChange={(e) => setMissing(e.target.value)} />
          <Button variant="outline" loading={busy} onClick={() => run("Dossier renvoyé comme incomplet", () => apiClient.post(`${base}/recevabilite`, { decision: "INCOMPLET", missing: missing.split("\n") }))}>
            Incomplet : retour au déclarant
          </Button>
        </Section>
      )}
      {active && (
        <>
          <Section title="Demandes à l'entreprise" description="Une demande de pièces ou d'explications place le dossier « En attente » : le délai indicatif est suspendu.">
            <div className="grid gap-2 sm:grid-cols-3">
              <Select aria-label="Type de demande" value={req.kind} onChange={(e) => setReq({ ...req, kind: e.target.value })}>
                {Object.entries(REQUEST_KINDS).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </Select>
              <Input aria-label="Échéance" type="date" value={req.dueDate} onChange={(e) => setReq({ ...req, dueDate: e.target.value })} />
            </div>
            <Textarea aria-label="Message" value={req.message} onChange={(e) => setReq({ ...req, message: e.target.value })} />
            <div className="flex gap-2">
              <Button variant="outline" loading={busy} onClick={() => run("Demande envoyée", () => apiClient.post(`${base}/demandes`, { ...req, dueDate: req.dueDate || null }))}>
                Envoyer la demande
              </Button>
              {d.status === "EN_ATTENTE" && (
                <Button variant="outline" loading={busy} onClick={() => run("Instruction reprise", () => apiClient.post(`${base}/reprise`, {}))}>
                  Reprendre l&apos;instruction
                </Button>
              )}
            </div>
          </Section>
          <Section title="Grille des signaux d'alerte (Annexe 3)" description="Pour chaque signal coché : explication de l'entreprise et appréciation. « Vérifiée » est impossible tant qu'un signal coché reste sans appréciation.">
            <Button variant="ghost" size="sm" onClick={() => run("Signaux recalculés", () => apiClient.post(`${base}/signaux/recalcul`, {}))}>
              Recalculer les signaux automatiques
            </Button>
            <ul className="space-y-3">
              {signals.map((s, i) => (
                <li key={s.code} className={`rounded-xl border p-3 ${s.checked && !s.appreciation.trim() ? "border-warning" : "border-border"}`}>
                  <label className="flex items-start gap-2 text-sm font-medium">
                    <input type="checkbox" className="mt-1" checked={s.checked} onChange={(e) => setSignals(signals.map((x, n) => (n === i ? { ...x, checked: e.target.checked } : x)))} />
                    <span>
                      {s.label} {s.automatic && <Badge tone="primary">calculé</Badge>} {!s.annex3 && <Badge tone="muted">hors Annexe 3</Badge>}
                      {s.autoDetected && <span className="block text-xs font-normal text-warning">Proposé : {s.autoDetail}</span>}
                      <span className="block text-xs font-normal text-muted-foreground">À vérifier : {s.checks}</span>
                    </span>
                  </label>
                  {s.checked && (
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <Textarea aria-label={`Explication de l'entreprise : ${s.label}`} placeholder="Explication fournie par l'entreprise" value={s.companyExplanation} onChange={(e) => setSignals(signals.map((x, n) => (n === i ? { ...x, companyExplanation: e.target.value } : x)))} />
                      <Textarea aria-label={`Appréciation : ${s.label}`} placeholder="Appréciation de l'agent" value={s.appreciation} onChange={(e) => setSignals(signals.map((x, n) => (n === i ? { ...x, appreciation: e.target.value } : x)))} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <Button
              loading={busy}
              onClick={() => run("Grille enregistrée", () => apiClient.put(`${base}/signaux`, { checks: signals.map((s) => ({ code: s.code, checked: s.checked, companyExplanation: s.companyExplanation, appreciation: s.appreciation })) }))}
            >
              Enregistrer la grille
            </Button>
          </Section>
          <Section title="Comptes rendus" description="Contrôle documentaire, recoupements (RCCM, ITIE-RDC), entretien avec les bénéficiaires effectifs congolais, visite éventuelle.">
            {(
              [
                ["documentaryReview", "Contrôle documentaire"],
                ["crossChecks", "Recoupements"],
                ["interviewReport", "Compte rendu d'entretien"],
                ["visitReport", "Compte rendu de visite"],
              ] as const
            ).map(([k, l]) => (
              <div key={k}>
                <Label htmlFor={`instr-${k}`}>{l}</Label>
                <Textarea id={`instr-${k}`} value={instr[k]} onChange={(e) => setInstr({ ...instr, [k]: e.target.value })} />
              </div>
            ))}
            <Button variant="outline" loading={busy} onClick={() => run("Comptes rendus enregistrés", () => apiClient.put(`${base}/instruction`, instr))}>
              Enregistrer
            </Button>
          </Section>
          <Section title="Prête-nom établi" description="Les parts d'une personne marquée « prête-nom établi » sont exclues des trois indicateurs (Art. 16).">
            <ul className="space-y-2 text-sm">
              {d.content.persons.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {personName(p)} {p.nomineeEstablished && <Badge tone="danger">prête-nom établi</Badge>}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const motivation = window.prompt("Motivation (entretien, pièces) :") ?? "";
                      if (motivation) void run("Marquage enregistré, indicateurs recalculés", () => apiClient.post(`${base}/prete-nom`, { personId: p.id, established: !p.nomineeEstablished, motivation }));
                    }}
                  >
                    {p.nomineeEstablished ? "Retirer le marquage" : "Marquer « prête-nom établi »"}
                  </Button>
                </li>
              ))}
            </ul>
          </Section>
          <Section title="Secteur retenu par la Cellule" description="Contrôlé au regard de l'activité principale inscrite au RCCM ; en cas d'activités multiples, le seuil le plus élevé s'applique sauf justification contraire.">
            <div className="grid gap-2 sm:grid-cols-2">
              <Select aria-label="Secteur retenu" value={sector.code} onChange={(e) => setSector({ ...sector, code: e.target.value })}>
                <option value="">Secteur déclaré par l&apos;entreprise</option>
                {(sectors.data?.sectors ?? []).map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.label}
                  </option>
                ))}
              </Select>
              <Input aria-label="Motivation" placeholder="Motivation" value={sector.reason} onChange={(e) => setSector({ ...sector, reason: e.target.value })} />
            </div>
            <AnnexError query={sectors} message="La liste des secteurs n'a pas pu être chargée." />
            <Button variant="outline" size="sm" loading={busy} onClick={() => run("Secteur enregistré", () => apiClient.post(`${base}/secteur`, sector))}>
              Enregistrer le secteur
            </Button>
          </Section>
        </>
      )}
      {d.status === "EN_INSTRUCTION" && (
        <Section title="Proposition de décision" description={`Proposition indicative du calcul : ${d.computation.suggestedOutcome ? OUTCOME_LABELS[d.computation.suggestedOutcome] : "-"}. Toutes les pièces doivent avoir été contrôlées.`}>
          <Select aria-label="Issue proposée" value={proposal.outcome} onChange={(e) => setProposal({ ...proposal, outcome: e.target.value as Outcome })}>
            {(["VERIFIEE", "VERIFIEE_RESERVES", "NON_VERIFIEE", "REJETEE"] as Outcome[]).map((o) => (
              <option key={o} value={o}>
                {OUTCOME_LABELS[o]}
              </option>
            ))}
          </Select>
          <Textarea aria-label="Motivation" placeholder="Motivation" value={proposal.motivation} onChange={(e) => setProposal({ ...proposal, motivation: e.target.value })} />
          {proposal.outcome === "VERIFIEE_RESERVES" && (
            <div className="grid gap-2 sm:grid-cols-2">
              <Input aria-label="Point à régulariser" placeholder="Point à régulariser" value={proposal.reserveText} onChange={(e) => setProposal({ ...proposal, reserveText: e.target.value })} />
              <Input aria-label="Délai de régularisation" type="date" value={proposal.reserveDeadline} onChange={(e) => setProposal({ ...proposal, reserveDeadline: e.target.value })} />
            </div>
          )}
          <Button loading={busy} onClick={() => run("Proposition transmise au Responsable", () => apiClient.post(`${base}/proposition`, { ...proposal, reserveDeadline: proposal.reserveDeadline || null }))}>
            Proposer
          </Button>
        </Section>
      )}
    </div>
  );
}

function PiecesInternal({ d }: { d: Detail }) {
  const { run } = useAction();
  const { push } = useToast();
  const active = d.status === "EN_INSTRUCTION" || d.status === "EN_ATTENTE";
  return (
    <Section title="Contrôle documentaire des pièces" description="Chaque lecture d'une pièce est journalisée.">
      <ul className="divide-y divide-border text-sm">
        {d.pieces.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              {p.kindLabel} · {p.originalName} {p.identityStorage && <Badge tone="muted">espace des pièces d&apos;identité</Badge>}
            </span>
            <span className="flex flex-wrap gap-1">
              <Button variant="ghost" size="sm" onClick={() => downloadFile(`/propriete-reelle/pieces/${p.id}/fichier`, p.originalName ?? "piece").catch((e) => push({ title: "Lecture impossible", description: errorMessage(e), variant: "error" }))}>
                Lire
              </Button>
              {active &&
                (["CONFORME", "NON_CONFORME"] as const).map((s) => (
                  <Button key={s} size="sm" variant={p.controlStatus === s ? "primary" : "outline"} onClick={() => run("Pièce contrôlée", () => apiClient.post(`/registre/pieces/${p.id}/controle`, { status: s }))}>
                    {s === "CONFORME" ? "Conforme" : "Non conforme"}
                  </Button>
                ))}
              {!active && <Badge tone="muted">{p.controlLabel}</Badge>}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function CommitteeActions({ d }: { d: Detail }) {
  const { busy, run } = useAction();
  const appeal = d.appeals?.find((a) => a.status === "DEPOSE");
  const [form, setForm] = useState({ outcome: "CONFIRMEE", newOutcome: "", motivation: "" });
  if (!appeal) return null;
  return (
    <Section title="Comité de recours : décision motivée" description="Le Comité accède en lecture aux seuls dossiers en recours.">
      <p className="whitespace-pre-line text-sm">Motifs du recours ({formatDateTime(appeal.filedAt)}) : {appeal.grounds}</p>
      <Select aria-label="Décision" value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value })}>
        <option value="CONFIRMEE">Décision confirmée</option>
        <option value="REFORMEE">Décision réformée</option>
      </Select>
      {form.outcome === "REFORMEE" && !appeal.measureId && (
        <Select aria-label="Issue retenue" value={form.newOutcome} onChange={(e) => setForm({ ...form, newOutcome: e.target.value })}>
          <option value="">Issue retenue</option>
          {Object.entries(OUTCOME_LABELS).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
      )}
      <Textarea aria-label="Motivation" value={form.motivation} onChange={(e) => setForm({ ...form, motivation: e.target.value })} />
      <Button loading={busy} onClick={() => run("Décision du Comité notifiée", () => apiClient.post(`/registre/recours/${appeal.id}/decision`, form))}>
        Statuer
      </Button>
    </Section>
  );
}

export function AppealsPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["registre", "recours"], queryFn: async () => (await apiClient.get<{ results: { id: string; declarationId: string; fileNumber: string; company: string; status: string; filedAt: string; outcome: string | null }[] }>("/registre/recours")).data!.results });
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold text-heading">Recours</h1>
      {isError && !data ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : !data?.length ? (
        <EmptyState title="Aucun recours" />
      ) : (
        <ul className="divide-y divide-border text-sm">
          {data.map((a) => (
            <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2">
              <Link className="text-primary-700 hover:underline" href={`${REGISTRY_BASE}/dossiers/${a.declarationId}`}>
                {a.company} ({a.fileNumber})
              </Link>
              <span>
                {formatDateTime(a.filedAt)} · <Badge tone={a.status === "DEPOSE" ? "warning" : "success"}>{a.status === "DEPOSE" ? "À statuer" : `Décidé (${a.outcome === "REFORMEE" ? "réformée" : "confirmée"})`}</Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface CompanyRow {
  id: string;
  name: string;
  rccm: string;
  fileNumber: string;
  suspended: boolean;
  isExample: boolean;
  outcomeLabel: string | null;
  measures: { id: string; kindLabel: string; step: string; stepLabel: string; observationsDeadline: string | null; observations: string }[];
}

export function CompaniesPage() {
  const { busy, run } = useAction();
  const { data, isError, error, refetch } = useQuery({ queryKey: ["registre", "entreprises"], queryFn: async () => (await apiClient.get<{ results: CompanyRow[] }>("/registre/entreprises")).data!.results });
  const [measure, setMeasure] = useState<Record<string, { kind: string; facts: string; targetOutcome: string; exclusionUntil: string }>>({});
  const [decision, setDecision] = useState<Record<string, string>>({});
  const [tx, setTx] = useState<Record<string, { authority: string; reference: string; requestDate: string; scope: string; discretion: boolean; file: File | null }>>({});
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold text-heading">Entreprises, mesures et transmissions</h1>
      <p className="max-w-3xl text-sm text-muted-foreground">
        Le système ne prononce aucune mesure automatiquement. Suspension, retrait et exclusion suivent trois étapes enregistrées : notification des faits, quinze jours d&apos;observations, décision motivée (Art. 24 et 25).
      </p>
      {isError && !data && <LoadError error={error} onRetry={() => void refetch()} />}
      {(data ?? []).map((c) => {
        const m = measure[c.id] ?? { kind: "RAPPEL", facts: "", targetOutcome: "", exclusionUntil: "" };
        const t = tx[c.id] ?? { authority: "", reference: "", requestDate: "", scope: "", discretion: false, file: null };
        return (
          <details key={c.id} id={c.id} className="rounded-xl border border-border p-4">
            <summary className="cursor-pointer text-sm font-semibold">
              {c.name} ({c.fileNumber}) · {c.outcomeLabel ?? "sans décision"} {c.suspended && <Badge tone="danger">Attestation suspendue</Badge>} {c.isExample && <Badge tone="muted">EXEMPLE</Badge>}
            </summary>
            <div className="mt-3 space-y-4">
              {c.measures.map((x) => (
                <div key={x.id} className="rounded-lg border border-border p-3 text-sm">
                  <p className="font-medium">
                    {x.kindLabel} · {x.stepLabel}
                  </p>
                  {x.observations && <p>Observations : {x.observations}</p>}
                  {(x.step === "FAITS_NOTIFIES" || x.step === "OBSERVATIONS_RECUES") && (
                    <div className="mt-2 space-y-2">
                      <p className="text-xs text-muted-foreground">Décision possible après les observations ou après le {formatDate(x.observationsDeadline)}.</p>
                      <Textarea aria-label="Motivation de la décision" value={decision[x.id] ?? ""} onChange={(e) => setDecision({ ...decision, [x.id]: e.target.value })} />
                      <div className="flex gap-2">
                        <Button size="sm" loading={busy} onClick={() => run("Mesure prononcée", () => apiClient.post(`/registre/mesures/${x.id}/decision`, { apply: true, motivation: decision[x.id] ?? "" }))}>
                          Prononcer la mesure
                        </Button>
                        <Button size="sm" variant="outline" loading={busy} onClick={() => run("Procédure close sans mesure", () => apiClient.post(`/registre/mesures/${x.id}/decision`, { apply: false, motivation: decision[x.id] ?? "" }))}>
                          Clore sans mesure
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              <div className="space-y-2">
                <p className="text-sm font-medium">Engager une mesure</p>
                <Select aria-label="Mesure" value={m.kind} onChange={(e) => setMeasure({ ...measure, [c.id]: { ...m, kind: e.target.value } })}>
                  {Object.entries(MEASURE_KINDS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </Select>
                {m.kind === "STATUT" && (
                  <Select aria-label="Statut" value={m.targetOutcome} onChange={(e) => setMeasure({ ...measure, [c.id]: { ...m, targetOutcome: e.target.value } })}>
                    <option value="">Choisir</option>
                    <option value="VERIFIEE_RESERVES">Vérifiée avec réserves</option>
                    <option value="EN_ATTENTE">En attente</option>
                  </Select>
                )}
                {m.kind === "EXCLUSION" && <Input aria-label="Exclusion jusqu'au" type="date" value={m.exclusionUntil} onChange={(e) => setMeasure({ ...measure, [c.id]: { ...m, exclusionUntil: e.target.value } })} />}
                <Textarea aria-label="Faits reprochés" placeholder="Faits reprochés" value={m.facts} onChange={(e) => setMeasure({ ...measure, [c.id]: { ...m, facts: e.target.value } })} />
                <Button size="sm" variant="outline" loading={busy} onClick={() => run(["SUSPENSION", "RETRAIT", "EXCLUSION"].includes(m.kind) ? "Faits notifiés : délai d'observations ouvert" : "Mesure prononcée", () => apiClient.post(`/registre/entreprises/${c.id}/mesures`, { ...m, targetOutcome: m.targetOutcome || "", exclusionUntil: m.exclusionUntil || null }))}>
                  {["SUSPENSION", "RETRAIT", "EXCLUSION"].includes(m.kind) ? "Notifier les faits" : "Prononcer"}
                </Button>
                {c.suspended && (
                  <Button size="sm" variant="ghost" onClick={() => {
                    const motivation = window.prompt("Motif de la levée :") ?? "";
                    if (motivation) void run("Suspension levée", () => apiClient.post(`/registre/entreprises/${c.id}/levee-suspension`, { motivation }));
                  }}>
                    Lever la suspension
                  </Button>
                )}
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium">Transmission à une autorité (demande écrite et motivée)</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Input aria-label="Autorité" placeholder="Autorité" value={t.authority} onChange={(e) => setTx({ ...tx, [c.id]: { ...t, authority: e.target.value } })} />
                  <Input aria-label="Référence" placeholder="Référence" value={t.reference} onChange={(e) => setTx({ ...tx, [c.id]: { ...t, reference: e.target.value } })} />
                  <Input aria-label="Date de la demande" type="date" value={t.requestDate} onChange={(e) => setTx({ ...tx, [c.id]: { ...t, requestDate: e.target.value } })} />
                </div>
                <Textarea aria-label="Périmètre" placeholder="Périmètre demandé" value={t.scope} onChange={(e) => setTx({ ...tx, [c.id]: { ...t, scope: e.target.value } })} />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={t.discretion} onChange={(e) => setTx({ ...tx, [c.id]: { ...t, discretion: e.target.checked } })} /> Obligation de discrétion (masquée dans le journal visible par la MPME)
                </label>
                <input aria-label="Demande reçue (PDF, JPG ou PNG)" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setTx({ ...tx, [c.id]: { ...t, file: e.target.files?.[0] ?? null } })} />
                <Button
                  size="sm"
                  variant="outline"
                  loading={busy}
                  onClick={() =>
                    run("Export scellé généré et journalisé", () => {
                      const f = new FormData();
                      f.append("authority", t.authority);
                      f.append("reference", t.reference);
                      f.append("requestDate", t.requestDate);
                      f.append("scope", t.scope);
                      f.append("discretion", String(t.discretion));
                      if (t.file) f.append("file", t.file);
                      return apiClient.upload(`/registre/entreprises/${c.id}/transmissions`, f);
                    })
                  }
                >
                  Enregistrer et générer l&apos;export scellé
                </Button>
              </div>
              <Button size="sm" variant="ghost" onClick={() => {
                const date = window.prompt("Date de fin de la relation (AAAA-MM-JJ) :") ?? "";
                if (date) void run("Fin de relation enregistrée (conservation de 5 ans)", () => apiClient.post(`/registre/entreprises/${c.id}/fin-de-relation`, { endedOn: date }));
              }}>
                Enregistrer la fin de la relation
              </Button>
            </div>
          </details>
        );
      })}
      <TransmissionsList />
    </div>
  );
}

function TransmissionsList() {
  const { push } = useToast();
  const { data, isError, error, refetch } = useQuery({ queryKey: ["registre", "transmissions"], queryFn: async () => (await apiClient.get<{ results: { id: string; company: string; authority: string; reference: string; discretion: boolean; exportSha256: string; createdAt: string }[] }>("/registre/transmissions")).data!.results });
  if (isError && !data) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!data?.length) return null;
  return (
    <Section title="Transmissions aux autorités">
      <ul className="divide-y divide-border text-sm">
        {data.map((t) => (
          <li key={t.id} className="flex flex-wrap justify-between gap-2 py-2">
            <span>
              {formatDateTime(t.createdAt)} · {t.company} · {t.authority} ({t.reference}) {t.discretion && <Badge tone="muted">discrétion</Badge>}
              <span className="block font-mono text-xs text-muted-foreground">SHA-256 {t.exportSha256}</span>
            </span>
            <Button size="sm" variant="ghost" onClick={() => downloadFile(`/registre/transmissions/${t.id}/export`, "transmission.pdf").catch((e) => push({ title: "Téléchargement impossible", description: errorMessage(e), variant: "error" }))}>
              <Download className="h-4 w-4" aria-hidden /> Export scellé
            </Button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function SettingsPage() {
  const { busy, run } = useAction();
  const thresholds = useQuery({ queryKey: ["registre", "seuils"], queryFn: async () => (await apiClient.get<{ results: { id: string; code: string; label: string; naturalPerson: string | null; workers: string | null; generalRule: boolean; sectorLegislation: boolean; validFrom: string; validTo: string | null; changeReason: string }[] }>("/registre/seuils")).data! });
  const parameters = useQuery({ queryKey: ["registre", "parametres"], queryFn: async () => (await apiClient.get<{ result: Record<string, string> }>("/registre/parametres")).data!.result });
  const signals = useQuery({ queryKey: ["registre", "signaux"], queryFn: async () => (await apiClient.get<{ results: { code: string; label: string; automatic: boolean; annex3: boolean; active: boolean }[] }>("/registre/signaux")).data!.results });
  const agents = useQuery({ queryKey: ["registre", "agents"], queryFn: async () => (await apiClient.get<{ results: { id: string; name: string; independentOfInvestments: boolean }[] }>("/registre/agents")).data!.results });
  const [edit, setEdit] = useState({ code: "", naturalPersonThreshold: "", workerThreshold: "", validFrom: "", changeReason: "" });
  const [values, setValues] = useState<Record<string, string>>({});
  const current = (thresholds.data?.results ?? []).filter((t) => !t.validTo);
  const reads = [thresholds, parameters, signals, agents];
  const failed = reads.find((q) => q.isError && q.data === undefined);
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold text-heading">Paramètres du Registre</h1>
      {failed && <LoadError error={failed.error} onRetry={() => reads.forEach((q) => void q.refetch())} />}
      <Section title="Table des seuils de l'Art. 22 (seuils_art22)" description="Annexe 5 du règlement. Modifiable par le Responsable du Registre seulement, avec historique, pour suivre les décrets d'application.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-1 font-medium">Secteur</th>
                <th className="py-1 font-medium">Personnes physiques congolaises</th>
                <th className="py-1 font-medium">Travailleurs congolais</th>
                <th className="py-1 font-medium">En vigueur depuis</th>
              </tr>
            </thead>
            <tbody>
              {current.map((t) => (
                <tr key={t.id} className="border-t border-border">
                  <td className="py-1.5">{t.label}</td>
                  <td className="py-1.5">{t.sectorLegislation ? "seuil fixé par la législation sectorielle" : pct(t.naturalPerson)}</td>
                  <td className="py-1.5">{t.workers ? `${pct(t.workers)}${t.generalRule ? " (règle générale)" : ""}` : "-"}</td>
                  <td className="py-1.5">{formatDate(t.validFrom)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid gap-2 sm:grid-cols-5">
          <Select aria-label="Rubrique" value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value })}>
            <option value="">Rubrique</option>
            {current.map((t) => (
              <option key={t.code} value={t.code}>
                {t.label}
              </option>
            ))}
          </Select>
          <Input aria-label="Seuil personnes physiques" placeholder="Personnes physiques %" value={edit.naturalPersonThreshold} onChange={(e) => setEdit({ ...edit, naturalPersonThreshold: e.target.value })} />
          <Input aria-label="Seuil travailleurs" placeholder="Travailleurs %" value={edit.workerThreshold} onChange={(e) => setEdit({ ...edit, workerThreshold: e.target.value })} />
          <Input aria-label="Date d'effet" type="date" value={edit.validFrom} onChange={(e) => setEdit({ ...edit, validFrom: e.target.value })} />
          <Input aria-label="Texte fondant la modification" placeholder="Décret, arrêté…" value={edit.changeReason} onChange={(e) => setEdit({ ...edit, changeReason: e.target.value })} />
        </div>
        <Button
          variant="outline"
          loading={busy}
          disabled={!edit.code}
          onClick={() => {
            const old = current.find((t) => t.code === edit.code);
            return run("Nouvelle version enregistrée", () =>
              apiClient.post("/registre/seuils", {
                code: edit.code,
                naturalPersonThreshold: edit.naturalPersonThreshold || old?.naturalPerson || null,
                workerThreshold: edit.workerThreshold || old?.workers || null,
                workerGeneralRule: old?.generalRule ?? false,
                sectorLegislation: old?.sectorLegislation ?? false,
                validFrom: edit.validFrom || null,
                changeReason: edit.changeReason,
              }),
            );
          }}
        >
          Enregistrer une nouvelle version
        </Button>
      </Section>
      <Section title="Paramètres" description="Seuil de déclaration (5 % par défaut, révisable par le Conseil d'Administration), délais.">
        <div className="grid gap-2 sm:grid-cols-3">
          {Object.entries(parameters.data ?? {}).map(([k, v]) => (
            <div key={k}>
              <Label htmlFor={`param-${k}`}>{k}</Label>
              <Input id={`param-${k}`} value={values[k] ?? v} onChange={(e) => setValues({ ...values, [k]: e.target.value })} />
            </div>
          ))}
        </div>
        <Button variant="outline" loading={busy} onClick={() => run("Paramètres enregistrés", () => apiClient.put("/registre/parametres", { values }))}>
          Enregistrer les paramètres
        </Button>
      </Section>
      <Section title="Agents « sans lien avec les investissements »" description="Seuls ces agents peuvent instruire un dossier déclarant une participation de GCL Group SAS (Art. 18).">
        <ul className="space-y-1 text-sm">
          {(agents.data ?? []).map((a) => (
            <li key={a.id}>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={a.independentOfInvestments} onChange={(e) => run("Agent mis à jour", () => apiClient.put(`/registre/agents/${a.id}`, { independentOfInvestments: e.target.checked }))} />
                {a.name}
              </label>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Grille des signaux d'alerte">
        <ul className="space-y-1 text-sm">
          {(signals.data ?? []).map((s) => (
            <li key={s.code}>
              {s.label} {s.automatic && <Badge tone="primary">calculé</Badge>} {!s.annex3 && <Badge tone="muted">hors Annexe 3</Badge>}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

export function StatsPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["registre", "statistiques"], queryFn: async () => (await apiClient.get<{ byStatus: { label: string; count: number }[]; byOutcome: { label: string; count: number }[]; averageBusinessDays: number | null; pcrBySector: { sector: string; count: number | string; averagePcr: string | null }[]; signals: { label: string; count: number }[]; note: string }>("/registre/statistiques")).data! });
  if (isError && !data) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (isLoading || !data) return <Skeleton className="h-40 w-full" />;
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold text-heading">Statistiques agrégées</h1>
      <p className="text-sm text-muted-foreground">{data.note}</p>
      <Section title="Dossiers par statut">
        <ul className="text-sm">{data.byStatus.map((s) => <li key={s.label}>{s.label} : {s.count}</li>)}</ul>
        <ul className="text-sm">{data.byOutcome.map((s) => <li key={s.label}>{s.label} : {s.count}</li>)}</ul>
        <p className="text-sm">Délai moyen d&apos;instruction : {data.averageBusinessDays ?? "-"} jours ouvrés.</p>
      </Section>
      <Section title="PCR moyenne par secteur">
        <ul className="text-sm">{data.pcrBySector.map((s) => <li key={s.sector}>{s.sector} : {s.averagePcr ? pct(s.averagePcr) : "masqué"} ({s.count} entreprise(s))</li>)}</ul>
      </Section>
      <Section title="Signaux cochés par type">
        <ul className="text-sm">{data.signals.map((s) => <li key={s.label}>{s.label} : {s.count}</li>)}</ul>
      </Section>
    </div>
  );
}

export function JournalPage() {
  const { busy, run } = useAction();
  const { data, isError, error, refetch } = useQuery({ queryKey: ["registre", "journal"], queryFn: async () => (await apiClient.get<{ entries: { sequence: number; at: string; actorRoles: string[]; action: string; objectType: string; discreet: boolean; entryHash: string }[]; verifications: { intact: boolean; verifiedAt: string; brokenAtSequence: number | null }[] }>("/registre/journal")).data! });
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold text-heading">Journal d&apos;audit chaîné</h1>
      {isError && !data && <LoadError error={error} onRetry={() => void refetch()} />}
      <p className="text-sm text-muted-foreground">Ajout seul : chaque entrée contient l&apos;empreinte de la précédente ; une vérification d&apos;intégrité est lancée chaque nuit.</p>
      <Button variant="outline" loading={busy} onClick={() => run("Vérification effectuée", () => apiClient.post("/registre/journal/verification", {}))}>
        Vérifier l&apos;intégrité maintenant
      </Button>
      <ul className="text-sm">{(data?.verifications ?? []).slice(0, 5).map((v, i) => <li key={i}>{formatDateTime(v.verifiedAt)} · {v.intact ? "intègre" : `altération à l'entrée n° ${v.brokenAtSequence}`}</li>)}</ul>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-xs">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="py-1">N°</th>
              <th className="py-1">Date</th>
              <th className="py-1">Rôles</th>
              <th className="py-1">Action</th>
              <th className="py-1">Empreinte</th>
            </tr>
          </thead>
          <tbody>
            {(data?.entries ?? []).map((e) => (
              <tr key={e.sequence} className="border-t border-border">
                <td className="py-1">{e.sequence}</td>
                <td className="py-1">{formatDateTime(e.at)}</td>
                <td className="py-1">{e.actorRoles.join(", ") || "système"}</td>
                <td className="py-1">
                  {e.action} {e.discreet && <Badge tone="muted">discrétion</Badge>}
                </td>
                <td className="py-1 font-mono">{e.entryHash.slice(0, 16)}…</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function HabilitationsPage() {
  const { busy, run } = useAction();
  const [note, setNote] = useState("");
  const { data, isError, error, refetch } = useQuery({ queryKey: ["registre", "habilitations"], queryFn: async () => (await apiClient.get<{ results: { userId: string; name: string; email: string; role: string; status: string; mfaEnabled: boolean; lastLoginAt: string | null; independentOfInvestments: boolean; declaredLinks: number }[]; lastReview: string | null }>("/registre/habilitations")).data! });
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold text-heading">Revue des habilitations</h1>
      {isError && !data && <LoadError error={error} onRetry={() => void refetch()} />}
      <p className="text-sm text-muted-foreground">Revue trimestrielle par le Responsable du Registre. Dernière revue : {formatDateTime(data?.lastReview)}.</p>
      <ul className="divide-y divide-border text-sm">
        {(data?.results ?? []).map((u) => (
          <li key={`${u.userId}-${u.role}`} className="py-2">
            {u.name} ({u.email}) · {u.role} · {u.status} · MFA {u.mfaEnabled ? "active" : "inactive"} · dernière connexion {formatDateTime(u.lastLoginAt)} · liens déclarés : {u.declaredLinks}
          </li>
        ))}
      </ul>
      <Label htmlFor="review-note">Observations de la revue</Label>
      <Textarea id="review-note" value={note} onChange={(e) => setNote(e.target.value)} />
      <Button loading={busy} onClick={() => run("Revue enregistrée", () => apiClient.post("/registre/habilitations", { note }))}>
        Enregistrer la revue
      </Button>
    </div>
  );
}

export function MyLinksPage() {
  const { busy, run } = useAction();
  const ctx = useRegistryContext();
  const [links, setLinks] = useState<{ kind: string; name: string; identifier: string; nature: string }[] | null>(null);
  const rows = links ?? ctx.data?.declaredLinks ?? [];
  // Sans les liens enregistrés, ne rien afficher de modifiable : un envoi les remplacerait.
  if (ctx.isError && !ctx.data) return <LoadError error={ctx.error} onRetry={() => void ctx.refetch()} />;
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold text-heading">Mes liens déclarés</h1>
      <p className="max-w-3xl text-sm text-muted-foreground">
        Déclarez vos liens personnels, familiaux ou d&apos;affaires avec des entreprises ou des personnes (Art. 18). L&apos;affectation d&apos;un dossier présentant un lien déclaré est bloquée.
      </p>
      {rows.map((l, i) => (
        <div key={i} className="grid gap-2 sm:grid-cols-4">
          <Select aria-label="Type de lien" value={l.kind} onChange={(e) => setLinks(rows.map((x, n) => (n === i ? { ...x, kind: e.target.value } : x)))}>
            <option value="ENTREPRISE">Entreprise</option>
            <option value="PERSONNE">Personne</option>
          </Select>
          <Input aria-label="Nom" placeholder="Dénomination ou nom complet" value={l.name} onChange={(e) => setLinks(rows.map((x, n) => (n === i ? { ...x, name: e.target.value } : x)))} />
          <Input aria-label="Identifiant" placeholder="RCCM ou n° de pièce" value={l.identifier} onChange={(e) => setLinks(rows.map((x, n) => (n === i ? { ...x, identifier: e.target.value } : x)))} />
          <Input aria-label="Nature du lien" placeholder="Nature du lien" value={l.nature} onChange={(e) => setLinks(rows.map((x, n) => (n === i ? { ...x, nature: e.target.value } : x)))} />
        </div>
      ))}
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => setLinks([...rows, { kind: "ENTREPRISE", name: "", identifier: "", nature: "" }])}>
          Ajouter un lien
        </Button>
        <Button loading={busy} onClick={() => run("Liens enregistrés", () => apiClient.put("/registre/mes-liens", { links: rows }))}>
          Enregistrer
        </Button>
      </div>
    </div>
  );
}
