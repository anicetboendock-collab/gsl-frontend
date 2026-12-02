"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Ban, Download, FileSignature, Gavel, Megaphone, PlayCircle, Plus, Search, Send, ShieldCheck, Trash2, UserMinus } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import {
  CERTIFICATION_LABELS,
  COLLEGE_LABELS,
  downloadFile,
  formatDateTime,
  toLocalInput,
  type AvailableDossier,
  type CertificationStatus,
  type College,
  type DossierRow,
  type MemberCandidate,
  type SessionDetail,
  type SessionMode,
} from "@/lib/juries";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { HashText } from "@/components/juries/shared";

type OnChange = (detail: SessionDetail) => void;
const EDITABLE = ["PLANIFIEE", "CONVOQUEE", "EN_EVALUATION"];
const DOSSIERS_OPEN = ["PLANIFIEE", "CONVOQUEE"];

/** Exécute une action de l'API et remonte le dossier de session mis à jour. */
function useAction(onChange: OnChange) {
  const { push } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  async function run(key: string, call: () => Promise<{ data?: SessionDetail }>, success: string) {
    setBusy(key);
    try {
      const res = await call();
      if (res.data) onChange(res.data);
      push({ variant: "success", title: success });
      return true;
    } catch (error) {
      push({ variant: "error", title: "Action impossible", description: errorMessage(error) });
      return false;
    } finally {
      setBusy(null);
    }
  }
  return { busy, run };
}

function base(session: SessionDetail) {
  return `/suivi-jurys/sessions/${session.id}`;
}

// --- Planification -----------------------------------------------------------------------------------------------

export function PlanningPanel({ session, onChange }: { session: SessionDetail; onChange: OnChange }) {
  const id = useId();
  const editable = EDITABLE.includes(session.status);
  const initial = () => ({
    title: session.title,
    scheduledAt: toLocalInput(session.scheduledAt),
    endsAt: toLocalInput(session.endsAt),
    mode: session.mode,
    place: session.place,
    videoLink: session.videoLink,
    notes: session.notes,
  });
  const [form, setForm] = useState(initial);
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setForm(initial()), [session.id, session.scheduledAt, session.status]);
  const { busy, run } = useAction(onChange);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (
      await run(
        "save",
        () =>
          apiClient.patch<SessionDetail>(base(session), {
            ...form,
            scheduledAt: new Date(form.scheduledAt).toISOString(),
            endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
          }),
        "Planification enregistrée",
      )
    ) {
      setOpen(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Planification</CardTitle>
          <CardDescription>
            Une replanification après convocation envoie une nouvelle convocation à chaque membre (nouvel accusé de réception).
          </CardDescription>
        </div>
        {editable && (
          <Button type="button" variant="outline" onClick={() => setOpen(true)}>
            Modifier la planification
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title="Modifier la planification"
          description="Une replanification après convocation envoie une nouvelle convocation à chaque membre."
          size="lg"
          locked={busy === "save"}
          footer={
            <>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy === "save"}>
                Annuler
              </Button>
              {editable && (
                <Button type="submit" form="jury-planning-form" loading={busy === "save"}>
                  Enregistrer
                </Button>
              )}
            </>
          }
        >
          <form id="jury-planning-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0 sm:col-span-2">
              <Label htmlFor={`${id}-title`}>Intitulé</Label>
              <Input id={`${id}-title`} value={form.title} disabled={!editable} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </div>
            <div className="min-w-0">
              <Label htmlFor={`${id}-start`}>Début</Label>
              <Input id={`${id}-start`} type="datetime-local" value={form.scheduledAt} disabled={!editable} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} required />
            </div>
            <div className="min-w-0">
              <Label htmlFor={`${id}-end`}>Fin (facultatif)</Label>
              <Input id={`${id}-end`} type="datetime-local" value={form.endsAt} disabled={!editable} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
            </div>
            <div className="min-w-0">
              <Label htmlFor={`${id}-mode`}>Modalité</Label>
              <Select id={`${id}-mode`} value={form.mode} disabled={!editable} onChange={(e) => setForm({ ...form, mode: e.target.value as SessionMode })}>
                <option value="PRESENTIEL">Présentiel</option>
                <option value="VISIO">Visioconférence</option>
              </Select>
            </div>
            {form.mode === "VISIO" ? (
              <div className="min-w-0">
                <Label htmlFor={`${id}-link`}>Lien de visioconférence</Label>
                <Input id={`${id}-link`} type="url" value={form.videoLink} disabled={!editable} onChange={(e) => setForm({ ...form, videoLink: e.target.value })} placeholder="https://…" />
              </div>
            ) : (
              <div className="min-w-0">
                <Label htmlFor={`${id}-place`}>Lieu</Label>
                <Input id={`${id}-place`} value={form.place} disabled={!editable} onChange={(e) => setForm({ ...form, place: e.target.value })} />
              </div>
            )}
            <div className="min-w-0 sm:col-span-2">
              <Label htmlFor={`${id}-notes`}>Notes d&apos;organisation</Label>
              <Textarea id={`${id}-notes`} rows={2} value={form.notes} disabled={!editable} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
          </form>
        </Modal>
        {editable && session.status !== "EN_EVALUATION" && (
          <div className="mt-6 border-t border-border pt-4">
            <Label htmlFor={`${id}-cancel`}>Annuler la session (motif obligatoire)</Label>
            <div className="mt-1 flex flex-col gap-2 sm:flex-row">
              <Input id={`${id}-cancel`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motif de l'annulation" />
              <Button
                variant="danger"
                className="shrink-0"
                loading={busy === "cancel"}
                disabled={reason.trim().length < 5}
                onClick={() => void run("cancel", () => apiClient.post<SessionDetail>(`${base(session)}/statut`, { action: "ANNULER", reason }), "Session annulée")}
              >
                <Ban className="h-4 w-4" aria-hidden /> Annuler la session
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// --- Composition -----------------------------------------------------------------------------------------------

export function CompositionPanel({ session, onChange }: { session: SessionDetail; onChange: OnChange }) {
  const id = useId();
  const editable = EDITABLE.includes(session.status);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<MemberCandidate | null>(null);
  const [college, setCollege] = useState<College>("REFERENT_SCIENTIFIQUE");
  const [organisation, setOrganisation] = useState("");
  const [withdraw, setWithdraw] = useState<Record<string, string>>({});
  const { busy, run } = useAction(onChange);
  const candidates = useQuery({
    queryKey: ["suivi-jurys", "candidats", search],
    queryFn: async () =>
      (await apiClient.get<MemberCandidate[]>(`/suivi-jurys/candidats-membres?search=${encodeURIComponent(search.trim())}`)).data ?? [],
    enabled: editable && search.trim().length >= 2,
  });
  const active = session.members.filter((m) => !m.withdrawnAt);
  const withdrawn = session.members.filter((m) => m.withdrawnAt);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!picked) return;
    const ok = await run(
      "add",
      () => apiClient.post<SessionDetail>(`${base(session)}/membres`, { userId: picked.id, college, organisation }),
      "Membre ajouté",
    );
    if (ok) {
      setPicked(null);
      setSearch("");
      setOrganisation("");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Composition du jury</CardTitle>
        <CardDescription>
          {session.composition.complete ? (
            <span className="inline-flex items-center gap-1 text-success">
              <ShieldCheck className="h-4 w-4" aria-hidden /> Composition complète ({session.composition.votingMembers} membres votants)
            </span>
          ) : (
            <span className="text-danger">Composition incomplète : {session.composition.issues.join(" ; ")}.</span>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <ul className="flex flex-wrap gap-2" aria-label="Colleges requis">
          {session.composition.colleges
            .filter((c) => c.required > 0 || c.present > 0)
            .map((c) => (
              <li key={c.college}>
                <Badge tone={c.present >= c.required ? "success" : "danger"}>
                  {c.label} : {c.present}/{c.required}
                </Badge>
              </li>
            ))}
        </ul>
        {active.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun membre.</p>
        ) : (
          // Liste de fiches plutot qu'un tableau a six colonnes : la carte n'occupe qu'une demi-largeur
          // a partir de 1280 px (grille xl:grid-cols-2), trop etroite pour un tableau lisible. Les
          // quatre etats se repartissent en autant de colonnes que la largeur de la carte le permet.
          <ul className="divide-y divide-border text-sm" data-testid="members-table" aria-label="Membres du jury">
            {active.map((m) => (
              <li key={m.id} className="py-3 first:pt-0 last:pb-0" data-testid="member-row">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-medium [overflow-wrap:anywhere]">
                      {m.user.fullName} {m.isPresident && <Badge tone="primary">Président</Badge>}
                    </p>
                    <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{m.user.email}</p>
                    {m.organisation && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{m.organisation}</p>}
                  </div>
                  {editable && (
                    <div className="flex max-w-full flex-wrap items-center justify-end gap-2">
                      {m.convocation && (
                        <Input
                          aria-label={`Motif du retrait de ${m.user.fullName}`}
                          placeholder="Motif du retrait"
                          value={withdraw[m.id] ?? ""}
                          onChange={(e) => setWithdraw({ ...withdraw, [m.id]: e.target.value })}
                          className="h-8 w-44 max-w-full"
                        />
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={busy === `w-${m.id}`}
                        onClick={() =>
                          void run(
                            `w-${m.id}`,
                            () => apiClient.post<SessionDetail>(`/suivi-jurys/membres/${m.id}/retrait`, { reason: withdraw[m.id] ?? "" }),
                            "Membre retiré",
                          )
                        }
                      >
                        <UserMinus className="h-4 w-4" aria-hidden /> Retirer
                      </Button>
                    </div>
                  )}
                </div>
                <dl className="mt-2 grid gap-x-4 gap-y-2 [grid-template-columns:repeat(auto-fill,minmax(9.5rem,1fr))]">
                  <div className="min-w-0">
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Collège</dt>
                    <dd>
                      {m.collegeLabel}
                      <span className="block text-xs text-muted-foreground">{m.hasVote ? "Voix délibérative" : "Voix consultative"}</span>
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Convocation</dt>
                    <dd>
                      {!m.convocation ? (
                        <Badge tone="muted">Non envoyée</Badge>
                      ) : m.convocation.acknowledgedAt ? (
                        <Badge tone="success">Accusée</Badge>
                      ) : (
                        <Badge tone="warning">En attente d&apos;accusé</Badge>
                      )}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Confidentialité</dt>
                    <dd>{m.confidentialityAt ? <Badge tone="success">Signée</Badge> : <Badge tone="muted">Non signée</Badge>}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Conflits d&apos;intérêts</dt>
                    <dd>
                      {m.coi.complete ? (
                        <Badge tone={m.coi.conflictDossierIds.length ? "warning" : "success"}>
                          {m.coi.conflictDossierIds.length ? `${m.coi.conflictDossierIds.length} conflit(s) déclaré(s)` : "Aucun conflit"}
                        </Badge>
                      ) : (
                        <Badge tone="danger">Déclaration manquante</Badge>
                      )}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        )}
        {withdrawn.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Membres retirés : {withdrawn.map((m) => `${m.user.fullName} (${m.withdrawnReason})`).join(", ")}.
          </p>
        )}
        {editable && (
          <form onSubmit={add} className="space-y-3 rounded-xl border border-dashed border-border p-4">
            <p className="text-sm font-medium">Ajouter un membre</p>
            <div className="min-w-0">
              <Label htmlFor={`${id}-search`}>Rechercher une personne (nom ou e-mail)</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input id={`${id}-search`} className="pl-9" value={search} onChange={(e) => { setSearch(e.target.value); setPicked(null); }} />
              </div>
              {!picked && (candidates.data ?? []).length > 0 && (
                <ul className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-border" role="listbox" aria-label="Personnes trouvées">
                  {(candidates.data ?? []).map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        className="focus-ring w-full px-3 py-2 text-left text-sm hover:bg-surface-muted"
                        onClick={() => {
                          setPicked(c);
                          if (c.suggestedCollege) setCollege(c.suggestedCollege);
                        }}
                      >
                        <span className="font-medium [overflow-wrap:anywhere]">{c.fullName}</span>
                        <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">{c.email}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {picked && <HelpText>Sélection : {picked.fullName}</HelpText>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <Label htmlFor={`${id}-college`}>Collège</Label>
                <Select id={`${id}-college`} value={college} onChange={(e) => setCollege(e.target.value as College)}>
                  {(Object.keys(COLLEGE_LABELS) as College[]).map((c) => (
                    <option key={c} value={c}>{COLLEGE_LABELS[c]}</option>
                  ))}
                </Select>
                {college === "ENTREPRISE_PARTENAIRE" && <HelpText>L&apos;entreprise partenaire dispose toujours d&apos;une voix délibérative.</HelpText>}
              </div>
              <div className="min-w-0">
                <Label htmlFor={`${id}-org`}>Organisation (facultatif)</Label>
                <Input id={`${id}-org`} value={organisation} onChange={(e) => setOrganisation(e.target.value)} />
              </div>
            </div>
            <Button type="submit" disabled={!picked} loading={busy === "add"}>
              <Plus className="h-4 w-4" aria-hidden /> Ajouter au jury
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

// --- Dossiers ----------------------------------------------------------------------------------------------------

export function DossiersPanel({ session, onChange }: { session: SessionDetail; onChange: OnChange }) {
  const id = useId();
  const open = DOSSIERS_OPEN.includes(session.status);
  const [choice, setChoice] = useState("");
  const [title, setTitle] = useState("");
  const { busy, run } = useAction(onChange);
  const available = useQuery({
    queryKey: ["suivi-jurys", "disponibles", session.id, session.dossiers.length],
    queryFn: async () => (await apiClient.get<AvailableDossier[]>(`${base(session)}/dossiers-disponibles`)).data ?? [],
    enabled: open && session.kind !== "BOOTCAMP_NMVF",
  });

  async function add(e: FormEvent) {
    e.preventDefault();
    const body =
      session.kind === "JURY_SPECIAL"
        ? { followUpId: choice }
        : session.kind === "SELECTION_CANDIDATURES"
          ? { applicationId: choice }
          : { title };
    if (await run("add", () => apiClient.post<SessionDetail>(`${base(session)}/dossiers`, body), "Dossier inscrit")) {
      setChoice("");
      setTitle("");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dossiers soumis au jury</CardTitle>
        <CardDescription>
          {session.kind === "JURY_SPECIAL"
            ? "Dossiers du Mémoire-projet dont le livrable final est validé."
            : session.kind === "SELECTION_CANDIDATURES"
              ? "Candidatures soumises aux guichets."
              : "Participants du Bootcamp industriel NMVF."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {session.dossiers.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun dossier inscrit.</p>
        ) : (
          <ul className="divide-y divide-border" data-testid="dossiers-list">
            {session.dossiers.map((d) => (
              <li key={d.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium [overflow-wrap:anywhere]">{d.title}</p>
                  <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{d.candidateName}</p>
                  {d.recusals.length > 0 && (
                    <p className="mt-1 text-xs text-warning">
                      Retrait(s) : {d.recusals.map((r) => `${r.memberName} (${r.reason})`).join(", ")}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {d.hasDocument && (
                    <Button size="sm" variant="outline" onClick={() => void downloadFile(`/suivi-jurys/dossiers/${d.id}/fichier`, "dossier.pdf")}>
                      <Download className="h-4 w-4" aria-hidden /> Pièce
                    </Button>
                  )}
                  {open && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Retirer le dossier ${d.title}`}
                      loading={busy === `rm-${d.id}`}
                      onClick={() => void run(`rm-${d.id}`, () => apiClient.delete<SessionDetail>(`/suivi-jurys/dossiers/${d.id}`), "Dossier retiré")}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {open && (
          <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            {session.kind === "BOOTCAMP_NMVF" ? (
              <div className="min-w-0 flex-1">
                <Label htmlFor={`${id}-title`}>Participant (nom ou libellé)</Label>
                <Input id={`${id}-title`} value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
            ) : (
              <div className="min-w-0 flex-1">
                <Label htmlFor={`${id}-choice`}>Dossier prêt à être évalué</Label>
                <Select id={`${id}-choice`} value={choice} onChange={(e) => setChoice(e.target.value)}>
                  <option value="">
                    {(available.data ?? []).length ? "Choisir un dossier" : "Aucun dossier prêt"}
                  </option>
                  {(available.data ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.candidateName} · {a.guichet} · {a.title}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <Button type="submit" className="shrink-0" loading={busy === "add"} disabled={session.kind === "BOOTCAMP_NMVF" ? !title.trim() : !choice}>
              <Plus className="h-4 w-4" aria-hidden /> Inscrire
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

// --- Convocations et ouverture de l'évaluation --------------------------------------------------------------------

export function WorkflowPanel({ session, onChange }: { session: SessionDetail; onChange: OnChange }) {
  const { busy, run } = useAction(onChange);
  const active = session.members.filter((m) => !m.withdrawnAt);
  const acknowledged = active.filter((m) => m.convocation?.acknowledgedAt).length;
  const declared = active.filter((m) => m.coi.complete).length;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Convocations et préalables</CardTitle>
        <CardDescription>
          Chaque membre accuse réception, signe l&apos;engagement de confidentialité et déclare ses conflits d&apos;intérêts avant
          d&apos;accéder aux dossiers.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-lg bg-surface-muted p-3">
            <dt className="text-xs text-muted-foreground">Convoqués</dt>
            <dd className="text-lg font-semibold tabular-nums">{active.filter((m) => m.convocation).length}/{active.length}</dd>
          </div>
          <div className="rounded-lg bg-surface-muted p-3">
            <dt className="text-xs text-muted-foreground">Accusés de réception</dt>
            <dd className="text-lg font-semibold tabular-nums">{acknowledged}/{active.length}</dd>
          </div>
          <div className="rounded-lg bg-surface-muted p-3">
            <dt className="text-xs text-muted-foreground">Déclarations de conflits</dt>
            <dd className="text-lg font-semibold tabular-nums">{declared}/{active.length}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-2">
          {["PLANIFIEE", "CONVOQUEE", "EN_EVALUATION"].includes(session.status) && (
            <Button
              loading={busy === "conv"}
              disabled={!session.composition.complete || session.dossiers.length === 0}
              onClick={() => void run("conv", () => apiClient.post<SessionDetail>(`${base(session)}/convocations`), "Convocations envoyées")}
            >
              <Send className="h-4 w-4" aria-hidden /> Envoyer les convocations
            </Button>
          )}
          {session.status === "CONVOQUEE" && (
            <Button
              variant="accent"
              loading={busy === "open"}
              onClick={() =>
                void run("open", () => apiClient.post<SessionDetail>(`${base(session)}/statut`, { action: "OUVRIR_EVALUATION" }), "Évaluation ouverte")
              }
            >
              <PlayCircle className="h-4 w-4" aria-hidden /> Ouvrir l&apos;évaluation en ligne
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// --- Notes et délibération ----------------------------------------------------------------------------------------

function DecisionForm({ session, dossier, onChange }: { session: SessionDetail; dossier: DossierRow; onChange: OnChange }) {
  const id = useId();
  const [form, setForm] = useState({ outcome: session.outcomes[0]?.value ?? "", motivation: "", votesFor: "", votesAgainst: "", abstentions: "" });
  const { busy, run } = useAction(onChange);
  const num = (v: string) => (v === "" ? null : Number(v));
  async function submit(e: FormEvent) {
    e.preventDefault();
    await run(
      "dec",
      () =>
        apiClient.post<SessionDetail>(`/suivi-jurys/dossiers/${dossier.id}/deliberation`, {
          outcome: form.outcome,
          motivation: form.motivation,
          votesFor: num(form.votesFor),
          votesAgainst: num(form.votesAgainst),
          abstentions: num(form.abstentions),
        }),
      "Décision enregistrée",
    );
  }
  return (
    <form onSubmit={submit} className="mt-3 grid gap-3 rounded-xl border border-dashed border-border p-3 sm:grid-cols-2">
      <div className="min-w-0">
        <Label htmlFor={`${id}-outcome`}>Décision du jury</Label>
        <Select id={`${id}-outcome`} value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value })}>
          {session.outcomes.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </Select>
      </div>
      <div className="grid min-w-0 grid-cols-3 gap-2">
        {(["votesFor", "votesAgainst", "abstentions"] as const).map((k) => (
          <div key={k} className="min-w-0">
            <Label htmlFor={`${id}-${k}`}>{k === "votesFor" ? "Pour" : k === "votesAgainst" ? "Contre" : "Abst."}</Label>
            <Input id={`${id}-${k}`} type="number" min={0} inputMode="numeric" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
          </div>
        ))}
      </div>
      <div className="min-w-0 sm:col-span-2">
        <Label htmlFor={`${id}-motivation`}>Motivation</Label>
        <Textarea id={`${id}-motivation`} rows={2} value={form.motivation} onChange={(e) => setForm({ ...form, motivation: e.target.value })} required />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" loading={busy === "dec"} disabled={dossier.stats.evaluations < dossier.stats.quorum || form.motivation.trim().length < 5}>
          <Gavel className="h-4 w-4" aria-hidden /> Enregistrer la délibération
        </Button>
        {dossier.stats.evaluations < dossier.stats.quorum && (
          <HelpText>Quorum non atteint : {dossier.stats.evaluations} évaluation(s) sur {dossier.stats.quorum} requises.</HelpText>
        )}
      </div>
    </form>
  );
}

export function EvaluationPanel({ session, onChange }: { session: SessionDetail; onChange: OnChange }) {
  const criteria = session.grid.criteria;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Notes individuelles et délibération</CardTitle>
        <CardDescription>
          Grille version {session.grid.version} : {criteria.map((c) => `${c.label} (/${c.max})`).join(", ")}. Moyenne sur 20, calculée sur les seuls
          membres votants non retirés du dossier.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {session.dossiers.map((d) => (
          <section key={d.id} aria-label={d.title} className="min-w-0">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
              <h3 className="font-medium [overflow-wrap:anywhere]">{d.title}</h3>
              <p className="text-sm tabular-nums text-muted-foreground">
                Moyenne : <strong className="text-foreground">{d.stats.average ? `${d.stats.average}/20` : "-"}</strong> · {d.stats.evaluations}/
                {d.stats.eligibleVoters} évaluation(s)
                {d.stats.excludedEvaluations > 0 && ` · ${d.stats.excludedEvaluations} exclue(s)`}
              </p>
            </div>
            {d.evaluations.length > 0 && (
              <table className="table-stack mt-2 w-full text-sm">
                <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-2 py-1 font-medium">Membre</th>
                    {criteria.map((c) => (
                      <th key={c.code} className="px-2 py-1 font-medium">{c.label}</th>
                    ))}
                    <th className="px-2 py-1 font-medium">Total /20</th>
                  </tr>
                </thead>
                <tbody>
                  {d.evaluations.map((e) => (
                    <tr key={e.memberId} className="border-b border-border last:border-0">
                      <td data-primary className="px-2 py-1">
                        <span className="[overflow-wrap:anywhere]">{e.memberName}</span>{" "}
                        {!e.counted && <Badge tone="warning">Exclue</Badge>}
                        {e.comment && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{e.comment}</p>}
                      </td>
                      {criteria.map((c) => (
                        <td key={c.code} data-label={c.label} className="px-2 py-1 tabular-nums">
                          {e.scores.find((s) => s.criterion === c.code)?.value ?? "-"}
                        </td>
                      ))}
                      <td data-label="Total /20" className="px-2 py-1 font-semibold tabular-nums">{e.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {d.decision ? (
              <p className="mt-2 text-sm">
                <Badge tone="success">{d.decision.outcomeLabel}</Badge>{" "}
                <span className="text-muted-foreground [overflow-wrap:anywhere]">{d.decision.motivation}</span>
              </p>
            ) : (
              session.status === "EN_EVALUATION" && <DecisionForm session={session} dossier={d} onChange={onChange} />
            )}
          </section>
        ))}
      </CardContent>
    </Card>
  );
}

// --- Procès-verbal, publication ------------------------------------------------------------------------------------

export function MinutesPanel({ session, onChange }: { session: SessionDetail; onChange: OnChange }) {
  const { busy, run } = useAction(onChange);
  const minutes = session.minutes;
  const allDecided = session.dossiers.length > 0 && session.dossiers.every((d) => d.decision);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Procès-verbal et publication</CardTitle>
        <CardDescription>
          Le procès-verbal est figé (empreinte SHA-256) puis signé électroniquement par chaque membre ; la personne qui l&apos;a préparé ne le
          signe pas.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!minutes ? (
          session.status === "EN_EVALUATION" && (
            <Button
              loading={busy === "pv"}
              disabled={!allDecided}
              onClick={() => void run("pv", () => apiClient.post<SessionDetail>(`${base(session)}/pv`), "Procès-verbal préparé")}
            >
              <FileSignature className="h-4 w-4" aria-hidden /> Préparer le procès-verbal
            </Button>
          )
        ) : (
          <>
            <div className="space-y-1 text-sm">
              <p>
                <strong>{minutes.number}</strong> préparé par {minutes.preparedBy.fullName} le {formatDateTime(minutes.createdAt)}.
              </p>
              <p className="text-xs text-muted-foreground">Empreinte SHA-256 du contenu :</p>
              <HashText value={minutes.contentHash} />
            </div>
            <ul className="divide-y divide-border text-sm" aria-label="Signataires" data-testid="signers">
              {minutes.requiredSigners.map((s) => {
                const sig = minutes.signatures.find((x) => x.memberId === s.memberId);
                return (
                  <li key={s.memberId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="[overflow-wrap:anywhere]">{s.fullName}</span>
                    {sig ? <Badge tone="success">Signé le {formatDateTime(sig.signedAt)}</Badge> : <Badge tone="warning">En attente</Badge>}
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => void downloadFile(`${base(session)}/pv/fichier`, `${minutes.number}.pdf`)}>
                <Download className="h-4 w-4" aria-hidden /> Procès-verbal (PDF)
              </Button>
              {session.status === "PV_SIGNE" && (
                <Button
                  variant="accent"
                  loading={busy === "pub"}
                  onClick={() => void run("pub", () => apiClient.post<SessionDetail>(`${base(session)}/publication`), "Décisions publiées")}
                >
                  <Megaphone className="h-4 w-4" aria-hidden /> Publier les décisions
                </Button>
              )}
            </div>
            {session.status === "PUBLIEE" && (
              <p className="text-sm text-success">
                Décisions publiées le {formatDateTime(session.publishedAt)}
                {session.kind === "JURY_SPECIAL" &&
                  " : visibles de l'étudiant, de l'entreprise partenaire et du responsable du suivi du Mémoire-projet."}
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// --- Certification -------------------------------------------------------------------------------------------------

export function CertificationPanel({ session, onChange }: { session: SessionDetail; onChange: OnChange }) {
  const id = useId();
  const cert = session.certification;
  const [form, setForm] = useState({ firm: cert?.firm ?? "", status: cert?.status ?? "A_TRANSMETTRE", dueDate: cert?.dueDate ?? "", comment: "" });
  const [file, setFile] = useState<File | null>(null);
  const [certOpen, setCertOpen] = useState(false);
  const { busy, run } = useAction(onChange);
  const { push } = useToast();
  useEffect(() => {
    if (cert) setForm({ firm: cert.firm, status: cert.status, dueDate: cert.dueDate, comment: "" });
  }, [cert]);
  if (!cert) return null;
  const closed = ["CERTIFIE", "CERTIFIE_RESERVES", "REFUSE"].includes(cert.status);

  async function save(e: FormEvent) {
    e.preventDefault();
    let reportDocumentId: string | undefined;
    if (file) {
      try {
        const data = new FormData();
        data.append("file", file);
        data.append("confidentiality", "CONFIDENTIAL");
        reportDocumentId = (await apiClient.upload<{ id: string }>("/documents", data)).data!.id;
      } catch (error) {
        push({ variant: "error", title: "Téléversement impossible", description: errorMessage(error) });
        return;
      }
    }
    if (await run("cert", () => apiClient.put<SessionDetail>(`${base(session)}/certification`, { ...form, reportDocumentId }), "Certification mise à jour")) {
      setFile(null);
      setCertOpen(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>Certification des résultats</CardTitle>
          <CardDescription>
            Cabinet indépendant : {cert.firm} · échéance {formatDate(cert.dueDate)}{" "}
            {cert.overdue && <Badge tone="danger">En retard</Badge>}
          </CardDescription>
        </div>
        {!closed && (
          <Button type="button" size="sm" variant="outline" onClick={() => setCertOpen(true)}>
            Mettre à jour la certification
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <ol className="space-y-1 text-sm" aria-label="Historique de la certification">
          {cert.events.map((ev, i) => (
            <li key={i} className="flex flex-wrap gap-x-2">
              <span className="text-muted-foreground">{formatDateTime(ev.createdAt)}</span>
              <span className="font-medium">{ev.statusLabel}</span>
              {ev.comment && <span className="[overflow-wrap:anywhere]">· {ev.comment}</span>}
              <span className="text-xs text-muted-foreground">({ev.actor})</span>
            </li>
          ))}
        </ol>
        {cert.hasReport && (
          <Button variant="outline" size="sm" onClick={() => void downloadFile(`${base(session)}/certification/rapport`, "rapport-cabinet.pdf")}>
            <Download className="h-4 w-4" aria-hidden /> Rapport du cabinet
          </Button>
        )}
        <Modal
          open={certOpen}
          onClose={() => setCertOpen(false)}
          title="Certification des résultats"
          size="lg"
          locked={busy === "cert"}
          footer={
            <>
              <Button type="button" variant="outline" onClick={() => setCertOpen(false)} disabled={busy === "cert"}>
                Annuler
              </Button>
              <Button type="submit" form="jury-certification-form" loading={busy === "cert"}>
                Enregistrer
              </Button>
            </>
          }
        >
          <form id="jury-certification-form" onSubmit={save} className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <Label htmlFor={`${id}-firm`}>Cabinet</Label>
              <Input id={`${id}-firm`} value={form.firm} onChange={(e) => setForm({ ...form, firm: e.target.value })} />
            </div>
            <div className="min-w-0">
              <Label htmlFor={`${id}-status`}>État</Label>
              <Select id={`${id}-status`} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as CertificationStatus })}>
                {(Object.keys(CERTIFICATION_LABELS) as CertificationStatus[]).map((s) => (
                  <option key={s} value={s}>{CERTIFICATION_LABELS[s]}</option>
                ))}
              </Select>
            </div>
            <div className="min-w-0">
              <Label htmlFor={`${id}-due`}>Échéance</Label>
              <Input id={`${id}-due`} type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </div>
            <div className="min-w-0">
              <Label htmlFor={`${id}-file`}>Rapport du cabinet (PDF)</Label>
              <Input id={`${id}-file`} type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </div>
            <div className="min-w-0 sm:col-span-2">
              <Label htmlFor={`${id}-comment`}>Commentaire</Label>
              <Textarea id={`${id}-comment`} rows={2} value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} />
            </div>
          </form>
        </Modal>
      </CardContent>
    </Card>
  );
}
