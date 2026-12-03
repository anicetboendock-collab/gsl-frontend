"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, CheckCircle2, CloudOff, Loader2, Printer, Save, ShieldCheck, X } from "lucide-react";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { useSession } from "@/hooks/use-session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/tco/dialog";
import { FormError, QueryState } from "@/components/admin-programme/kit";
import {
  CommentsPanel,
  CopyFingerprint,
  DecisionPanel,
  ExportLinks,
  HistoryPanel,
  SignaturesPanel,
  SubmitDialog,
  VersionsPanel,
} from "@/components/tco/dossier-panels";
import { useExchangeRates, useTcoDossier, useTcoForm, useTcoVersion } from "@/components/tco/queries";
import { TcoReport } from "@/components/tco/report";
import { TcoForm } from "@/components/tco/tco-form";
import { useLiveCalculation } from "@/components/tco/use-live-calculation";
import { TcoAccessGuard } from "@/components/tco/access";
import { ComparePanel, DuplicateButton, IndicativeNotice, SharePanel } from "@/components/tco/dossier-tools";
import {
  canonical,
  convertMonetary,
  DOSSIER_STATUS_LABELS,
  formatDateTime,
  parseNumber,
  type Currency,
  type Finances,
  type Hypotheses,
  type TcoComputation,
  type TcoDossierDetail,
  type TcoFormBundle,
  type TcoTool,
  type TcoVersion,
} from "@/lib/tco";

/**
 * Editeur d'un dossier TCO : saisie generee par le schema, apercu en direct calcule par le
 * serveur, versions en ajout seul (concurrence optimiste), brouillon local, historique,
 * echanges avec le Jury Special, signature et exports. En lecture seule pour le Jury,
 * l'encadrement, l'administration et tout dossier fige.
 */

interface WorkState {
  hypotheses: Hypotheses;
  finances: Finances;
  currency: Currency;
}

interface LocalDraft {
  baseVersion: number;
  work: WorkState;
  savedAt: string;
}

const draftKey = (id: string) => `gcl.tco.brouillon.${id}`;

function readDraft(id: string): LocalDraft | null {
  try {
    const raw = window.localStorage.getItem(draftKey(id));
    return raw ? (JSON.parse(raw) as LocalDraft) : null;
  } catch {
    return null;
  }
}

function writeDraft(id: string, draft: LocalDraft | null) {
  try {
    if (draft) window.localStorage.setItem(draftKey(id), JSON.stringify(draft));
    else window.localStorage.removeItem(draftKey(id));
  } catch {
    /* stockage plein ou interdit : le brouillon local est un confort, pas une garantie */
  }
}

function serverState(dossier: TcoDossierDetail, form: TcoFormBundle): WorkState {
  const v = dossier.latestVersion;
  if (v) return { hypotheses: v.hypotheses, finances: v.finances, currency: v.currency };
  // Nouveau dossier : pre-rempli avec les donnees du profil (jamais avec les exemples fictifs).
  return { hypotheses: dossier.prefill ?? form.blank, finances: form.financesDefault, currency: "USD" };
}

type TabId = "saisie" | "versions" | "comparer" | "historique" | "echanges" | "signatures" | "partage";

function Tabs({ tabs, active, onChange }: { tabs: { id: TabId; label: string }[]; active: TabId; onChange: (t: TabId) => void }) {
  return (
    <div role="tablist" aria-label="Sections du dossier" className="tco-no-print -mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={`tco-tab-${t.id}`}
          aria-selected={active === t.id}
          aria-controls={`tco-panel-${t.id}`}
          onClick={() => onChange(t.id)}
          className={cn(
            "focus-ring shrink-0 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            active === t.id ? "bg-primary-50 text-primary-700" : "text-muted-foreground hover:bg-surface-muted hover:text-foreground",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

function Banner({ tone, icon, children }: { tone: "warning" | "danger" | "success" | "info"; icon?: ReactNode; children: ReactNode }) {
  const cls = {
    warning: "bg-warning/10",
    danger: "bg-danger/10",
    success: "bg-success/10",
    info: "bg-primary-50/60",
  }[tone];
  return (
    <div className={cn("flex gap-3 rounded-xl border p-3 text-sm text-foreground", cls)} role="status">
      {icon}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function ResultsCard({
  title,
  status,
  computation,
  placeholder,
}: {
  title: string;
  status: ReactNode;
  computation: TcoComputation | null;
  placeholder: string;
}) {
  return (
    <section aria-labelledby="tco-results-title" className="min-w-0 rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <h2 id="tco-results-title" className="font-display text-lg font-semibold text-foreground">
          {title}
        </h2>
        <div className="text-xs text-muted-foreground" aria-live="polite">
          {status}
        </div>
      </div>
      <div className="mt-4">{computation ? <TcoReport blocks={computation.report} /> : <p className="text-sm text-muted-foreground">{placeholder}</p>}</div>
    </section>
  );
}

export function TcoDossierEditor({ basePath, tool }: { basePath: string; tool?: TcoTool }) {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const dossierQ = useTcoDossier(id);
  const formQ = useTcoForm(dossierQ.data?.tool, dossierQ.data?.tab);

  const body = (() => {
    if (dossierQ.isLoading || (dossierQ.data && formQ.isLoading)) {
      return (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      );
    }
    if (dossierQ.error || !dossierQ.data) {
      const notFound = dossierQ.error instanceof ApiClientError && dossierQ.error.status === 404;
      return (
        <EmptyState
          title={notFound ? "Dossier introuvable" : "Dossier indisponible"}
          description={notFound ? "Ce dossier n'existe pas ou ne vous est pas accessible." : errorMessage(dossierQ.error)}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {!notFound && (
                <Button type="button" onClick={() => void dossierQ.refetch()}>
                  Réessayer
                </Button>
              )}
              <Link href={basePath}>
                <Button variant="outline">Retour à la liste</Button>
              </Link>
            </div>
          }
        />
      );
    }
    if (formQ.error || !formQ.data) {
      return (
        <EmptyState
          title="Formulaire indisponible"
          description={errorMessage(formQ.error, "Le schéma du formulaire n'a pas pu être chargé.")}
          action={
            <Button type="button" variant="outline" onClick={() => void formQ.refetch()}>
              Réessayer
            </Button>
          }
        />
      );
    }
    return <Workspace key={dossierQ.data.id} dossier={dossierQ.data} form={formQ.data} basePath={basePath} />;
  })();

  return tool ? <TcoAccessGuard tool={tool}>{body}</TcoAccessGuard> : body;
}

function Workspace({ dossier, form, basePath }: { dossier: TcoDossierDetail; form: TcoFormBundle; basePath: string }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user } = useSession();
  const rates = useExchangeRates();
  const latestRate = rates.data?.latest ?? null;

  const base = useMemo(() => serverState(dossier, form), [dossier, form]);
  const baseVersion = dossier.latestVersionNumber ?? 0;
  const [work, setWork] = useState<WorkState>(base);
  const [tab, setTab] = useState<TabId>("saisie");
  const [viewing, setViewing] = useState<number | null>(null);
  const [restore, setRestore] = useState<LocalDraft | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [conflict, setConflict] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [exampleLoaded, setExampleLoaded] = useState(false);
  const draftChecked = useRef(false);
  const lastBaseKey = useRef(canonical(base));
  const forceReload = useRef(false);

  // Le dossier a change cote serveur (version enregistree, decision...) : la saisie de travail suit
  // la nouvelle version si elle n'avait pas ete modifiee.
  useEffect(() => {
    const key = canonical(base);
    if (key === lastBaseKey.current) return;
    const previous = lastBaseKey.current;
    const reload = forceReload.current;
    forceReload.current = false;
    setWork((current) => (reload || canonical(current) === previous ? base : current));
    lastBaseKey.current = key;
  }, [base]);

  const editable = dossier.canEdit && viewing === null;
  const dirty = dossier.canEdit && canonical(work) !== canonical(base);

  // Brouillon local : proposition de reprise a l'ouverture, puis sauvegarde continue.
  useEffect(() => {
    if (!dossier.canEdit || draftChecked.current) return;
    draftChecked.current = true;
    const draft = readDraft(dossier.id);
    if (draft && canonical(draft.work) !== canonical(base)) setRestore(draft);
    else if (draft) writeDraft(dossier.id, null);
  }, [dossier.canEdit, dossier.id, base]);

  useEffect(() => {
    if (!dossier.canEdit || restore) return;
    const timer = window.setTimeout(() => {
      writeDraft(dossier.id, dirty ? { baseVersion, work, savedAt: new Date().toISOString() } : null);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [work, dirty, baseVersion, dossier.canEdit, dossier.id, restore]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const needsRate = work.currency === "CDF" || String(work.finances.pay).startsWith("CDF");
  const live = useLiveCalculation({
    enabled: editable,
    tool: dossier.tool,
    tab: dossier.tab,
    hypotheses: work.hypotheses,
    finances: work.finances,
    currency: work.currency,
    exchangeRateId: needsRate ? latestRate?.id : null,
    formParamsVersion: form.paramsVersion,
  });

  const viewedQ = useTcoVersion(dossier.id, viewing);
  const viewed: TcoVersion | null = viewing !== null ? (viewedQ.data ?? null) : null;

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["tco", "dossier", dossier.id] });
    await queryClient.invalidateQueries({ queryKey: ["tco", "dossiers"] });
  }, [queryClient, dossier.id]);

  async function saveVersion(fromVersion: number) {
    setSaving(true);
    setSaveError(null);
    try {
      const res = await apiClient.post<TcoVersion>(`/tco/dossiers/${dossier.id}/versions`, {
        baseVersion: fromVersion,
        hypotheses: work.hypotheses,
        finances: work.finances,
        currency: work.currency,
        ...(needsRate && latestRate ? { exchangeRateId: latestRate.id } : {}),
        note: note.trim(),
      });
      const saved = res.data!;
      const next: WorkState = { hypotheses: saved.hypotheses, finances: saved.finances, currency: saved.currency };
      lastBaseKey.current = canonical(next);
      setWork(next);
      writeDraft(dossier.id, null);
      setNote("");
      setSaveOpen(false);
      setConflict(null);
      toast.push({ variant: "success", title: `Version ${saved.number} enregistrée`, description: "Elle est figée et horodatée." });
      await refresh();
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 409 && typeof error.details?.latestVersion === "number") {
        setSaveOpen(false);
        setConflict(error.details.latestVersion as number);
      } else {
        setSaveError(errorMessage(error));
        toast.push({ variant: "error", title: "Version non enregistrée", description: errorMessage(error) });
        if (error instanceof ApiClientError && error.status === 409) await refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  function changeCurrency(next: Currency) {
    if (next === work.currency) return;
    const rate = latestRate ? parseNumber(latestRate.rate) : 0;
    if (!rate) {
      toast.push({ variant: "warning", title: "Aucun taux BCC enregistré", description: "La saisie en CDF n'est pas possible pour le moment." });
      return;
    }
    const factor = next === "CDF" ? rate : 1 / rate;
    setWork((w) => ({ ...w, currency: next, hypotheses: convertMonetary(form.schema, w.hypotheses, factor) }));
    toast.push({
      variant: "info",
      title: next === "CDF" ? "Montants convertis en CDF" : "Montants convertis en USD",
      description: `Au taux BCC du ${new Date(latestRate!.date).toLocaleDateString("fr-FR")}.`,
    });
  }

  const status = DOSSIER_STATUS_LABELS[dossier.status];
  const latest = dossier.latestVersion;
  const lastReview = dossier.reviews[dossier.reviews.length - 1];
  const shown: WorkState = viewed ? { hypotheses: viewed.hypotheses, finances: viewed.finances, currency: viewed.currency } : editable ? work : base;
  const shownRate = viewed ? viewed.exchangeRate : !editable ? (latest?.exchangeRate ?? null) : needsRate ? latestRate : null;

  let resultsTitle = "Résultats";
  let resultsStatus: ReactNode = null;
  let computation: TcoComputation | null = null;
  if (viewed) {
    computation = viewed.results;
    resultsStatus = `Calculés à l'enregistrement de la version ${viewed.number}, paramètres de référence v${viewed.paramsVersion}`;
  } else if (editable) {
    computation = live.data ?? (!dirty && latest ? latest.results : null);
    resultsTitle = "Résultats en direct";
    resultsStatus = live.isCalculating ? (
      <span className="inline-flex items-center gap-1.5">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Calcul en cours…
      </span>
    ) : live.data ? (
      <span data-testid="tco-live-params-version">Calcul du serveur, paramètres de référence v{live.data.paramsVersion}</span>
    ) : null;
  } else if (latest) {
    computation = latest.results;
    resultsStatus = `Version ${latest.number}, paramètres de référence v${latest.paramsVersion}`;
  }

  const tabs: { id: TabId; label: string }[] = [
    { id: "saisie", label: "Hypothèses et résultats" },
    { id: "versions", label: `Versions (${dossier.versionsCount})` },
    ...(dossier.versionsCount > 1 ? [{ id: "comparer" as const, label: "Comparer deux versions" }] : []),
    { id: "historique", label: "Historique" },
    { id: "echanges", label: "Échanges" },
    { id: "signatures", label: `Signatures et décisions (${dossier.signatures.length + dossier.reviews.length})` },
    ...(dossier.canShare ? [{ id: "partage" as const, label: `Partage (${dossier.shares?.filter((s) => !s.revokedAt).length ?? 0})` }] : []),
  ];
  const isOwner = !!user && dossier.ownerId === user.id;
  const exampleVariants = user?.demoFeaturesEnabled ? Object.keys(form.examples) : [];

  return (
    <div className="space-y-5">
      <div className="tco-no-print">
        <Link href={basePath} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Tous les dossiers
        </Link>
      </div>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-kicker">
                {form.schema.toolLabel} · {form.schema.tabLabel}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-foreground [overflow-wrap:anywhere]">{dossier.title}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Porteur : {dossier.ownerName} · créé le {formatDateTime(dossier.createdAt)}
              </p>
            </div>
            <div className="tco-no-print flex flex-wrap gap-2 lg:justify-end">
              {dossier.canEdit && (
                <Button
                  type="button"
                  onClick={() => {
                    setSaveError(null);
                    setSaveOpen(true);
                  }}
                  disabled={!dirty && baseVersion > 0}
                >
                  <Save className="h-4 w-4" aria-hidden />
                  Enregistrer une version
                </Button>
              )}
              {dossier.canSubmit && (
                <Button type="button" variant="accent" onClick={() => setSubmitOpen(true)} disabled={dirty} title={dirty ? "Enregistrez d'abord vos modifications" : undefined}>
                  <ShieldCheck className="h-4 w-4" aria-hidden />
                  Soumettre au Jury
                </Button>
              )}
              {latest && <ExportLinks dossierId={dossier.id} version={latest.number} />}
              {latest && isOwner && <DuplicateButton dossier={dossier} basePath={basePath} />}
              <Button type="button" variant="ghost" size="sm" onClick={() => window.print()} aria-label="Imprimer le rapport">
                <Printer className="h-4 w-4" aria-hidden />
                Imprimer
              </Button>
            </div>
          </div>
          <IndicativeNotice />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone={status.tone} data-testid="tco-status">
              {status.label}
            </Badge>
            <Badge tone="default" data-testid="tco-version-number">
              {latest ? `Version ${latest.number} sur ${dossier.versionsCount}` : "Aucune version enregistrée"}
            </Badge>
            {latest && (
              <Badge tone="default" data-testid="tco-params-version">
                Paramètres de référence v{latest.paramsVersion}
              </Badge>
            )}
            {latest && <CopyFingerprint fingerprint={latest.fingerprint} />}
            {dossier.canEdit &&
              (dirty ? (
                <Badge tone="warning" data-testid="tco-dirty">
                  Modifications non enregistrées
                </Badge>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden /> Tout est enregistré
                </span>
              ))}
          </div>
        </CardContent>
      </Card>

      {restore && (
        <Banner tone="info">
          <p>
            Des saisies non enregistrées du {formatDateTime(restore.savedAt)} ont été conservées sur cet appareil
            {restore.baseVersion !== baseVersion ? ` (établies à partir de la version ${restore.baseVersion || "vierge"})` : ""}.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              size="sm"
              type="button"
              onClick={() => {
                setWork(restore.work);
                setRestore(null);
              }}
            >
              Restaurer ces saisies
            </Button>
            <Button
              size="sm"
              type="button"
              variant="ghost"
              onClick={() => {
                writeDraft(dossier.id, null);
                setRestore(null);
              }}
            >
              Ignorer
            </Button>
          </div>
        </Banner>
      )}

      {dossier.status === "CHANGES_REQUESTED" && lastReview && (
        <Banner tone="warning" icon={<AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden />}>
          <p className="font-medium">Le Jury Spécial demande une correction (version {lastReview.versionNumber}).</p>
          <p className="mt-1 whitespace-pre-line" data-testid="tco-review-comment">
            {lastReview.comment}
          </p>
          {dossier.canEdit && <p className="mt-1 text-muted-foreground">Modifiez les hypothèses, enregistrez une nouvelle version puis soumettez-la à nouveau.</p>}
        </Banner>
      )}
      {dossier.status === "ACCEPTED" && lastReview && (
        <Banner tone="success" icon={<CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />}>
          <p className="font-medium">Dossier accepté par le Jury Spécial (version {lastReview.versionNumber}).</p>
          {lastReview.comment && <p className="mt-1 whitespace-pre-line">{lastReview.comment}</p>}
        </Banner>
      )}
      {dossier.status === "SUBMITTED" && !dossier.canDecide && (
        <Banner tone="info">
          <p>Dossier soumis au Jury Spécial : ses hypothèses sont figées jusqu&apos;à sa décision.</p>
        </Banner>
      )}

      {dossier.sharedWithMe && (
        <Banner tone="info">
          <p data-testid="tco-shared-banner">
            Argumentaire partagé avec vous par {dossier.ownerName} : vous pouvez le consulter et le commenter (onglet « Échanges »), sans le
            modifier.
          </p>
        </Banner>
      )}

      {dossier.canDecide && <DecisionPanel dossier={dossier} onDone={refresh} />}

      <Tabs tabs={tabs} active={tab} onChange={setTab} />

      <div role="tabpanel" id={`tco-panel-${tab}`} aria-labelledby={`tco-tab-${tab}`}>
        {tab === "saisie" && (
          <div className="space-y-4">
            {viewing !== null && (
              <Banner tone="info">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p>
                    Vous consultez la version {viewing} en lecture seule
                    {viewed ? `, enregistrée le ${formatDateTime(viewed.createdAt)} par ${viewed.authorName}` : ""}.
                  </p>
                  <Button size="sm" variant="outline" type="button" onClick={() => setViewing(null)}>
                    <X className="h-4 w-4" aria-hidden />
                    Revenir {dossier.canEdit ? "à la saisie" : "à la dernière version"}
                  </Button>
                </div>
              </Banner>
            )}
            {exampleLoaded && editable && (
              <Banner tone="warning" icon={<AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden />}>
                <p data-testid="tco-example-notice">
                  Exemple de démonstration chargé : raisons sociales et chiffres fictifs. Remplacez-les par vos données avant de soumettre le
                  dossier.
                </p>
              </Banner>
            )}
            {rates.error && (
              <Banner tone="warning">
                <p>Les taux de change n&apos;ont pas pu être chargés : la saisie en CDF et les équivalents sont indisponibles pour le moment.</p>
                <button type="button" className="focus-ring rounded font-medium underline underline-offset-2" onClick={() => void rates.refetch()}>
                  Réessayer
                </button>
              </Banner>
            )}
            {live.error && editable && (
              <Banner
                tone={live.error.kind === "offline" ? "warning" : "danger"}
                icon={live.error.kind === "offline" ? <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden /> : undefined}
              >
                <p data-testid="tco-calc-error">{live.error.message}</p>
              </Banner>
            )}
            <p className="text-sm text-muted-foreground">{form.schema.intro}</p>
            {viewing !== null && viewedQ.isLoading ? (
              <Skeleton className="h-96 w-full" />
            ) : viewing !== null && viewedQ.error ? (
              <QueryState isLoading={false} error={viewedQ.error} onRetry={() => void viewedQ.refetch()} isEmpty={false} emptyTitle="">
                {null}
              </QueryState>
            ) : !dossier.canEdit && !latest && viewing === null ? (
              <EmptyState title="Aucune version enregistrée" description="Le porteur n'a pas encore enregistré d'hypothèses." />
            ) : (
              <div className="grid gap-4 2xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] 2xl:items-start">
                <TcoForm
                  schema={form.schema}
                  hypotheses={shown.hypotheses}
                  finances={shown.finances}
                  currency={shown.currency}
                  rate={shownRate}
                  latestRate={latestRate}
                  readOnly={!editable}
                  onHypothesesChange={(hypotheses) => setWork((w) => ({ ...w, hypotheses }))}
                  onFinancesChange={(finances) => setWork((w) => ({ ...w, finances }))}
                  onCurrencyChange={changeCurrency}
                  onLoadExample={(variant) => {
                    const example = form.examples[variant];
                    if (!example) return;
                    const factor = work.currency === "CDF" && latestRate ? parseNumber(latestRate.rate) : 1;
                    setWork((w) => ({ ...w, hypotheses: factor !== 1 ? convertMonetary(form.schema, example, factor) : example }));
                    setExampleLoaded(true);
                  }}
                  onReset={() => {
                    setWork((w) => ({ ...w, hypotheses: form.blank }));
                    setExampleLoaded(false);
                  }}
                  exampleVariants={exampleVariants}
                  results={computation?.results ?? null}
                />
                <div className="2xl:sticky 2xl:top-4">
                  <ResultsCard
                    title={resultsTitle}
                    status={resultsStatus}
                    computation={computation}
                    placeholder={
                      editable
                        ? exampleVariants.length
                          ? "Saisissez les hypothèses ou chargez l'exemple : les résultats s'affichent ici."
                          : "Saisissez les hypothèses : les résultats s'affichent ici."
                        : "Aucun résultat enregistré."
                    }
                  />
                </div>
              </div>
            )}
          </div>
        )}
        {tab === "versions" && (
          <VersionsPanel
            dossier={dossier}
            viewing={viewing}
            onView={(n) => {
              setViewing(n);
              if (n !== null) setTab("saisie");
            }}
          />
        )}
        {tab === "comparer" && <ComparePanel dossier={dossier} />}
        {tab === "partage" && dossier.canShare && <SharePanel dossier={dossier} />}
        {tab === "historique" && <HistoryPanel dossierId={dossier.id} />}
        {tab === "echanges" && <CommentsPanel dossier={dossier} schema={form.schema} />}
        {tab === "signatures" && <SignaturesPanel dossier={dossier} />}
      </div>

      <Modal
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        locked={saving}
        title={`Enregistrer la version ${baseVersion + 1}`}
        description="La version est figée et horodatée : elle ne pourra plus être modifiée, seulement suivie d'une nouvelle version."
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setSaveOpen(false)} disabled={saving}>
              Annuler
            </Button>
            <Button type="button" onClick={() => saveVersion(baseVersion)} loading={saving}>
              <Save className="h-4 w-4" aria-hidden />
              Enregistrer
            </Button>
          </>
        }
      >
        <label htmlFor="tco-version-note" className="text-sm font-medium text-foreground">
          Note de version (facultatif)
        </label>
        <textarea
          id="tco-version-note"
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Ex. : prix actualisés après la visite du fournisseur"
          className="focus-ring mt-1 min-h-[80px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
        />
        <FormError message={saveError} />
      </Modal>

      <Modal
        open={conflict !== null}
        onClose={() => setConflict(null)}
        locked={saving}
        title="Une version plus récente existe"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={async () => {
                // Les saisies restent proposees a la reprise ; la saisie affichee devient la derniere version.
                setRestore(readDraft(dossier.id) ?? { baseVersion, work, savedAt: new Date().toISOString() });
                setConflict(null);
                forceReload.current = true;
                await refresh();
              }}
            >
              Recharger la dernière version
            </Button>
            <Button type="button" onClick={() => conflict !== null && saveVersion(conflict)} loading={saving}>
              Enregistrer mes saisies comme version {(conflict ?? 0) + 1}
            </Button>
          </>
        }
      >
        <p className="text-sm">
          La version {conflict} a été enregistrée entre-temps (depuis un autre appareil ou une autre session). Vos saisies n&apos;ont pas été
          perdues : elles restent conservées sur cet appareil.
        </p>
        <FormError message={saveError} />
      </Modal>

      {dossier.canSubmit && (
        <SubmitDialog open={submitOpen} onClose={() => setSubmitOpen(false)} dossier={dossier} signerName={user?.fullName ?? "-"} onSubmitted={refresh} />
      )}
    </div>
  );
}
