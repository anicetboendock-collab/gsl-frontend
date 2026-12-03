"use client";

import { useEffect, useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, CheckCircle2, Clock, GraduationCap, Mail, Search, UserPlus, X, XCircle } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { ENDORSEMENT_STATUS_LABELS } from "@/lib/status-labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HelpText, Input, Label } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { endorsementProgress, progressSentence } from "@/components/supervision/endorsement-logic";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Encadrement du memoire (Parcours 1) : avant de soumettre, le candidat designe l'encadreur et le
 * centre de recherche ; a l'enregistrement du brouillon, chacun recoit la demande et doit accepter.
 * Un encadreur ou un centre absent de la plateforme s'invite par e-mail.
 */

export interface Endorsement {
  id: string;
  kind: "SUPERVISOR" | "RESEARCH_CENTER";
  status: string;
  comment: string | null;
  decidedAt: string | null;
  createdAt: string;
  supervisor: { id: string; fullName: string; title: string | null; organization: string | null } | null;
  researchCenter: { id: string; name: string; acronym: string | null; status: string } | null;
  invitation: { email: string; invitedName: string; centerName: string | null; expiresAt: string; accepted: boolean } | null;
  awaitingRegistration: boolean;
}

export interface EndorsementRequirements {
  supervisorRequired: boolean;
  researchCenterRequired: boolean;
  ready: boolean;
  missing: string[];
}

interface SupervisorResult {
  id: string;
  fullName: string;
  title: string | null;
  organization: string | null;
  department: string | null;
}

interface CenterResult {
  id: string;
  name: string;
  acronym: string | null;
  universityName: string | null;
  city: string | null;
}

export type SupervisorChoice =
  | { kind: "user"; id: string; label: string }
  | { kind: "invite"; email: string; fullName: string }
  | null;

export type CenterChoice =
  | { kind: "center"; id: string; label: string }
  | { kind: "invite"; name: string; acronym: string; email: string }
  | null;

/** Champs a envoyer avec le brouillon : `undefined` = choix inchange. */
export function endorsementPayload(supervisor?: SupervisorChoice, center?: CenterChoice): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (supervisor === null) body.supervisorId = null;
  else if (supervisor?.kind === "user") body.supervisorId = supervisor.id;
  else if (supervisor?.kind === "invite") body.supervisorInvite = { email: supervisor.email, fullName: supervisor.fullName };
  if (center === null) body.researchCenterId = null;
  else if (center?.kind === "center") body.researchCenterId = center.id;
  else if (center?.kind === "invite")
    body.researchCenterInvite = { name: center.name, email: center.email, ...(center.acronym ? { acronym: center.acronym } : {}) };
  return body;
}

function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// --- Etat d'une demande ---------------------------------------------------------------------------------

function endorsementTarget(endorsement: Endorsement): string {
  if (endorsement.kind === "SUPERVISOR") {
    if (endorsement.supervisor) return endorsement.supervisor.fullName;
    return endorsement.invitation ? `${endorsement.invitation.invitedName} (invité)` : "Encadreur";
  }
  if (endorsement.researchCenter) {
    const { name, acronym } = endorsement.researchCenter;
    return acronym ? `${name} (${acronym})` : name;
  }
  return endorsement.invitation ? `${endorsement.invitation.centerName ?? endorsement.invitation.invitedName} (invité)` : "Centre";
}

export function EndorsementStatusBadge({ status }: { status: string }) {
  const meta = ENDORSEMENT_STATUS_LABELS[status] ?? { label: status, tone: "default" as const };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

function EndorsementCard({ endorsement }: { endorsement: Endorsement }) {
  const Icon = endorsement.status === "ACCEPTED" ? CheckCircle2 : endorsement.status === "DECLINED" ? XCircle : Clock;
  return (
    <div
      className="min-w-0 rounded-xl border border-border bg-surface-muted/40 p-4"
      data-testid={`endorsement-${endorsement.kind === "SUPERVISOR" ? "supervisor" : "center"}`}
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground">
          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 break-words">{endorsementTarget(endorsement)}</span>
        </p>
        <EndorsementStatusBadge status={endorsement.status} />
      </div>
      {endorsement.supervisor?.organization && (
        <p className="mt-1 text-xs text-muted-foreground">
          {[endorsement.supervisor.title, endorsement.supervisor.organization].filter(Boolean).join(" · ")}
        </p>
      )}
      {endorsement.awaitingRegistration && endorsement.invitation && (
        <p className="mt-2 flex min-w-0 items-start gap-1.5 text-xs text-muted-foreground">
          <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 break-words">
            Invitation enregistrée pour {endorsement.invitation.email}. Aucun courriel n&apos;est envoyé automatiquement : prévenez
            cette personne vous-même. La demande lui sera présentée dès son inscription avec cette adresse.
          </span>
        </p>
      )}
      {endorsement.comment && (
        <div className="mt-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {endorsement.status === "DECLINED" ? "Motif du refus" : "Message"}
          </p>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-foreground">« {endorsement.comment} »</p>
        </div>
      )}
      {endorsement.decidedAt && (
        <p className="mt-1 text-xs text-muted-foreground">
          Réponse du {new Date(endorsement.decidedAt).toLocaleDateString("fr-FR")}
        </p>
      )}
    </div>
  );
}

// --- Selecteurs ---------------------------------------------------------------------------------------------

function SupervisorPicker({ onChoose }: { onChoose: (choice: SupervisorChoice) => void }) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [inviting, setInviting] = useState(false);
  const [invite, setInvite] = useState({ fullName: "", email: "" });
  const debounced = useDebounced(query.trim());
  const { data: results, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["encadreurs", debounced],
    queryFn: async () => (await apiClient.get<SupervisorResult[]>(`/encadreurs?q=${encodeURIComponent(debounced)}`)).data ?? [],
    enabled: debounced.length >= 2,
    staleTime: 30_000,
  });
  const searched = debounced.length >= 2 && results !== undefined;
  const inviteValid = invite.fullName.trim().length >= 2 && EMAIL_RE.test(invite.email.trim());

  return (
    <div className="min-w-0 space-y-3">
      <div>
        <Label htmlFor="supervisor-search">Rechercher l&apos;encadreur</Label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="supervisor-search"
            role="combobox"
            aria-expanded={searched}
            aria-controls={listId}
            aria-autocomplete="list"
            autoComplete="off"
            className="pl-9"
            placeholder="Nom de l'encadreur ou de son université"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <HelpText>Tapez au moins 2 caractères. Seuls les professeurs inscrits sur la plateforme apparaissent.</HelpText>
      </div>
      {isFetching && <Spinner className="h-4 w-4" />}
      {isError && !isFetching && <LoadError error={error} onRetry={() => void refetch()} />}
      {searched && (
        <ul id={listId} role="listbox" aria-label="Encadreurs trouvés" className="divide-y divide-border rounded-xl border border-border">
          {results.length === 0 ? (
            <li className="p-3 text-sm text-muted-foreground">Aucun encadreur trouvé pour « {debounced} ».</li>
          ) : (
            results.map((r) => (
              <li key={r.id} role="option" aria-selected={false}>
                <button
                  type="button"
                  onClick={() => onChoose({ kind: "user", id: r.id, label: r.fullName })}
                  className="focus-ring flex w-full min-w-0 flex-col items-start gap-0.5 p-3 text-left hover:bg-surface-muted"
                >
                  <span className="text-sm font-medium text-foreground">{r.fullName}</span>
                  <span className="min-w-0 break-words text-xs text-muted-foreground">
                    {[r.title, r.department, r.organization].filter(Boolean).join(" · ") || "Professeur"}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
      {!inviting ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => setInviting(true)} className="inline-flex items-center gap-1.5">
          <UserPlus className="h-4 w-4" />
          Inviter cet encadreur par e-mail
        </Button>
      ) : (
        <div className="min-w-0 space-y-3 rounded-xl border border-dashed border-border p-4">
          <p className="text-sm text-muted-foreground">
            Votre encadreur n&apos;est pas encore inscrit ? Nous enregistrons l&apos;invitation, mais le courriel ne part pas
            automatiquement : prévenez-le vous-même, il pourra répondre à votre demande dès qu&apos;il s&apos;inscrira avec cette adresse.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <Label htmlFor="supervisor-invite-name">Nom de l&apos;encadreur</Label>
              <Input
                id="supervisor-invite-name"
                value={invite.fullName}
                onChange={(e) => setInvite((v) => ({ ...v, fullName: e.target.value }))}
              />
            </div>
            <div className="min-w-0">
              <Label htmlFor="supervisor-invite-email">Adresse e-mail</Label>
              <Input
                id="supervisor-invite-email"
                type="email"
                value={invite.email}
                onChange={(e) => setInvite((v) => ({ ...v, email: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!inviteValid}
              onClick={() => onChoose({ kind: "invite", fullName: invite.fullName.trim(), email: invite.email.trim().toLowerCase() })}
            >
              Inviter cet encadreur
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setInviting(false)}>
              Annuler
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function CenterPicker({ onChoose }: { onChoose: (choice: CenterChoice) => void }) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [inviting, setInviting] = useState(false);
  const [invite, setInvite] = useState({ name: "", acronym: "", email: "" });
  const debounced = useDebounced(query.trim());
  const { data: results, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["centres-recherche", debounced],
    queryFn: async () => (await apiClient.get<CenterResult[]>(`/centres-recherche?q=${encodeURIComponent(debounced)}`)).data ?? [],
    enabled: debounced.length >= 2,
    staleTime: 30_000,
  });
  const searched = debounced.length >= 2 && results !== undefined;
  const inviteValid = invite.name.trim().length >= 2 && EMAIL_RE.test(invite.email.trim());

  return (
    <div className="min-w-0 space-y-3">
      <div>
        <Label htmlFor="center-search">Rechercher le centre de recherche</Label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="center-search"
            role="combobox"
            aria-expanded={searched}
            aria-controls={listId}
            aria-autocomplete="list"
            autoComplete="off"
            className="pl-9"
            placeholder="Nom, sigle, université ou ville"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <HelpText>Seuls les centres vérifiés par l&apos;administration apparaissent.</HelpText>
      </div>
      {isFetching && <Spinner className="h-4 w-4" />}
      {isError && !isFetching && <LoadError error={error} onRetry={() => void refetch()} />}
      {searched && (
        <ul id={listId} role="listbox" aria-label="Centres trouvés" className="divide-y divide-border rounded-xl border border-border">
          {results.length === 0 ? (
            <li className="p-3 text-sm text-muted-foreground">Aucun centre trouvé pour « {debounced} ».</li>
          ) : (
            results.map((r) => (
              <li key={r.id} role="option" aria-selected={false}>
                <button
                  type="button"
                  onClick={() => onChoose({ kind: "center", id: r.id, label: r.acronym ? `${r.name} (${r.acronym})` : r.name })}
                  className="focus-ring flex w-full min-w-0 flex-col items-start gap-0.5 p-3 text-left hover:bg-surface-muted"
                >
                  <span className="min-w-0 break-words text-sm font-medium text-foreground">
                    {r.name}
                    {r.acronym ? ` (${r.acronym})` : ""}
                  </span>
                  <span className="text-xs text-muted-foreground">{[r.universityName, r.city].filter(Boolean).join(" · ")}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
      {!inviting ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => setInviting(true)} className="inline-flex items-center gap-1.5">
          <UserPlus className="h-4 w-4" />
          Inviter ce centre par e-mail
        </Button>
      ) : (
        <div className="min-w-0 space-y-3 rounded-xl border border-dashed border-border p-4">
          <p className="text-sm text-muted-foreground">
            Nous enregistrons l&apos;invitation, mais le courriel ne part pas automatiquement : prévenez vous-même le responsable du
            centre. Il pourra inscrire le centre et répondre à votre demande dès qu&apos;il s&apos;inscrira avec cette adresse.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 sm:col-span-2">
              <Label htmlFor="center-invite-name">Nom du centre</Label>
              <Input id="center-invite-name" value={invite.name} onChange={(e) => setInvite((v) => ({ ...v, name: e.target.value }))} />
            </div>
            <div className="min-w-0">
              <Label htmlFor="center-invite-acronym">Sigle (facultatif)</Label>
              <Input
                id="center-invite-acronym"
                value={invite.acronym}
                onChange={(e) => setInvite((v) => ({ ...v, acronym: e.target.value }))}
              />
            </div>
            <div className="min-w-0">
              <Label htmlFor="center-invite-email">E-mail du responsable</Label>
              <Input
                id="center-invite-email"
                type="email"
                value={invite.email}
                onChange={(e) => setInvite((v) => ({ ...v, email: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!inviteValid}
              onClick={() =>
                onChoose({
                  kind: "invite",
                  name: invite.name.trim(),
                  acronym: invite.acronym.trim(),
                  email: invite.email.trim().toLowerCase(),
                })
              }
            >
              Inviter ce centre
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setInviting(false)}>
              Annuler
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function PendingChoice({ label, onCancel }: { label: string; onCancel: () => void }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl bg-primary-50/50 p-3">
      <p className="min-w-0 break-words text-sm text-foreground">
        <span className="font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">La demande partira à l&apos;enregistrement du brouillon.</span>
      </p>
      <Button type="button" size="sm" variant="ghost" onClick={onCancel} aria-label="Annuler ce choix">
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}

function choiceLabel(choice: SupervisorChoice | CenterChoice): string {
  if (!choice) return "Aucun (retiré)";
  if (choice.kind === "user" || choice.kind === "center") return `Sélectionné : ${choice.label}`;
  if ("fullName" in choice) return `Invitation : ${choice.fullName} <${choice.email}>`;
  return `Invitation : ${choice.name} <${choice.email}>`;
}

function KindBlock({
  title,
  icon: Icon,
  optional,
  endorsement,
  editable,
  pending,
  picker,
  onRemove,
}: {
  title: string;
  icon: typeof GraduationCap;
  optional: boolean;
  endorsement: Endorsement | undefined;
  editable: boolean;
  /** Un choix non enregistre est en cours : `picker` affiche alors ce choix. */
  pending: boolean;
  picker: React.ReactNode;
  onRemove?: () => void;
}) {
  const [changing, setChanging] = useState(false);
  // Nouvelle demande enregistree : le selecteur se referme.
  useEffect(() => setChanging(false), [endorsement?.id]);
  const canPick = editable && (!endorsement || endorsement.status === "DECLINED" || changing);
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Icon className="h-4 w-4 text-primary" />
          {title}
          {optional && <span className="text-xs font-normal text-muted-foreground">(facultatif)</span>}
        </p>
        {editable && endorsement && endorsement.status !== "DECLINED" && !pending && (
          <div className="flex gap-1">
            <Button type="button" size="sm" variant="ghost" onClick={() => setChanging((v) => !v)}>
              {changing ? "Garder ce choix" : "Changer"}
            </Button>
            {optional && onRemove && (
              <Button type="button" size="sm" variant="ghost" onClick={onRemove}>
                Retirer
              </Button>
            )}
          </div>
        )}
      </div>
      {endorsement && <EndorsementCard endorsement={endorsement} />}
      {endorsement?.status === "DECLINED" && editable && !pending && (
        <p className="text-sm text-danger">Demande refusée : choisissez une autre personne ou un autre centre.</p>
      )}
      {pending || canPick ? picker : null}
    </div>
  );
}

/**
 * Section « Encadrement » du brouillon. `supervisorChoice` / `centerChoice` : choix pas encore
 * enregistres (`undefined` = inchange), envoyes avec le brouillon via `endorsementPayload`.
 */
export function EncadrementSection({
  endorsements,
  requirements,
  editable,
  supervisorChoice,
  centerChoice,
  onSupervisorChange,
  onCenterChange,
}: {
  endorsements: Endorsement[];
  requirements: EndorsementRequirements | null;
  editable: boolean;
  supervisorChoice?: SupervisorChoice;
  centerChoice?: CenterChoice;
  onSupervisorChange: (choice: SupervisorChoice | undefined) => void;
  onCenterChange: (choice: CenterChoice | undefined) => void;
}) {
  const supervisor = endorsements.find((e) => e.kind === "SUPERVISOR");
  const center = endorsements.find((e) => e.kind === "RESEARCH_CENTER");
  const supervisorOptional = requirements ? !requirements.supervisorRequired : false;
  const progress = endorsementProgress(endorsements, requirements);

  return (
    <section className="min-w-0 space-y-6" data-testid="encadrement-section" aria-labelledby="encadrement-title">
      <div>
        <h3 id="encadrement-title" className="font-display text-base font-semibold text-foreground">
          Encadrement
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {supervisorOptional
            ? "Choisissez le centre de recherche qui accueille votre travail (et, si vous en avez un, votre encadreur)."
            : "Choisissez le professeur qui encadre votre mémoire et le centre de recherche qui l'accueille."}{" "}
          À l&apos;enregistrement du brouillon, ils reçoivent votre demande et doivent accepter de travailler sur ce mémoire
          avant que vous puissiez le soumettre.
        </p>
      </div>

      {endorsements.length > 0 && (
        <p
          role="status"
          data-testid="endorsement-progress"
          className={cn(
            "rounded-xl p-3 text-sm text-foreground",
            progress.complete ? "bg-success/10" : progress.declined > 0 ? "bg-danger/10" : "bg-warning/10",
          )}
        >
          {progressSentence(progress)}
        </p>
      )}

      <KindBlock
        title="Encadreur"
        icon={GraduationCap}
        optional={supervisorOptional}
        endorsement={supervisorChoice !== undefined ? undefined : supervisor}
        editable={editable}
        pending={supervisorChoice !== undefined}
        onRemove={() => onSupervisorChange(null)}
        picker={
          supervisorChoice !== undefined ? (
            <PendingChoice label={choiceLabel(supervisorChoice)} onCancel={() => onSupervisorChange(undefined)} />
          ) : (
            <SupervisorPicker onChoose={onSupervisorChange} />
          )
        }
      />

      <KindBlock
        title="Centre de recherche"
        icon={Building2}
        optional={false}
        endorsement={centerChoice !== undefined ? undefined : center}
        editable={editable}
        pending={centerChoice !== undefined}
        picker={
          centerChoice !== undefined ? (
            <PendingChoice label={choiceLabel(centerChoice)} onCancel={() => onCenterChange(undefined)} />
          ) : (
            <CenterPicker onChoose={onCenterChange} />
          )
        }
      />
    </section>
  );
}

/** Lecture seule (candidature soumise) : qui a accepte d'encadrer et d'accueillir le memoire. */
export function EndorsementSummary({ endorsements }: { endorsements: Endorsement[] }) {
  if (endorsements.length === 0) return null;
  return (
    <div className="min-w-0 space-y-2" data-testid="endorsement-summary">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Encadrement</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {endorsements.map((e) => (
          <EndorsementCard key={e.id} endorsement={e} />
        ))}
      </div>
    </div>
  );
}
