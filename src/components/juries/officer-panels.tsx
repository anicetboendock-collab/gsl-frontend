"use client";

import { useEffect, useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Ban, Download, FileSignature, Gavel, Megaphone, Pencil, PlayCircle, Plus, Search, Send, ShieldCheck, Trash2, UserMinus } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import {
  CERTIFICATION_LABELS,
  COLLEGE_LABELS,
  downloadFile,
  formatDateTime,
  sessionPlace,
  toLocalInput,
  type AvailableDossier,
  type CertificationStatus,
  type College,
  type DossierRow,
  type MemberCandidate,
  type MemberRow,
  type SessionDetail,
  type SessionMode,
} from "@/lib/juries";
import {
  hasErrors,
  validateCancellation,
  validateCertification,
  validateDeliberation,
  validateDossierChoice,
  validateMemberPick,
  validateSessionIdentity,
  validateSessionSchedule,
  validateWithdrawal,
  type FieldErrors,
} from "@/lib/juries-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Select, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";
import { ConfirmModal, Field, FormError, ReasonModal } from "@/components/admin-programme/kit";
import { HashText } from "@/components/juries/shared";

type OnChange = (detail: SessionDetail) => void;
const EDITABLE = ["PLANIFIEE", "CONVOQUEE", "EN_EVALUATION"];
const DOSSIERS_OPEN = ["PLANIFIEE", "CONVOQUEE"];

/** Exécute une action de l'API et remonte le dossier de session mis à jour. */
function useAction(onChange: OnChange) {
  const { push } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function run(key: string, call: () => Promise<{ data?: SessionDetail }>, success: string) {
    setBusy(key);
    setError(null);
    try {
      const res = await call();
      if (res.data) onChange(res.data);
      push({ variant: "success", title: success });
      return true;
    } catch (e) {
      setError(errorMessage(e));
      push({ variant: "error", title: "Action impossible", description: errorMessage(e) });
      return false;
    } finally {
      setBusy(null);
    }
  }
  return { busy, error, run, clearError: () => setError(null) };
}

function base(session: SessionDetail) {
  return `/suivi-jurys/sessions/${session.id}`;
}

// --- Planification -----------------------------------------------------------------------------------------------

function PlanningModal({ session, onChange, open, onClose }: { session: SessionDetail; onChange: OnChange; open: boolean; onClose: () => void }) {
  const id = useId();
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
  const [errors, setErrors] = useState<FieldErrors>({});
  const { busy, error, run, clearError } = useAction(onChange);

  useEffect(() => {
    if (open) {
      setForm(initial());
      setErrors({});
      clearError();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function save() {
    const ok = await run(
      "save",
      () =>
        apiClient.patch<SessionDetail>(base(session), {
          ...form,
          scheduledAt: new Date(form.scheduledAt).toISOString(),
          endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
        }),
      "Planification enregistrée",
    );
    if (ok) onClose();
  }

  return (
    <MultiStepModal
      open={open}
      onClose={onClose}
      title="Modifier la planification"
      description="Une replanification après convocation envoie, dans la plateforme, une nouvelle convocation à chaque membre (nouvel accusé de réception)."
      submitLabel="Enregistrer"
      submitting={busy === "save"}
      onSubmit={save}
      steps={[
        {
          id: "identity",
          label: "Intitulé",
          validate: () => {
            const e = validateSessionIdentity(form);
            setErrors(e);
            return !hasErrors(e);
          },
          content: (
            <div className="space-y-4">
              <Field id={`${id}-title`} label="Intitulé" error={errors.title}>
                <Input id={`${id}-title`} value={form.title} aria-invalid={Boolean(errors.title)} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </Field>
              <Field id={`${id}-notes`} label="Notes d'organisation">
                <Textarea id={`${id}-notes`} rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </Field>
            </div>
          ),
        },
        {
          id: "schedule",
          label: "Date et lieu",
          validate: () => {
            const e = validateSessionSchedule(form);
            setErrors(e);
            return !hasErrors(e);
          },
          content: (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id={`${id}-start`} label="Début" error={errors.scheduledAt}>
                <Input id={`${id}-start`} type="datetime-local" value={form.scheduledAt} aria-invalid={Boolean(errors.scheduledAt)} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} />
              </Field>
              <Field id={`${id}-end`} label="Fin (facultatif)" error={errors.endsAt}>
                <Input id={`${id}-end`} type="datetime-local" value={form.endsAt} aria-invalid={Boolean(errors.endsAt)} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
              </Field>
              <Field id={`${id}-mode`} label="Modalité">
                <Select id={`${id}-mode`} value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value as SessionMode })}>
                  <option value="PRESENTIEL">Présentiel</option>
                  <option value="VISIO">Visioconférence</option>
                </Select>
              </Field>
              {form.mode === "VISIO" ? (
                <Field id={`${id}-link`} label="Lien de visioconférence" error={errors.videoLink}>
                  <Input id={`${id}-link`} type="url" value={form.videoLink} placeholder="https://…" aria-invalid={Boolean(errors.videoLink)} onChange={(e) => setForm({ ...form, videoLink: e.target.value })} />
                </Field>
              ) : (
                <Field id={`${id}-place`} label="Lieu">
                  <Input id={`${id}-place`} value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} />
                </Field>
              )}
              <div className="sm:col-span-2">
                <FormError message={error} />
              </div>
            </div>
          ),
        },
      ]}
    />
  );
}

export function PlanningPanel({ session, onChange }: { session: SessionDetail; onChange: OnChange }) {
  const editable = EDITABLE.includes(session.status);
  const [editing, setEditing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const { run } = useAction(onChange);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Planification</CardTitle>
        <CardDescription>
          Une replanification après convocation envoie une nouvelle convocation à chaque membre, dans la plateforme (nouvel accusé de réception).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-4 text-sm sm:grid-cols-2" data-testid="planning-summary">
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Intitulé</dt>
            <dd className="[overflow-wrap:anywhere]">{session.title}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Début</dt>
            <dd>{formatDateTime(session.scheduledAt)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Fin</dt>
            <dd>{formatDateTime(session.endsAt)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Modalité</dt>
            <dd className="[overflow-wrap:anywhere]">{session.modeLabel} · {sessionPlace(session)}</dd>
          </div>
          {session.notes && (
            <div className="min-w-0 sm:col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Notes d&apos;organisation</dt>
              <dd className="whitespace-pre-line [overflow-wrap:anywhere]">{session.notes}</dd>
            </div>
          )}
        </dl>
        {editable ? (
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" aria-hidden /> Modifier la planification
            </Button>
            {session.status !== "EN_EVALUATION" && (
              <Button variant="danger" onClick={() => setCancelling(true)}>
                <Ban className="h-4 w-4" aria-hidden /> Annuler la session
              </Button>
            )}
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">La planification n&apos;est plus modifiable à ce stade.</p>
        )}
        <PlanningModal session={session} onChange={onChange} open={editing} onClose={() => setEditing(false)} />
        <ReasonModal
          open={cancelling}
          onClose={() => setCancelling(false)}
          title="Annuler la session"
          description="Action irréversible : la session est annulée et les membres en sont informés dans la plateforme. Le motif est conservé dans le journal d'audit."
          reasonLabel="Motif de l'annulation"
          confirmLabel="Confirmer l'annulation"
          danger
          onConfirm={async (reason) => {
            const err = validateCancellation(reason);
            if (err) return;
            const ok = await run("cancel", () => apiClient.post<SessionDetail>(`${base(session)}/statut`, { action: "ANNULER", reason }), "Session annulée");
            if (ok) setCancelling(false);
          }}
        />
      </CardContent>
    </Card>
  );
}

// --- Composition -----------------------------------------------------------------------------------------------

function AddMemberModal({ session, onChange, editable, open, onClose }: { session: SessionDetail; onChange: OnChange; editable: boolean; open: boolean; onClose: () => void }) {
  const id = useId();
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<MemberCandidate | null>(null);
  const [college, setCollege] = useState<College>("REFERENT_SCIENTIFIQUE");
  const [organisation, setOrganisation] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const { busy, error, run, clearError } = useAction(onChange);
  const candidates = useQuery({
    queryKey: ["suivi-jurys", "candidats", search],
    queryFn: async () =>
      (await apiClient.get<MemberCandidate[]>(`/suivi-jurys/candidats-membres?search=${encodeURIComponent(search.trim())}`)).data ?? [],
    enabled: open && editable && search.trim().length >= 2,
  });

  useEffect(() => {
    if (open) {
      setSearch("");
      setPicked(null);
      setOrganisation("");
      setErrors({});
      clearError();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function add() {
    if (!picked) return;
    const ok = await run(
      "add",
      () => apiClient.post<SessionDetail>(`${base(session)}/membres`, { userId: picked.id, college, organisation }),
      "Membre ajouté",
    );
    if (ok) onClose();
  }

  return (
    <MultiStepModal
      open={open}
      onClose={onClose}
      title="Ajouter un membre au jury"
      description="Cherchez la personne, puis indiquez le collège au titre duquel elle siège."
      submitLabel="Ajouter au jury"
      submitting={busy === "add"}
      onSubmit={add}
      steps={[
        {
          id: "person",
          label: "Personne",
          validate: () => {
            const msg = validateMemberPick(picked?.id);
            setErrors(msg ? { person: msg } : {});
            return !msg;
          },
          content: (
            <div className="min-w-0">
              <Field id={`${id}-search`} label="Rechercher une personne (nom ou e-mail)" error={errors.person}>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input
                    id={`${id}-search`}
                    className="pl-9"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPicked(null);
                    }}
                  />
                </div>
              </Field>
              {search.trim().length >= 2 && candidates.isLoading && <p className="mt-2 text-sm text-muted-foreground" role="status">Recherche en cours…</p>}
              {candidates.isError && <p className="mt-2 text-sm text-danger" role="alert">Recherche impossible : {errorMessage(candidates.error)}</p>}
              {!picked && candidates.isSuccess && (candidates.data ?? []).length === 0 && (
                <p className="mt-2 text-sm text-muted-foreground">Aucune personne trouvée.</p>
              )}
              {!picked && (candidates.data ?? []).length > 0 && (
                <ul className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-border" role="listbox" aria-label="Personnes trouvées">
                  {(candidates.data ?? []).map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        className="focus-ring w-full px-3 py-2 text-left text-sm hover:bg-surface-muted"
                        onClick={() => {
                          setPicked(c);
                          setErrors({});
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
          ),
        },
        {
          id: "college",
          label: "Collège",
          content: (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id={`${id}-college`} label="Collège">
                <Select id={`${id}-college`} value={college} onChange={(e) => setCollege(e.target.value as College)}>
                  {(Object.keys(COLLEGE_LABELS) as College[]).map((c) => (
                    <option key={c} value={c}>{COLLEGE_LABELS[c]}</option>
                  ))}
                </Select>
                {college === "ENTREPRISE_PARTENAIRE" && <HelpText>L&apos;entreprise partenaire dispose toujours d&apos;une voix délibérative.</HelpText>}
              </Field>
              <Field id={`${id}-org`} label="Organisation (facultatif)">
                <Input id={`${id}-org`} value={organisation} onChange={(e) => setOrganisation(e.target.value)} />
              </Field>
              <div className="sm:col-span-2">
                <FormError message={error} />
              </div>
            </div>
          ),
        },
      ]}
    />
  );
}

export function CompositionPanel({ session, onChange }: { session: SessionDetail; onChange: OnChange }) {
  const editable = EDITABLE.includes(session.status);
  const [adding, setAdding] = useState(false);
  const [withdrawing, setWithdrawing] = useState<MemberRow | null>(null);
  const { run } = useAction(onChange);
  const active = session.members.filter((m) => !m.withdrawnAt);
  const withdrawn = session.members.filter((m) => m.withdrawnAt);

  async function withdraw(member: MemberRow, reason: string) {
    if (validateWithdrawal(reason, Boolean(member.convocation))) return;
    const ok = await run(
      `w-${member.id}`,
      () => apiClient.post<SessionDetail>(`/suivi-jurys/membres/${member.id}/retrait`, { reason }),
      "Membre retiré",
    );
    if (ok) setWithdrawing(null);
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
          // Liste de fiches plutôt qu'un tableau à six colonnes : la carte n'occupe qu'une demi-largeur
          // à partir de 1280 px (grille xl:grid-cols-2), trop étroite pour un tableau lisible. Les
          // quatre états se répartissent en autant de colonnes que la largeur de la carte le permet.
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
                    <Button size="sm" variant="ghost" aria-label={`Retirer ${m.user.fullName} du jury`} onClick={() => setWithdrawing(m)}>
                      <UserMinus className="h-4 w-4" aria-hidden /> Retirer
                    </Button>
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
          <Button onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" aria-hidden /> Ajouter un membre
          </Button>
        )}
        <AddMemberModal session={session} onChange={onChange} editable={editable} open={adding} onClose={() => setAdding(false)} />
        {withdrawing?.convocation ? (
          <ReasonModal
            open
            onClose={() => setWithdrawing(null)}
            title={`Retirer ${withdrawing.user.fullName} du jury`}
            description="La convocation est déjà partie : le motif du retrait est obligatoire et conservé dans le journal d'audit. Ses notes éventuelles sont exclues du calcul."
            reasonLabel="Motif du retrait"
            confirmLabel="Confirmer le retrait"
            danger
            onConfirm={(reason) => withdraw(withdrawing, reason)}
          />
        ) : (
          withdrawing && (
            <ConfirmModal
              open
              onClose={() => setWithdrawing(null)}
              title={`Retirer ${withdrawing.user.fullName} du jury`}
              description="Cette personne n'a pas encore été convoquée : elle sera retirée de la composition."
              confirmLabel="Confirmer le retrait"
              danger
              onConfirm={() => withdraw(withdrawing, "")}
            />
          )
        )}
      </CardContent>
    </Card>
  );
}

// --- Dossiers ----------------------------------------------------------------------------------------------------

function AddDossierModal({ session, onChange, open, onClose }: { session: SessionDetail; onChange: OnChange; open: boolean; onClose: () => void }) {
  const id = useId();
  const [choice, setChoice] = useState("");
  const [title, setTitle] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const { busy, error, run, clearError } = useAction(onChange);
  const available = useQuery({
    queryKey: ["suivi-jurys", "disponibles", session.id, session.dossiers.length],
    queryFn: async () => (await apiClient.get<AvailableDossier[]>(`${base(session)}/dossiers-disponibles`)).data ?? [],
    enabled: open && session.kind !== "BOOTCAMP_NMVF",
  });

  useEffect(() => {
    if (open) {
      setChoice("");
      setTitle("");
      setErrors({});
      clearError();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function add() {
    const body =
      session.kind === "JURY_SPECIAL"
        ? { followUpId: choice }
        : session.kind === "SELECTION_CANDIDATURES"
          ? { applicationId: choice }
          : { title };
    if (await run("add", () => apiClient.post<SessionDetail>(`${base(session)}/dossiers`, body), "Dossier inscrit")) onClose();
  }

  return (
    <MultiStepModal
      open={open}
      onClose={onClose}
      title="Inscrire un dossier"
      description="Le dossier sera soumis au jury de cette session."
      submitLabel="Inscrire"
      submitting={busy === "add"}
      onSubmit={add}
      steps={[
        {
          id: "dossier",
          label: "Dossier",
          validate: () => {
            const msg = validateDossierChoice(session.kind, { choice, title });
            setErrors(msg ? { dossier: msg } : {});
            return !msg;
          },
          content: (
            <div className="space-y-4">
              {session.kind === "BOOTCAMP_NMVF" ? (
                <Field id={`${id}-title`} label="Participant (nom ou libellé)" error={errors.dossier}>
                  <Input id={`${id}-title`} value={title} aria-invalid={Boolean(errors.dossier)} onChange={(e) => setTitle(e.target.value)} />
                </Field>
              ) : (
                <Field id={`${id}-choice`} label="Dossier prêt à être évalué" error={errors.dossier}>
                  <Select id={`${id}-choice`} value={choice} aria-invalid={Boolean(errors.dossier)} onChange={(e) => setChoice(e.target.value)}>
                    <option value="">
                      {available.isLoading ? "Chargement…" : (available.data ?? []).length ? "Choisir un dossier" : "Aucun dossier prêt"}
                    </option>
                    {(available.data ?? []).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.candidateName} · {a.guichet} · {a.title}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              {available.isError && <p role="alert" className="text-sm text-danger">Liste indisponible : {errorMessage(available.error)}</p>}
              <FormError message={error} />
            </div>
          ),
        },
      ]}
    />
  );
}

export function DossiersPanel({ session, onChange }: { session: SessionDetail; onChange: OnChange }) {
  const open = DOSSIERS_OPEN.includes(session.status);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<DossierRow | null>(null);
  const { run } = useAction(onChange);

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
                    <Button size="sm" variant="ghost" aria-label={`Retirer le dossier ${d.title}`} onClick={() => setRemoving(d)}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {open && (
          <Button onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" aria-hidden /> Inscrire un dossier
          </Button>
        )}
        <AddDossierModal session={session} onChange={onChange} open={adding} onClose={() => setAdding(false)} />
        {removing && (
          <ConfirmModal
            open
            onClose={() => setRemoving(null)}
            title="Retirer le dossier de la session"
            description={`Le dossier « ${removing.title} » ne sera plus soumis au jury de cette session.`}
            confirmLabel="Retirer le dossier"
            danger
            onConfirm={async () => {
              const ok = await run(`rm-${removing.id}`, () => apiClient.delete<SessionDetail>(`/suivi-jurys/dossiers/${removing.id}`), "Dossier retiré");
              if (ok) setRemoving(null);
            }}
          />
        )}
      </CardContent>
    </Card>
  );
}

// --- Convocations et ouverture de l'évaluation --------------------------------------------------------------------

export function WorkflowPanel({ session, onChange }: { session: SessionDetail; onChange: OnChange }) {
  const { run } = useAction(onChange);
  const [confirm, setConfirm] = useState<"conv" | "open" | null>(null);
  const active = session.members.filter((m) => !m.withdrawnAt);
  const acknowledged = active.filter((m) => m.convocation?.acknowledgedAt).length;
  const declared = active.filter((m) => m.coi.complete).length;
  const canSend = session.composition.complete && session.dossiers.length > 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Convocations et préalables</CardTitle>
        <CardDescription>
          Les convocations sont envoyées dans la plateforme seulement (aucun courriel). Chaque membre accuse réception, signe
          l&apos;engagement de confidentialité et déclare ses conflits d&apos;intérêts avant d&apos;accéder aux dossiers.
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
          {EDITABLE.includes(session.status) && (
            <Button disabled={!canSend} onClick={() => setConfirm("conv")}>
              <Send className="h-4 w-4" aria-hidden /> Envoyer les convocations
            </Button>
          )}
          {session.status === "CONVOQUEE" && (
            <Button variant="accent" onClick={() => setConfirm("open")}>
              <PlayCircle className="h-4 w-4" aria-hidden /> Ouvrir l&apos;évaluation en ligne
            </Button>
          )}
        </div>
        {EDITABLE.includes(session.status) && !canSend && (
          <HelpText>Complétez la composition du jury et inscrivez au moins un dossier pour envoyer les convocations.</HelpText>
        )}
        <ConfirmModal
          open={confirm === "conv"}
          onClose={() => setConfirm(null)}
          title="Envoyer les convocations"
          description="Chaque membre reçoit sa convocation dans la plateforme (aucun courriel ne part) et doit en accuser réception. Un membre déjà convoqué reçoit un rappel dans la plateforme."
          confirmLabel="Confirmer l'envoi"
          onConfirm={async () => {
            const ok = await run("conv", () => apiClient.post<SessionDetail>(`${base(session)}/convocations`), "Convocations envoyées");
            if (ok) setConfirm(null);
          }}
        />
        <ConfirmModal
          open={confirm === "open"}
          onClose={() => setConfirm(null)}
          title="Ouvrir l'évaluation en ligne"
          description="Les membres qui ont rempli leurs préalables pourront noter les dossiers. La planification de la session ne pourra plus être annulée."
          confirmLabel="Ouvrir l'évaluation"
          onConfirm={async () => {
            const ok = await run("open", () => apiClient.post<SessionDetail>(`${base(session)}/statut`, { action: "OUVRIR_EVALUATION" }), "Évaluation ouverte");
            if (ok) setConfirm(null);
          }}
        />
      </CardContent>
    </Card>
  );
}

// --- Notes et délibération ----------------------------------------------------------------------------------------

function DeliberationModal({ session, dossier, onChange, open, onClose }: { session: SessionDetail; dossier: DossierRow; onChange: OnChange; open: boolean; onClose: () => void }) {
  const id = useId();
  const blank = () => ({ outcome: session.outcomes[0]?.value ?? "", motivation: "", votesFor: "", votesAgainst: "", abstentions: "" });
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState<FieldErrors>({});
  const { busy, error, run, clearError } = useAction(onChange);
  const num = (v: string) => (v === "" ? null : Number(v));
  const outcomeLabel = session.outcomes.find((o) => o.value === form.outcome)?.label ?? form.outcome;

  useEffect(() => {
    if (open) {
      setForm(blank());
      setErrors({});
      clearError();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function submit() {
    const ok = await run(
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
    if (ok) onClose();
  }

  return (
    <MultiStepModal
      open={open}
      onClose={onClose}
      title={`Délibération : ${dossier.title}`}
      description="La décision est consignée au procès-verbal et ne peut plus être modifiée."
      submitLabel="Confirmer la décision"
      submitting={busy === "dec"}
      onSubmit={submit}
      steps={[
        {
          id: "decision",
          label: "Décision et voix",
          validate: () => {
            const all = validateDeliberation({ ...form, motivation: "x".repeat(10) }, dossier.stats);
            const e: FieldErrors = {};
            for (const k of ["outcome", "votesFor", "votesAgainst", "abstentions", "quorum"]) if (all[k]) e[k] = all[k];
            setErrors(e);
            return !hasErrors(e);
          },
          content: (
            <div className="space-y-4">
              {errors.quorum && <p role="alert" className="rounded-lg bg-warning/10 p-3 text-sm text-warning">{errors.quorum}</p>}
              <Field id={`${id}-outcome`} label="Décision du jury" error={errors.outcome}>
                <Select id={`${id}-outcome`} value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value })}>
                  {session.outcomes.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
              <div className="grid grid-cols-3 gap-3">
                {(["votesFor", "votesAgainst", "abstentions"] as const).map((k) => (
                  <Field key={k} id={`${id}-${k}`} label={k === "votesFor" ? "Pour" : k === "votesAgainst" ? "Contre" : "Abstentions"} error={errors[k]}>
                    <Input id={`${id}-${k}`} type="number" min={0} inputMode="numeric" value={form[k]} aria-invalid={Boolean(errors[k])} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
                  </Field>
                ))}
              </div>
            </div>
          ),
        },
        {
          id: "motivation",
          label: "Motivation",
          validate: () => {
            const all = validateDeliberation(form, dossier.stats);
            const e: FieldErrors = all.motivation ? { motivation: all.motivation } : {};
            setErrors(e);
            return !hasErrors(e);
          },
          content: (
            <div className="space-y-4">
              <Field id={`${id}-motivation`} label="Motivation" error={errors.motivation} help="Obligatoire : 10 caractères au moins.">
                <Textarea id={`${id}-motivation`} rows={4} maxLength={2000} value={form.motivation} aria-invalid={Boolean(errors.motivation)} onChange={(e) => setForm({ ...form, motivation: e.target.value })} />
              </Field>
              <p className="rounded-lg bg-surface-muted p-3 text-sm">
                Récapitulatif : <strong>{outcomeLabel}</strong> · pour {form.votesFor || "-"} · contre {form.votesAgainst || "-"} · abstentions {form.abstentions || "-"}.
              </p>
              <FormError message={error} />
            </div>
          ),
        },
      ]}
    />
  );
}

function DecisionAction({ session, dossier, onChange }: { session: SessionDetail; dossier: DossierRow; onChange: OnChange }) {
  const [open, setOpen] = useState(false);
  const quorumMissing = dossier.stats.evaluations < dossier.stats.quorum;
  return (
    <div className="mt-3">
      <Button onClick={() => setOpen(true)} disabled={quorumMissing}>
        <Gavel className="h-4 w-4" aria-hidden /> Enregistrer la délibération
      </Button>
      {quorumMissing && (
        <HelpText>Quorum non atteint : {dossier.stats.evaluations} évaluation(s) sur {dossier.stats.quorum} requises.</HelpText>
      )}
      <DeliberationModal session={session} dossier={dossier} onChange={onChange} open={open} onClose={() => setOpen(false)} />
    </div>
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
        {session.dossiers.length === 0 && <p className="text-sm text-muted-foreground">Aucun dossier à évaluer.</p>}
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
              session.status === "EN_EVALUATION" && <DecisionAction session={session} dossier={d} onChange={onChange} />
            )}
          </section>
        ))}
      </CardContent>
    </Card>
  );
}

// --- Procès-verbal, publication ------------------------------------------------------------------------------------

export function MinutesPanel({ session, onChange }: { session: SessionDetail; onChange: OnChange }) {
  const { run } = useAction(onChange);
  const [confirm, setConfirm] = useState<"pv" | "pub" | null>(null);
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
            <>
              <Button disabled={!allDecided} onClick={() => setConfirm("pv")}>
                <FileSignature className="h-4 w-4" aria-hidden /> Préparer le procès-verbal
              </Button>
              {!allDecided && <HelpText>Chaque dossier doit avoir reçu une décision avant de préparer le procès-verbal.</HelpText>}
            </>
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
                <Button variant="accent" onClick={() => setConfirm("pub")}>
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
        <ConfirmModal
          open={confirm === "pv"}
          onClose={() => setConfirm(null)}
          title="Préparer le procès-verbal"
          description="Le contenu est figé (empreinte SHA-256) : plus aucune décision ne pourra être modifiée. Vous ne pourrez pas signer ce procès-verbal vous-même."
          confirmLabel="Figer et préparer"
          onConfirm={async () => {
            const ok = await run("pv", () => apiClient.post<SessionDetail>(`${base(session)}/pv`), "Procès-verbal préparé");
            if (ok) setConfirm(null);
          }}
        />
        <ConfirmModal
          open={confirm === "pub"}
          onClose={() => setConfirm(null)}
          title="Publier les décisions"
          description={
            session.kind === "JURY_SPECIAL"
              ? "Action irréversible : les décisions deviennent visibles de l'étudiant, de l'entreprise partenaire et du responsable du suivi du Mémoire-projet."
              : "Action irréversible : les décisions sont publiées et ne pourront plus être retirées."
          }
          confirmLabel="Confirmer la publication"
          onConfirm={async () => {
            const ok = await run("pub", () => apiClient.post<SessionDetail>(`${base(session)}/publication`), "Décisions publiées");
            if (ok) setConfirm(null);
          }}
        />
      </CardContent>
    </Card>
  );
}

// --- Certification -------------------------------------------------------------------------------------------------

function CertificationModal({ session, onChange, open, onClose }: { session: SessionDetail; onChange: OnChange; open: boolean; onClose: () => void }) {
  const id = useId();
  const cert = session.certification;
  const initial = () => ({ firm: cert?.firm ?? "", status: (cert?.status ?? "A_TRANSMETTRE") as CertificationStatus, dueDate: cert?.dueDate ?? "", comment: "" });
  const [form, setForm] = useState(initial);
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const { busy, error, run, clearError } = useAction(onChange);
  const { push } = useToast();

  useEffect(() => {
    if (open) {
      setForm(initial());
      setFile(null);
      setErrors({});
      clearError();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function save() {
    let reportDocumentId: string | undefined;
    if (file) {
      try {
        const data = new FormData();
        data.append("file", file);
        data.append("confidentiality", "CONFIDENTIAL");
        reportDocumentId = (await apiClient.upload<{ id: string }>("/documents", data)).data!.id;
      } catch (e) {
        push({ variant: "error", title: "Téléversement impossible", description: errorMessage(e) });
        return;
      }
    }
    if (await run("cert", () => apiClient.put<SessionDetail>(`${base(session)}/certification`, { ...form, reportDocumentId }), "Certification mise à jour")) {
      onClose();
    }
  }

  return (
    <MultiStepModal
      open={open}
      onClose={onClose}
      title="Mettre à jour la certification"
      description="Revue des résultats par un cabinet indépendant."
      submitLabel="Enregistrer"
      submitting={busy === "cert"}
      onSubmit={save}
      steps={[
        {
          id: "firm",
          label: "Cabinet et état",
          validate: () => {
            const all = validateCertification(form, null);
            setErrors(all);
            return !hasErrors(all);
          },
          content: (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id={`${id}-firm`} label="Cabinet" error={errors.firm}>
                <Input id={`${id}-firm`} value={form.firm} aria-invalid={Boolean(errors.firm)} onChange={(e) => setForm({ ...form, firm: e.target.value })} />
              </Field>
              <Field id={`${id}-status`} label="État">
                <Select id={`${id}-status`} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as CertificationStatus })}>
                  {(Object.keys(CERTIFICATION_LABELS) as CertificationStatus[]).map((s) => (
                    <option key={s} value={s}>{CERTIFICATION_LABELS[s]}</option>
                  ))}
                </Select>
              </Field>
              <Field id={`${id}-due`} label="Échéance" error={errors.dueDate}>
                <Input id={`${id}-due`} type="date" value={form.dueDate} aria-invalid={Boolean(errors.dueDate)} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
              </Field>
            </div>
          ),
        },
        {
          id: "report",
          label: "Rapport et commentaire",
          validate: () => {
            const all = validateCertification(form, file);
            const e: FieldErrors = all.file ? { file: all.file } : {};
            setErrors(e);
            return !hasErrors(e);
          },
          content: (
            <div className="space-y-4">
              <Field id={`${id}-file`} label="Rapport du cabinet (PDF)" error={errors.file} help="PDF de 10 Mo au plus. Le rapport est conservé comme document confidentiel.">
                <Input id={`${id}-file`} type="file" accept="application/pdf" aria-invalid={Boolean(errors.file)} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </Field>
              <Field id={`${id}-comment`} label="Commentaire">
                <Textarea id={`${id}-comment`} rows={3} value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} />
              </Field>
              <FormError message={error} />
            </div>
          ),
        },
      ]}
    />
  );
}

export function CertificationPanel({ session, onChange }: { session: SessionDetail; onChange: OnChange }) {
  const [open, setOpen] = useState(false);
  const cert = session.certification;
  if (!cert) return null;
  const closed = ["CERTIFIE", "CERTIFIE_RESERVES", "REFUSE"].includes(cert.status);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Certification des résultats</CardTitle>
        <CardDescription>
          Cabinet indépendant : {cert.firm} · échéance {formatDate(cert.dueDate)}{" "}
          <Badge tone={cert.status === "REFUSE" ? "danger" : cert.status.startsWith("CERTIFIE") ? "success" : "muted"}>{cert.statusLabel}</Badge>{" "}
          {cert.overdue && <Badge tone="danger">En retard</Badge>}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ol className="space-y-1 text-sm" aria-label="Historique de la certification">
          {cert.events.length === 0 && <li className="text-muted-foreground">Aucun événement pour le moment.</li>}
          {cert.events.map((ev, i) => (
            <li key={i} className="flex flex-wrap gap-x-2">
              <span className="text-muted-foreground">{formatDateTime(ev.createdAt)}</span>
              <span className="font-medium">{ev.statusLabel}</span>
              {ev.comment && <span className="[overflow-wrap:anywhere]">· {ev.comment}</span>}
              <span className="text-xs text-muted-foreground">({ev.actor})</span>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2">
          {cert.hasReport && (
            <Button variant="outline" size="sm" onClick={() => void downloadFile(`${base(session)}/certification/rapport`, "rapport-cabinet.pdf")}>
              <Download className="h-4 w-4" aria-hidden /> Rapport du cabinet
            </Button>
          )}
          {!closed && (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Pencil className="h-4 w-4" aria-hidden /> Mettre à jour la certification
            </Button>
          )}
        </div>
        <CertificationModal session={session} onChange={onChange} open={open} onClose={() => setOpen(false)} />
      </CardContent>
    </Card>
  );
}
