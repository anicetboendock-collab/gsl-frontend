"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Plus } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  BINOME_STATUS_LABELS,
  BINOME_STEP_LABELS,
  CASHFLOW_STATUSES,
  capitalErrors,
  CONTRIBUTION_TYPES,
  formatUsd,
  GRANT_STATUSES,
  LOCAL_COOWNERS,
  MANAGEMENT_OPTIONS,
  MEMOIR_STATUSES,
  MILESTONE_STATUSES,
  PACKAGE_STATUSES,
  type Binome,
  type BinomeListItem,
  type CandidateSearchItem,
  type GrantBounds,
} from "@/lib/coresearch";
import { formatDate, type AdminTechnology, type AdminTechnologyItem } from "@/lib/technologies";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton, Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { PageHeading } from "@/components/technologies/shared";
import {
  BinomeStatusBadge,
  BinomeStepper,
  CapitalBar,
  EventList,
  MilestoneList,
} from "@/components/technologies/coresearch-shared";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

const ADMIN_BASE = "/admin/technologies/binomes";

function useRun(invalidate: unknown[][]) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  async function run<T>(label: string, action: () => Promise<T>, success: string): Promise<T | null> {
    setBusy(label);
    try {
      const result = await action();
      push({ title: success, variant: "success" });
      invalidate.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey }));
      return result;
    } catch (error) {
      push({ title: "Action impossible", description: errorMessage(error), variant: "error" });
      return null;
    } finally {
      setBusy(null);
    }
  }
  return { busy, run };
}

// --- Liste, constitution d'un binôme, paramètres ---------------------------------------------------

export function AdminBinomeList() {
  const [status, setStatus] = useState("");
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "binomes", status],
    queryFn: async () => (await apiClient.get<BinomeListItem[]>(`/admin/co-research/binomes${status ? `?status=${status}` : ""}`)).data ?? [],
  });

  return (
    <div className="min-w-0 space-y-6">
      <Link href="/admin/technologies" className="focus-ring inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        Retour aux technologies
      </Link>
      <PageHeading
        title="Binômes Co-Research · Guichet international"
        description="Binôme d'Innovation & Co-Création de MPME Technologiques : un détenteur de technologie associé à un jeune chercheur ou diplômé congolais, jusqu'à la MPME qualifiée pour la sous-traitance."
        aside={
          <div className="min-w-0 sm:w-56">
            <Label htmlFor="binome-status">État</Label>
            <Select id="binome-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tous</option>
              {Object.entries(BINOME_STATUS_LABELS).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </Select>
          </div>
        }
      />

      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : isError && !data ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : (data ?? []).length === 0 ? (
        <EmptyState title="Aucun binôme" description="Constituez un binôme à partir d'une technologie appariée." />
      ) : (
        <Card>
          <div className="overflow-x-auto max-sm:px-4">
            <table className="table-stack w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-3 font-medium">Référence</th>
                  <th className="px-5 py-3 font-medium">Binôme</th>
                  <th className="px-5 py-3 font-medium">Technologie</th>
                  <th className="px-5 py-3 font-medium">Étape</th>
                  <th className="px-5 py-3 font-medium">État</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(data ?? []).map((b) => (
                  <tr key={b.id} className="transition-colors hover:bg-surface-muted/60">
                    <td data-label="Référence" className="px-5 py-4 font-mono text-xs">
                      <Link href={`${ADMIN_BASE}/${b.id}`} className="focus-ring rounded">
                        {b.reference}
                      </Link>
                    </td>
                    <td data-primary className="px-5 py-4">
                      <Link href={`${ADMIN_BASE}/${b.id}`} className="focus-ring block rounded">
                        <span className="font-medium text-foreground">{b.holder?.organization ?? b.holder?.fullName}</span>
                        <span className="block text-xs text-muted-foreground">
                          avec {b.candidate.fullName}
                          {b.candidate.institution ? ` · ${b.candidate.institution}` : ""}
                        </span>
                      </Link>
                    </td>
                    <td data-label="Technologie" className="px-5 py-4 text-muted-foreground">
                      {b.technologyTitle ?? "-"}
                    </td>
                    <td data-label="Étape" className="px-5 py-4">
                      {BINOME_STEP_LABELS[b.step] ?? b.step}
                    </td>
                    <td data-label="État" className="px-5 py-4">
                      <BinomeStatusBadge status={b.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <CreateBinomeCard />
        <ConfigCard />
      </div>
    </div>
  );
}

function CreateBinomeCard() {
  const router = useRouter();
  const params = useSearchParams();
  const { busy, run } = useRun([["admin", "binomes"]]);
  const [technologyId, setTechnologyId] = useState(params.get("technologie") ?? "");
  const [problemId, setProblemId] = useState("");
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [candidateId, setCandidateId] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const { data: technologies, isError: technologiesFailed, error: technologiesError, refetch: reloadTechnologies } = useQuery({
    queryKey: ["admin", "technologies", "MATCHED"],
    queryFn: async () => (await apiClient.get<AdminTechnologyItem[]>("/admin/technologies?status=MATCHED")).data ?? [],
  });
  const { data: technology } = useQuery({
    queryKey: ["admin", "technologie", technologyId],
    queryFn: async () => (await apiClient.get<AdminTechnology>(`/admin/technologies/${technologyId}`)).data ?? null,
    enabled: !!technologyId,
  });
  const { data: candidates, isFetching, isError: candidatesFailed, error: candidatesError, refetch: reloadCandidates } = useQuery({
    queryKey: ["admin", "binomes", "candidats", debounced],
    queryFn: async () => (await apiClient.get<CandidateSearchItem[]>(`/admin/co-research/candidats?q=${encodeURIComponent(debounced)}`)).data ?? [],
    enabled: debounced.length >= 2,
  });
  const matches = technology?.matchReport?.matches ?? [];

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const created = await run(
      "create",
      () => apiClient.post<Binome>("/admin/co-research/binomes", { technologyId, problemId, candidateId, note }),
      "Binôme constitué",
    );
    if (created?.data) router.push(`${ADMIN_BASE}/${created.data.id}`);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Constituer un binôme</CardTitle>
        <CardDescription>
          Étape 2 du parcours : à partir d&apos;une technologie appariée et de l&apos;un de ses verrous, choisissez le jeune chercheur ou
          diplômé congolais.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-5" noValidate>
          <div>
            <Label htmlFor="binome-technology">Technologie appariée</Label>
            <Select
              id="binome-technology"
              value={technologyId}
              onChange={(e) => {
                setTechnologyId(e.target.value);
                setProblemId("");
              }}
            >
              <option value="">Choisir…</option>
              {(technologies ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.reference ? `${t.reference} · ` : ""}
                  {t.title} ({t.holder.organization ?? t.holder.fullName})
                </option>
              ))}
            </Select>
            {technologiesFailed && !technologies ? (
              <div className="mt-2">
                <LoadError error={technologiesError} onRetry={() => void reloadTechnologies()} />
              </div>
            ) : (
              (technologies ?? []).length === 0 && <HelpText>Aucune technologie appariée (rapport d&apos;appariement publié) pour le moment.</HelpText>
            )}
          </div>
          <div>
            <Label htmlFor="binome-problem">Verrou (sourcing)</Label>
            <Select id="binome-problem" value={problemId} onChange={(e) => setProblemId(e.target.value)} disabled={!technologyId}>
              <option value="">Choisir…</option>
              {matches.map((m) => (
                <option key={m.problem.id} value={m.problem.id}>
                  {m.problem.title} · {m.problem.company.name}
                </option>
              ))}
            </Select>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">Membre congolais</legend>
            <Label htmlFor="binome-candidate-search" className="sr-only">
              Rechercher un étudiant ou un chercheur
            </Label>
            <Input
              id="binome-candidate-search"
              type="search"
              placeholder="Nom ou adresse électronique (2 caractères au moins)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {isFetching && <Spinner />}
            {candidatesFailed && !isFetching && <LoadError error={candidatesError} onRetry={() => void reloadCandidates()} />}
            {debounced.length >= 2 && !isFetching && !candidatesFailed && (candidates ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">Aucun compte étudiant ou chercheur actif ne correspond.</p>
            )}
            <ul className="max-h-64 space-y-1 overflow-y-auto">
              {(candidates ?? []).map((c) => (
                <li key={c.id}>
                  <label
                    className={`flex min-w-0 cursor-pointer items-start gap-2 rounded-lg border p-2 text-sm ${candidateId === c.id ? "border-primary bg-primary-50" : "border-border"}`}
                  >
                    <input
                      type="radio"
                      name="binome-candidate"
                      className="mt-1"
                      value={c.id}
                      checked={candidateId === c.id}
                      disabled={c.hasActiveBinome}
                      onChange={() => setCandidateId(c.id)}
                    />
                    <span className="min-w-0">
                      <span className="block break-words font-medium text-foreground">
                        {c.fullName} <span className="font-normal text-muted-foreground">({c.space === "chercheur" ? "chercheur" : "étudiant"})</span>
                      </span>
                      <span className="block break-words text-xs text-muted-foreground">
                        {[c.email, c.institution, c.detail].filter(Boolean).join(" · ")}
                        {c.hasActiveBinome ? " · déjà engagé dans un binôme en cours" : ""}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <div>
            <Label htmlFor="binome-note">Motifs de la sélection (interne)</Label>
            <Textarea id="binome-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <Button type="submit" loading={busy === "create"} disabled={!technologyId || !problemId || !candidateId}>
            <Plus className="h-4 w-4" />
            Constituer le binôme
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function ConfigCard() {
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["admin", "binomes", "parametres"],
    queryFn: async () => (await apiClient.get<GrantBounds>("/admin/co-research/parametres")).data ?? null,
  });
  if (isError && !data) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!data) return <Skeleton className="h-48 w-full" />;
  return <ConfigForm key={data.updatedAt ?? "init"} bounds={data} />;
}

function ConfigForm({ bounds }: { bounds: GrantBounds }) {
  const { busy, run } = useRun([["admin", "binomes", "parametres"]]);
  const [min, setMin] = useState(bounds.bourseMinUsd);
  const [max, setMax] = useState(bounds.bourseMaxUsd);
  const [confirmed, setConfirmed] = useState(bounds.bourseBoundsConfirmed);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Bornes de la bourse de R&amp;D</CardTitle>
        <CardDescription>2 500 à 10 000 USD selon la note de présentation (Fonds ICL-ASBL).</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void run("config", () => apiClient.put("/admin/co-research/parametres", { bourseMinUsd: min, bourseMaxUsd: max, bourseBoundsConfirmed: confirmed }), "Bornes enregistrées");
          }}
        >
          {!bounds.bourseBoundsConfirmed && <Badge tone="warning">À confirmer par la direction</Badge>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <div>
              <Label htmlFor="bourse-min">Minimum (USD)</Label>
              <Input id="bourse-min" inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="bourse-max">Maximum (USD)</Label>
              <Input id="bourse-max" inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} />
            </div>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 h-4 w-4" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            <span>Bornes confirmées par la direction</span>
          </label>
          <Button type="submit" variant="outline" loading={busy === "config"}>
            Enregistrer
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

// --- Fiche d'un binôme -----------------------------------------------------------------------------

export function AdminBinomeDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: binome, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "binome", id],
    queryFn: async () => (await apiClient.get<Binome>(`/admin/co-research/binomes/${id}`)).data ?? null,
    enabled: !!id,
  });
  const back = (
    <Link href={ADMIN_BASE} className="focus-ring inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" />
      Retour aux binômes
    </Link>
  );
  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }
  if (isError && !binome && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (isError || !binome || !binome.work) {
    return (
      <div className="space-y-6">
        {back}
        <EmptyState title="Binôme introuvable" />
      </div>
    );
  }
  const closed = binome.status !== "ACTIVE";
  const key = binome.updatedAt;

  return (
    <div className="mx-auto min-w-0 max-w-6xl space-y-6">
      {back}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-xs font-semibold text-kicker">{binome.reference}</p>
          <h1 className="mt-1 break-words font-display text-2xl font-bold text-foreground">
            {binome.holder?.fullName} &amp; {binome.candidate.fullName}
          </h1>
          <p className="mt-1 break-words text-sm text-muted-foreground">
            {binome.technology?.title ?? "Technologie détachée"}
            {binome.technologyId && (
              <>
                {" · "}
                <Link href={`/admin/technologies/${binome.technologyId}`} className="focus-ring rounded text-primary hover:underline">
                  fiche technologie
                </Link>
              </>
            )}
          </p>
        </div>
        <BinomeStatusBadge status={binome.status} />
      </div>
      <BinomeStepper step={binome.step} status={binome.status} />
      <TransitionCard binome={binome} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="min-w-0 space-y-6">
          <ImmersionForm key={`imm-${key}`} binome={binome} disabled={closed} />
          <CapitalForm key={`cap-${key}`} binome={binome} disabled={closed} />
          <PlanForm key={`plan-${key}`} binome={binome} disabled={closed} />
          <PmeForm key={`pme-${key}`} binome={binome} disabled={closed} />
          <GrantForm key={`grant-${key}`} binome={binome} disabled={closed} />
          <ContractForm key={`ct-${key}`} binome={binome} disabled={closed} />
          <PackageForm key={`pk-${key}`} binome={binome} disabled={closed} />
        </div>
        <div className="min-w-0 space-y-6">
          <MembersCard binome={binome} />
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Historique</CardTitle>
              <CardDescription>En ajout seul, visible des deux membres.</CardDescription>
            </CardHeader>
            <CardContent>
              <EventList events={binome.events} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function useSave(binome: Binome) {
  const { busy, run } = useRun([["admin", "binome", binome.id], ["admin", "binomes"]]);
  const save = (section: string, values: unknown, label: string) =>
    run(section, () => apiClient.patch(`/admin/co-research/binomes/${binome.id}`, { [section]: values }), label);
  return { busy, run, save };
}

function FormCard({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

const blank = (v: string) => (v.trim() === "" ? null : v.trim());

function TransitionCard({ binome }: { binome: Binome }) {
  const { busy, run } = useRun([["admin", "binome", binome.id], ["admin", "binomes"]]);
  const [comment, setComment] = useState("");
  const transition = (action: string, label: string) =>
    run(action, () => apiClient.post(`/admin/co-research/binomes/${binome.id}/transition`, { action, comment }), label).then((r) => {
      if (r) setComment("");
    });
  if (binome.status !== "ACTIVE") {
    return (
      <Card>
        <CardContent className="p-5 text-sm text-muted-foreground">
          Parcours clos le {formatDate(binome.closedAt)} : le binôme n&apos;est plus modifiable.
        </CardContent>
      </Card>
    );
  }
  const last = binome.step === "SUBCONTRACTING";
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        {binome.missingForNextStep.length > 0 ? (
          <div className="flex gap-2 text-sm" role="status">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
            <div className="min-w-0">
              <p className="font-medium text-foreground">{last ? "Avant d'achever le parcours :" : "Avant de passer à l'étape suivante :"}</p>
              <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                {binome.missingForNextStep.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <p className="text-sm text-success">{last ? "Toutes les conditions sont réunies pour achever le parcours." : "Toutes les conditions de l'étape sont réunies."}</p>
        )}
        <div>
          <Label htmlFor="binome-comment">Message aux deux membres (facultatif pour l&apos;avancement, requis pour un arrêt)</Label>
          <Textarea id="binome-comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void transition("ADVANCE", last ? "Parcours achevé" : "Étape suivante")} loading={busy === "ADVANCE"} disabled={binome.missingForNextStep.length > 0}>
            {last ? "Achever le parcours" : "Passer à l'étape suivante"}
          </Button>
          <Button variant="outline" onClick={() => void transition("COMMENT", "Message envoyé")} loading={busy === "COMMENT"} disabled={comment.trim().length < 5}>
            Envoyer le message
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (window.confirm("Arrêter définitivement le parcours de ce binôme ?")) void transition("ABANDON", "Parcours arrêté");
            }}
            loading={busy === "ABANDON"}
            disabled={comment.trim().length < 5}
          >
            Arrêter le parcours
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function MembersCard({ binome }: { binome: Binome }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Membres et verrou</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Détenteur (chercheur étranger)</p>
          <p className="break-words text-foreground">
            {binome.holder?.fullName} · {binome.holder?.organization}
            {binome.holder?.country ? ` (${binome.holder.country})` : ""}
          </p>
          <p className="break-words text-xs text-muted-foreground">{binome.holder?.email}</p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Membre congolais</p>
          <p className="break-words text-foreground">
            {binome.candidate.fullName} ({binome.candidate.space === "chercheur" ? "chercheur" : "étudiant"})
          </p>
          <p className="break-words text-xs text-muted-foreground">{[binome.candidate.email, binome.candidate.institution].filter(Boolean).join(" · ")}</p>
          <p className="text-xs text-muted-foreground">
            {binome.candidateConfidentialityAt
              ? `Engagement de confidentialité signé le ${formatDate(binome.candidateConfidentialityAt)}`
              : "Engagement de confidentialité non signé"}
          </p>
        </div>
        {binome.problem && (
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Verrou d&apos;origine</p>
            <p className="break-words text-foreground">{binome.problem.title}</p>
            <p className="text-xs text-muted-foreground">
              {binome.problem.company.name}
              {binome.problem.isAnonymous ? " (anonyme pour les membres)" : ""} · {binome.problem.guichet.name}
            </p>
          </div>
        )}
        {binome.selectionNote && (
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Motifs de la sélection</p>
            <p className="whitespace-pre-wrap break-words text-foreground">{binome.selectionNote}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ImmersionForm({ binome, disabled }: { binome: Binome; disabled: boolean }) {
  const w = binome.work!;
  const { busy, save } = useSave(binome);
  const [f, setF] = useState({
    immersionLocation: w.immersionLocation,
    immersionStartDate: w.immersionStartDate ?? "",
    immersionEndDate: w.immersionEndDate ?? "",
    memoirTitle: w.memoirTitle,
    memoirStatus: w.memoirStatus,
  });
  return (
    <FormCard title="Immersion & co-création" description="Bootcamp (Kinshasa ou province) et mémoire d'entreprise appliqué rédigé en commun.">
      <form
        className="grid gap-4 sm:grid-cols-2"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save("immersion", { ...f, immersionStartDate: f.immersionStartDate || null, immersionEndDate: f.immersionEndDate || null }, "Immersion enregistrée");
        }}
      >
        <fieldset disabled={disabled} className="contents">
          <div className="sm:col-span-2">
            <Label htmlFor="imm-location">Lieu du bootcamp</Label>
            <Input id="imm-location" value={f.immersionLocation} onChange={(e) => setF({ ...f, immersionLocation: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="imm-start">Début</Label>
            <Input id="imm-start" type="date" value={f.immersionStartDate} onChange={(e) => setF({ ...f, immersionStartDate: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="imm-end">Fin</Label>
            <Input id="imm-end" type="date" value={f.immersionEndDate} onChange={(e) => setF({ ...f, immersionEndDate: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="imm-memoir">Titre du mémoire d&apos;entreprise appliqué</Label>
            <Input id="imm-memoir" value={f.memoirTitle} onChange={(e) => setF({ ...f, memoirTitle: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="imm-memoir-status">État du mémoire</Label>
            <Select id="imm-memoir-status" value={f.memoirStatus} onChange={(e) => setF({ ...f, memoirStatus: e.target.value })}>
              {MEMOIR_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" variant="outline" loading={busy === "immersion"}>
              Enregistrer
            </Button>
          </div>
        </fieldset>
      </form>
    </FormCard>
  );
}

function CapitalForm({ binome, disabled }: { binome: Binome; disabled: boolean }) {
  const w = binome.work!;
  const { busy, save } = useSave(binome);
  const [f, setF] = useState({
    candidateShare: w.candidateShare ?? "",
    localCoowner: w.localCoowner,
    localCoownerShare: w.localCoownerShare ?? "0",
    foreignShare: w.foreignShare ?? "",
    management: w.management ?? "",
    contributionType: w.contributionType ?? "",
    contributionValueUsd: w.contributionValueUsd ?? "",
    contributionDescription: w.contributionDescription,
  });
  const errors = useMemo(() => capitalErrors(f), [f]);
  const num = (v: string) => Number(v.replace(",", ".")) || 0;
  const congolese = num(f.candidateShare) + (f.localCoowner === "NONE" ? 0 : num(f.localCoownerShare));
  const complete = errors.length === 0 && f.management !== "" && f.contributionType !== "";

  return (
    <FormCard
      title="Capital et gouvernance de la future MPME"
      description="Loi n° 26/018 : 51 % au moins détenus par le membre congolais (ou en copropriété avec l'incubateur / le Fonds R&D), 49 % au plus par le chercheur étranger."
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save(
            "capital",
            {
              ...f,
              localCoownerShare: f.localCoowner === "NONE" ? "0" : f.localCoownerShare,
              contributionValueUsd: blank(f.contributionValueUsd),
            },
            "Répartition du capital enregistrée",
          );
        }}
      >
        <fieldset disabled={disabled} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="cap-candidate">Membre congolais (%)</Label>
              <Input id="cap-candidate" inputMode="decimal" value={f.candidateShare} onChange={(e) => setF({ ...f, candidateShare: e.target.value })} aria-describedby="cap-errors" />
            </div>
            <div>
              <Label htmlFor="cap-coowner">Copropriétaire congolais</Label>
              <Select id="cap-coowner" value={f.localCoowner} onChange={(e) => setF({ ...f, localCoowner: e.target.value, localCoownerShare: e.target.value === "NONE" ? "0" : f.localCoownerShare })}>
                {LOCAL_COOWNERS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="cap-coowner-share">Part du copropriétaire (%)</Label>
              <Input
                id="cap-coowner-share"
                inputMode="decimal"
                value={f.localCoowner === "NONE" ? "0" : f.localCoownerShare}
                disabled={f.localCoowner === "NONE"}
                onChange={(e) => setF({ ...f, localCoownerShare: e.target.value })}
                aria-describedby="cap-errors"
              />
            </div>
            <div>
              <Label htmlFor="cap-foreign">Chercheur étranger (%)</Label>
              <Input id="cap-foreign" inputMode="decimal" value={f.foreignShare} onChange={(e) => setF({ ...f, foreignShare: e.target.value })} aria-describedby="cap-errors" />
            </div>
            <div className="sm:col-span-2 flex items-end">
              <p className="text-sm text-muted-foreground">
                Part congolaise : <span className={congolese >= 51 ? "font-semibold text-success" : "font-semibold text-danger"}>{congolese} %</span> · part
                étrangère : <span className={num(f.foreignShare) <= 49 ? "font-semibold text-success" : "font-semibold text-danger"}>{num(f.foreignShare)} %</span>
              </p>
            </div>
          </div>
          <CapitalBar
            candidate={num(f.candidateShare)}
            coowner={f.localCoowner === "NONE" ? 0 : num(f.localCoownerShare)}
            foreign={num(f.foreignShare)}
            coownerLabel={LOCAL_COOWNERS.find((o) => o.value === f.localCoowner)?.label ?? "Copropriétaire"}
          />
          <div id="cap-errors" aria-live="polite">
            {errors.map((err) => (
              <FieldError key={err} message={err} />
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="cap-management">Gouvernance</Label>
              <Select id="cap-management" value={f.management} onChange={(e) => setF({ ...f, management: e.target.value })}>
                <option value="">Choisir…</option>
                {MANAGEMENT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="cap-contribution">Apport de la technologie</Label>
              <Select id="cap-contribution" value={f.contributionType} onChange={(e) => setF({ ...f, contributionType: e.target.value })}>
                <option value="">Choisir…</option>
                {CONTRIBUTION_TYPES.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="cap-value">Valorisation de l&apos;apport (USD, facultatif)</Label>
              <Input id="cap-value" inputMode="decimal" value={f.contributionValueUsd} onChange={(e) => setF({ ...f, contributionValueUsd: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="cap-desc">Précisions</Label>
              <Textarea id="cap-desc" rows={2} value={f.contributionDescription} onChange={(e) => setF({ ...f, contributionDescription: e.target.value })} />
            </div>
          </div>
          <Button type="submit" variant="outline" loading={busy === "capital"} disabled={!complete}>
            Enregistrer la répartition
          </Button>
        </fieldset>
      </form>
    </FormCard>
  );
}

function PlanForm({ binome, disabled }: { binome: Binome; disabled: boolean }) {
  const w = binome.work!;
  const { busy, save, run } = useSave(binome);
  const [f, setF] = useState({ planDurationMonths: w.planDurationMonths ? String(w.planDurationMonths) : "", planStartDate: w.planStartDate ?? "", planObjectives: w.planObjectives });
  const [milestone, setMilestone] = useState({ title: "", month: "", description: "" });
  const months = Number(f.planDurationMonths);
  const durationError = f.planDurationMonths !== "" && (!Number.isInteger(months) || months < 12 || months > 24) ? "Le plan dure de 12 à 24 mois." : undefined;

  return (
    <FormCard title="Plan de compagnonnage technique" description="Obligation de transfert de compétences : 12 à 24 mois, pour que l'équipe locale maîtrise intégralement la technologie.">
      <form
        className="grid gap-4 sm:grid-cols-2"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save(
            "plan",
            { planDurationMonths: f.planDurationMonths ? months : null, planStartDate: f.planStartDate || null, planObjectives: f.planObjectives },
            "Plan enregistré",
          );
        }}
      >
        <fieldset disabled={disabled} className="contents">
          <div>
            <Label htmlFor="plan-duration">Durée (mois)</Label>
            <Input id="plan-duration" type="number" min={12} max={24} value={f.planDurationMonths} onChange={(e) => setF({ ...f, planDurationMonths: e.target.value })} />
            <FieldError message={durationError} />
          </div>
          <div>
            <Label htmlFor="plan-start">Début</Label>
            <Input id="plan-start" type="date" value={f.planStartDate} onChange={(e) => setF({ ...f, planStartDate: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="plan-objectives">Objectifs du transfert de compétences</Label>
            <Textarea id="plan-objectives" rows={3} value={f.planObjectives} onChange={(e) => setF({ ...f, planObjectives: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" variant="outline" loading={busy === "plan"} disabled={!!durationError}>
              Enregistrer le plan
            </Button>
          </div>
        </fieldset>
      </form>

      <div className="mt-6 space-y-3 border-t border-border pt-4">
        <h3 className="text-sm font-semibold text-foreground">Jalons</h3>
        {binome.milestones.length === 0 ? (
          <MilestoneList milestones={[]} />
        ) : (
          <ul className="divide-y divide-border">
            {binome.milestones.map((m) => (
              <li key={m.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="min-w-0 break-words">
                  Mois {m.month} : {m.title}
                </span>
                <span className="w-44">
                  <Label htmlFor={`ms-${m.id}`} className="sr-only">
                    État du jalon {m.title}
                  </Label>
                  <Select
                    id={`ms-${m.id}`}
                    value={m.status}
                    disabled={disabled || busy !== null}
                    onChange={(e) =>
                      void run("milestone", () => apiClient.patch(`/admin/co-research/binomes/${binome.id}/jalons/${m.id}`, { status: e.target.value }), "Jalon mis à jour")
                    }
                  >
                    {MILESTONE_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </Select>
                </span>
              </li>
            ))}
          </ul>
        )}
        {!disabled && w.planDurationMonths && (
          <form
            className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_auto] sm:items-end"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                "milestone-add",
                () => apiClient.post(`/admin/co-research/binomes/${binome.id}/jalons`, { title: milestone.title, month: Number(milestone.month), description: milestone.description }),
                "Jalon ajouté",
              ).then((r) => r && setMilestone({ title: "", month: "", description: "" }));
            }}
          >
            <div>
              <Label htmlFor="ms-title">Nouveau jalon</Label>
              <Input id="ms-title" value={milestone.title} onChange={(e) => setMilestone({ ...milestone, title: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="ms-month">Mois</Label>
              <Input id="ms-month" type="number" min={1} max={w.planDurationMonths} value={milestone.month} onChange={(e) => setMilestone({ ...milestone, month: e.target.value })} />
            </div>
            <Button
              type="submit"
              variant="outline"
              loading={busy === "milestone-add"}
              disabled={milestone.title.trim().length < 3 || !(Number(milestone.month) >= 1 && Number(milestone.month) <= w.planDurationMonths)}
            >
              Ajouter
            </Button>
          </form>
        )}
        {!w.planDurationMonths && <HelpText>Fixez la durée du plan pour ajouter des jalons.</HelpText>}
      </div>
    </FormCard>
  );
}

function PmeForm({ binome, disabled }: { binome: Binome; disabled: boolean }) {
  const w = binome.work!;
  const { busy, save } = useSave(binome);
  const [f, setF] = useState({ pmeName: w.pmeName, pmeLegalForm: w.pmeLegalForm, pmeRccm: w.pmeRccm, pmeNif: w.pmeNif, pmeArsp: w.pmeArsp, pmeRegisteredOn: w.pmeRegisteredOn ?? "" });
  const field = (key: keyof typeof f, label: string, type = "text") => (
    <div>
      <Label htmlFor={`pme-${key}`}>{label}</Label>
      <Input id={`pme-${key}`} type={type} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
    </div>
  );
  return (
    <FormCard title="Création de la MPME" description="Immatriculation (RCCM / NIF / ARSP) à 51 % RDC / 49 % international.">
      <form
        className="grid gap-4 sm:grid-cols-2"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save("pme", { ...f, pmeRegisteredOn: f.pmeRegisteredOn || null }, "MPME enregistrée");
        }}
      >
        <fieldset disabled={disabled} className="contents">
          {field("pmeName", "Dénomination")}
          {field("pmeLegalForm", "Forme juridique")}
          {field("pmeRccm", "Numéro RCCM")}
          {field("pmeNif", "Numéro d'identification fiscale (NIF)")}
          {field("pmeArsp", "Numéro ARSP")}
          {field("pmeRegisteredOn", "Date d'immatriculation", "date")}
          <div className="sm:col-span-2">
            <Button type="submit" variant="outline" loading={busy === "pme"}>
              Enregistrer
            </Button>
          </div>
        </fieldset>
      </form>
    </FormCard>
  );
}

function GrantForm({ binome, disabled }: { binome: Binome; disabled: boolean }) {
  const w = binome.work!;
  const bounds = binome.grantBounds;
  const { busy, save } = useSave(binome);
  const [f, setF] = useState({ grantStatus: w.grantStatus, grantAmountUsd: w.grantAmountUsd ?? "", grantReference: w.grantReference, grantDecidedOn: w.grantDecidedOn ?? "", grantPaidOn: w.grantPaidOn ?? "" });
  const amount = Number(f.grantAmountUsd.replace(",", "."));
  const outOfBounds = f.grantStatus !== "NONE" && (f.grantAmountUsd === "" || Number.isNaN(amount) || amount < Number(bounds.bourseMinUsd) || amount > Number(bounds.bourseMaxUsd));
  return (
    <FormCard title="Bourse de R&D" description={`Fonds ICL-ASBL : ${formatUsd(bounds.bourseMinUsd)} à ${formatUsd(bounds.bourseMaxUsd)}${bounds.bourseBoundsConfirmed ? "" : " (bornes à confirmer)"}.`}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save(
            "grant",
            { ...f, grantAmountUsd: blank(f.grantAmountUsd), grantDecidedOn: f.grantDecidedOn || null, grantPaidOn: f.grantPaidOn || null },
            "Bourse enregistrée",
          );
        }}
      >
        <fieldset disabled={disabled} className="contents">
          <div>
            <Label htmlFor="grant-status">État</Label>
            <Select id="grant-status" value={f.grantStatus} onChange={(e) => setF({ ...f, grantStatus: e.target.value })}>
              {GRANT_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="grant-amount">Montant (USD)</Label>
            <Input id="grant-amount" inputMode="decimal" value={f.grantAmountUsd} onChange={(e) => setF({ ...f, grantAmountUsd: e.target.value })} />
            <FieldError message={outOfBounds ? `Montant compris entre ${formatUsd(bounds.bourseMinUsd)} et ${formatUsd(bounds.bourseMaxUsd)}.` : undefined} />
          </div>
          <div>
            <Label htmlFor="grant-ref">Référence de la décision</Label>
            <Input id="grant-ref" value={f.grantReference} onChange={(e) => setF({ ...f, grantReference: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="grant-decided">Décidée le</Label>
            <Input id="grant-decided" type="date" value={f.grantDecidedOn} onChange={(e) => setF({ ...f, grantDecidedOn: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="grant-paid">Versée le</Label>
            <Input id="grant-paid" type="date" value={f.grantPaidOn} onChange={(e) => setF({ ...f, grantPaidOn: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <HelpText>Subvention simplement enregistrée ici : son paiement suit le circuit financier du Programme.</HelpText>
            <Button type="submit" variant="outline" className="mt-2" loading={busy === "grant"} disabled={outOfBounds}>
              Enregistrer
            </Button>
          </div>
        </fieldset>
      </form>
    </FormCard>
  );
}

function ContractForm({ binome, disabled }: { binome: Binome; disabled: boolean }) {
  const w = binome.work!;
  const { busy, save } = useSave(binome);
  const [f, setF] = useState({
    contractPrincipal: w.contractPrincipal,
    contractReference: w.contractReference,
    contractObject: w.contractObject,
    contractSignedOn: w.contractSignedOn ?? "",
    contractAmountUsd: w.contractAmountUsd ?? "",
    cashflowStatus: w.cashflowStatus,
  });
  return (
    <FormCard title="Contrat de sous-traitance" description="Enregistrement du contrat signé avec l'industriel. L'escompte du bon à payer relève de Cash-Flow Direct.">
      <form
        className="grid gap-4 sm:grid-cols-2"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save("contract", { ...f, contractSignedOn: f.contractSignedOn || null, contractAmountUsd: blank(f.contractAmountUsd) }, "Contrat enregistré");
        }}
      >
        <fieldset disabled={disabled} className="contents">
          <div>
            <Label htmlFor="ct-principal">Donneur d&apos;ordres</Label>
            <Input id="ct-principal" value={f.contractPrincipal} onChange={(e) => setF({ ...f, contractPrincipal: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="ct-ref">Référence du contrat</Label>
            <Input id="ct-ref" value={f.contractReference} onChange={(e) => setF({ ...f, contractReference: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="ct-signed">Signé le</Label>
            <Input id="ct-signed" type="date" value={f.contractSignedOn} onChange={(e) => setF({ ...f, contractSignedOn: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="ct-amount">Montant (USD, facultatif)</Label>
            <Input id="ct-amount" inputMode="decimal" value={f.contractAmountUsd} onChange={(e) => setF({ ...f, contractAmountUsd: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="ct-object">Objet</Label>
            <Textarea id="ct-object" rows={2} value={f.contractObject} onChange={(e) => setF({ ...f, contractObject: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="ct-cashflow">Escompte du bon à payer</Label>
            <Select id="ct-cashflow" value={f.cashflowStatus} onChange={(e) => setF({ ...f, cashflowStatus: e.target.value })}>
              {CASHFLOW_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
            <HelpText>
              <Link href="/cash-flow-direct" className="focus-ring rounded text-primary hover:underline">
                Page Cash-Flow Direct
              </Link>
            </HelpText>
          </div>
          <div className="flex items-end">
            <Button type="submit" variant="outline" loading={busy === "contract"} disabled={f.cashflowStatus !== "NOT_REQUESTED" && !f.contractSignedOn}>
              Enregistrer
            </Button>
          </div>
        </fieldset>
      </form>
    </FormCard>
  );
}

function PackageForm({ binome, disabled }: { binome: Binome; disabled: boolean }) {
  const { busy, save } = useSave(binome);
  const [items, setItems] = useState(binome.welcomePackage.map((i) => ({ key: i.key, label: i.label, status: i.status, note: i.note })));
  return (
    <FormCard title="Welcoming Package" description="Accompagnement du chercheur étranger : mobilité, visas, accès privilégié au financement (suivi interne, sans échange avec des services externes).">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save("welcomePackage", items.map(({ key, status, note }) => ({ key, status, note })), "Welcoming Package enregistré");
        }}
      >
        <fieldset disabled={disabled} className="space-y-4">
          {items.map((item, index) => (
            <div key={item.key} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem]">
              <div className="min-w-0">
                <Label htmlFor={`pk-note-${item.key}`}>{item.label}</Label>
                <Input
                  id={`pk-note-${item.key}`}
                  placeholder="Note de suivi"
                  value={item.note}
                  onChange={(e) => setItems(items.map((it, i) => (i === index ? { ...it, note: e.target.value } : it)))}
                />
              </div>
              <div>
                <Label htmlFor={`pk-status-${item.key}`}>État</Label>
                <Select id={`pk-status-${item.key}`} value={item.status} onChange={(e) => setItems(items.map((it, i) => (i === index ? { ...it, status: e.target.value } : it)))}>
                  {PACKAGE_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          ))}
          <Button type="submit" variant="outline" loading={busy === "welcomePackage"}>
            Enregistrer
          </Button>
        </fieldset>
      </form>
    </FormCard>
  );
}
