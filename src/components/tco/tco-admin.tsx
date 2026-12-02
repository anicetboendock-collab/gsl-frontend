"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { History, Plus } from "lucide-react";
import { FormError } from "@/components/admin-programme/kit";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";
import { useExchangeRates, useParameterSets } from "@/components/tco/queries";
import {
  formatDate,
  formatDateTime,
  formatNumber,
  parseNumber,
  type TcoParameterRange,
  type TcoParameterSet,
  type TcoParameterValues,
} from "@/lib/tco";
import { validateExchangeRate, validateParamsNote, validateRanges, validateReferenceValues } from "@/lib/tco-forms";

// --- Parametres de reference -------------------------------------------------------------------

const SCALARS: { key: keyof TcoParameterValues; label: string; unit: string; step: number }[] = [
  { key: "ivpThreshold", label: "Seuil de recevabilité IVP", unit: "", step: 0.01 },
  { key: "ivpBonusCoefficient", label: "Coefficient de bonification IVP", unit: "%", step: 1 },
  { key: "nonResidentWithholding", label: "Retenue sur prestataire non-résident", unit: "%", step: 0.5 },
  { key: "defaultUncertainty", label: "Incertitude par défaut", unit: "%", step: 1 },
  { key: "defaultLearningRate", label: "Taux d'apprentissage par défaut", unit: "%", step: 1 },
];

type Flat = Map<string, { label: string; value: string }>;

/** Valeurs a plat (chemin -> libelle, valeur affichee) : sert au comparatif entre versions. */
function flatten(values: TcoParameterValues): Flat {
  const out: Flat = new Map();
  const ranges = (items: TcoParameterRange[], group: string) => {
    for (const item of items ?? []) {
      const name = `${item.key} ${item.label}`;
      out.set(`${group}.${item.key}.label`, { label: `${item.key} : libellé`, value: item.label });
      out.set(`${group}.${item.key}.lo`, { label: `${name} : borne basse`, value: `${formatNumber(item.lo)} %` });
      out.set(`${group}.${item.key}.hi`, { label: `${name} : borne haute`, value: `${formatNumber(item.hi)} %` });
      out.set(`${group}.${item.key}.source`, { label: `${name} : source`, value: item.source });
      out.set(`${group}.${item.key}.note`, { label: `${name} : note`, value: item.note || "-" });
    }
  };
  ranges(values.factors, "factors");
  ranges(values.localRisks, "localRisks");
  for (const s of SCALARS) out.set(s.key, { label: s.label, value: `${formatNumber(values[s.key] as number)}${s.unit ? ` ${s.unit}` : ""}` });
  out.set("etuRiskDiscount.lo", { label: "Décote de risque ETU : borne basse", value: `${formatNumber(values.etuRiskDiscount?.lo)} %` });
  out.set("etuRiskDiscount.hi", { label: "Décote de risque ETU : borne haute", value: `${formatNumber(values.etuRiskDiscount?.hi)} %` });
  return out;
}

function diff(current: TcoParameterValues, previous: TcoParameterValues) {
  const a = flatten(previous);
  const b = flatten(current);
  return [...b.entries()].filter(([k, v]) => a.get(k)?.value !== v.value).map(([k, v]) => ({ key: k, label: v.label, old: a.get(k)?.value ?? "-", new: v.value }));
}

function RangesTable({ title, items }: { title: string; items: TcoParameterRange[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="table-stack w-full text-sm">
        <caption className="mb-2 text-left text-sm font-semibold text-foreground">{title}</caption>
        <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">Facteur</th>
            <th className="px-3 py-2 font-medium">Fourchette</th>
            <th className="px-3 py-2 font-medium">Source</th>
            <th className="px-3 py-2 font-medium">Note</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.key} className="border-b border-border last:border-0">
              <td data-primary className="px-3 py-2">
                <span className="font-mono text-xs text-muted-foreground">{item.key}</span> <span className="font-medium text-foreground">{item.label}</span>
              </td>
              <td data-label="Fourchette" className="whitespace-nowrap px-3 py-2 tabular-nums">
                {formatNumber(item.lo)} à {formatNumber(item.hi)} %
              </td>
              <td data-label="Source" className="px-3 py-2">
                {item.source}
              </td>
              <td data-label="Note" className="px-3 py-2 text-muted-foreground">
                {item.note || "-"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const inputCls = "focus-ring h-9 w-full min-w-0 rounded-lg border border-border bg-surface px-2.5 text-sm";

function RangesEditor({
  title,
  items,
  onChange,
}: {
  title: string;
  items: TcoParameterRange[];
  onChange: (items: TcoParameterRange[]) => void;
}) {
  const update = (i: number, patch: Partial<TcoParameterRange>) => onChange(items.map((item, j) => (j === i ? { ...item, ...patch } : item)));
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold text-foreground">{title}</legend>
      {items.map((item, i) => (
        <div key={item.key} className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[3rem_minmax(0,2fr)_5rem_5rem_minmax(0,1fr)]">
          <span className="self-center font-mono text-xs text-muted-foreground">{item.key}</span>
          <input aria-label={`${item.key} : libellé`} className={inputCls} value={item.label} onChange={(e) => update(i, { label: e.target.value })} />
          <input
            aria-label={`${item.key} : borne basse (%)`}
            className={`${inputCls} text-right`}
            inputMode="decimal"
            value={String(item.lo)}
            onChange={(e) => update(i, { lo: e.target.value as unknown as number })}
          />
          <input
            aria-label={`${item.key} : borne haute (%)`}
            className={`${inputCls} text-right`}
            inputMode="decimal"
            value={String(item.hi)}
            onChange={(e) => update(i, { hi: e.target.value as unknown as number })}
          />
          <input aria-label={`${item.key} : source`} className={inputCls} value={item.source} onChange={(e) => update(i, { source: e.target.value })} />
          <input
            aria-label={`${item.key} : note`}
            className={`${inputCls} sm:col-span-5`}
            placeholder="Note (facultatif)"
            value={item.note}
            onChange={(e) => update(i, { note: e.target.value })}
          />
        </div>
      ))}
    </fieldset>
  );
}

/** Erreurs d'une étape, annoncées ensemble. */
function StepErrors({ errors }: { errors: string[] }) {
  if (!errors.length) return null;
  return (
    <ul role="alert" className="mb-3 space-y-1 rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
      {errors.map((e) => (
        <li key={e}>{e}</li>
      ))}
    </ul>
  );
}

function PublishModal({ open, active, onClose }: { open: boolean; active: TcoParameterSet; onClose: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<TcoParameterValues>(() => structuredClone(active.values));
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<{ step: string; list: string[] }>({ step: "", list: [] });
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  function check(step: string, list: string[]): boolean {
    setErrors({ step, list });
    return list.length === 0;
  }
  const errorsOf = (step: string) => <StepErrors errors={errors.step === step ? errors.list : []} />;

  async function publish() {
    setSending(true);
    setFailure(null);
    const num = (v: unknown) => parseNumber(v);
    const range = (r: TcoParameterRange) => ({ ...r, lo: num(r.lo), hi: num(r.hi) });
    try {
      const res = await apiClient.post<TcoParameterSet>("/tco/parametres", {
        values: {
          ...values,
          factors: values.factors.map(range),
          localRisks: values.localRisks.map(range),
          ...Object.fromEntries(SCALARS.map((s) => [s.key, num(values[s.key])])),
          etuRiskDiscount: { lo: num(values.etuRiskDiscount.lo), hi: num(values.etuRiskDiscount.hi) },
        },
        note: note.trim(),
      });
      toast.push({ variant: "success", title: `Version ${res.data?.version} publiée`, description: "Elle s'applique aux nouveaux calculs ; les versions de dossier déjà enregistrées gardent la leur." });
      await queryClient.invalidateQueries({ queryKey: ["tco"] });
      onClose();
    } catch (error) {
      setFailure(errorMessage(error));
      toast.push({ variant: "error", title: "Publication refusée", description: errorMessage(error) });
    } finally {
      setSending(false);
    }
  }

  return (
    <MultiStepModal
      open={open}
      onClose={onClose}
      title="Nouvelle version des paramètres"
      description={`Pré-remplie avec la version active (v${active.version}). Elle deviendra active dès sa publication.`}
      size="lg"
      submitLabel={`Publier la version ${active.version + 1}`}
      submitting={sending}
      onSubmit={publish}
      steps={[
        {
          id: "factors",
          label: "Surcoûts d'importation",
          validate: () => check("factors", validateRanges(values.factors)),
          content: (
            <>
              {errorsOf("factors")}
              <RangesEditor title="Surcoûts de l'importation (f1 à f10)" items={values.factors} onChange={(factors) => setValues((v) => ({ ...v, factors }))} />
            </>
          ),
        },
        {
          id: "risks",
          label: "Risques locaux",
          validate: () => check("risks", validateRanges(values.localRisks)),
          content: (
            <>
              {errorsOf("risks")}
              <RangesEditor title="Risques de l'offre locale (r1 à r4)" items={values.localRisks} onChange={(localRisks) => setValues((v) => ({ ...v, localRisks }))} />
            </>
          ),
        },
        {
          id: "scalars",
          label: "Valeurs de référence",
          validate: () =>
            check("scalars", validateReferenceValues(SCALARS.map((s) => ({ label: s.label, value: values[s.key] })), values.etuRiskDiscount)),
          content: (
            <>
              {errorsOf("scalars")}
              <fieldset className="grid gap-3 sm:grid-cols-2">
                <legend className="mb-2 text-sm font-semibold text-foreground">Valeurs de référence</legend>
                {SCALARS.map((s) => (
                  <div key={s.key} className="min-w-0">
                    <label htmlFor={`tco-param-${s.key}`} className="text-sm font-medium text-foreground">
                      {s.label}
                      {s.unit ? ` (${s.unit})` : ""}
                    </label>
                    <input
                      id={`tco-param-${s.key}`}
                      className={`${inputCls} mt-1 text-right`}
                      inputMode="decimal"
                      value={String(values[s.key])}
                      onChange={(e) => setValues((v) => ({ ...v, [s.key]: e.target.value }))}
                    />
                  </div>
                ))}
                {(["lo", "hi"] as const).map((k) => (
                  <div key={k} className="min-w-0">
                    <label htmlFor={`tco-param-etu-${k}`} className="text-sm font-medium text-foreground">
                      Décote de risque ETU : borne {k === "lo" ? "basse" : "haute"} (%)
                    </label>
                    <input
                      id={`tco-param-etu-${k}`}
                      className={`${inputCls} mt-1 text-right`}
                      inputMode="decimal"
                      value={String(values.etuRiskDiscount[k])}
                      onChange={(e) => setValues((v) => ({ ...v, etuRiskDiscount: { ...v.etuRiskDiscount, [k]: e.target.value as unknown as number } }))}
                    />
                  </div>
                ))}
              </fieldset>
            </>
          ),
        },
        {
          id: "note",
          label: "Motif et publication",
          validate: () => {
            const problem = validateParamsNote(note);
            return check("note", problem ? [problem] : []);
          },
          content: (
            <>
              {errorsOf("note")}
              <label htmlFor="tco-param-note" className="text-sm font-medium text-foreground">
                Motif de la nouvelle version (obligatoire)
              </label>
              <textarea
                id="tco-param-note"
                value={note}
                maxLength={1000}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex. : fourchettes f7 à f10 confirmées par l'étude 2026 du Programme"
                className="focus-ring mt-1 min-h-[80px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              />
              <p className="mt-2 text-xs text-muted-foreground">Une version publiée ne peut être ni modifiée ni supprimée.</p>
              <FormError message={failure} />
            </>
          ),
        },
      ]}
    />
  );
}

export function TcoParametersAdmin() {
  const query = useParameterSets();
  const { isLoading, error } = query;
  // Réponse inattendue : état d'erreur plutôt qu'une page cassée.
  const data = Array.isArray(query.data) ? query.data : undefined;
  const [editing, setEditing] = useState(false);
  // Chaque ouverture repart de la version active (la clé change).
  const [session, setSession] = useState(0);
  const active = data?.find((p) => p.isActive) ?? data?.[0];
  const history = useMemo(() => (data ?? []).map((p, i) => ({ set: p, changes: data![i + 1] ? diff(p.values, data![i + 1]!.values) : null })), [data]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-foreground">Paramètres de référence TCO</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Fourchettes de référence, seuil IVP et valeurs par défaut des calculateurs. Chaque publication crée une version ; les dossiers
            indiquent la version utilisée pour chacun de leurs calculs.
          </p>
        </div>
        {active && (
          <Button
            type="button"
            onClick={() => {
              setSession((n) => n + 1);
              setEditing(true);
            }}
            className="shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Publier une nouvelle version
          </Button>
        )}
      </div>

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : error || !active ? (
        <EmptyState
          title="Paramètres indisponibles"
          description={errorMessage(error, "Aucune version de paramètres.")}
          action={
            <Button type="button" variant="outline" onClick={() => void query.refetch()}>
              Réessayer
            </Button>
          }
        />
      ) : (
        <>
          {session > 0 && <PublishModal key={session} open={editing} active={active} onClose={() => setEditing(false)} />}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Version active</CardTitle>
                <Badge tone="success" data-testid="tco-active-params-version">
                  v{active.version}
                </Badge>
              </div>
              <CardDescription>
                Publiée le {formatDateTime(active.createdAt)}
                {active.createdByName ? ` par ${active.createdByName}` : ""}
                {active.note ? ` : « ${active.note} »` : ""}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <RangesTable title="Surcoûts de l'importation, en % du prix FOB (f1 à f10)" items={active.values.factors} />
              <RangesTable title="Risques de l'offre locale, en % du prix local (r1 à r4)" items={active.values.localRisks} />
              <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {SCALARS.map((s) => (
                  <div key={s.key} className="rounded-xl border border-border p-3">
                    <dt className="text-xs text-muted-foreground">{s.label}</dt>
                    <dd className="font-semibold tabular-nums text-foreground">
                      {formatNumber(active.values[s.key] as number)}
                      {s.unit ? ` ${s.unit}` : ""}
                    </dd>
                  </div>
                ))}
                <div className="rounded-xl border border-border p-3">
                  <dt className="text-xs text-muted-foreground">Décote de risque ETU (repère)</dt>
                  <dd className="font-semibold tabular-nums text-foreground">
                    {formatNumber(active.values.etuRiskDiscount.lo)} à {formatNumber(active.values.etuRiskDiscount.hi)} %
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="h-5 w-5" aria-hidden /> Historique des versions
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="space-y-3" data-testid="tco-params-history">
                {history.map(({ set, changes }) => (
                  <li key={set.id} className="rounded-xl border border-border p-4">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-display font-semibold text-foreground">Version {set.version}</span>
                      {set.isActive && <Badge tone="success">Active</Badge>}
                      <span className="text-muted-foreground">
                        {formatDateTime(set.createdAt)}
                        {set.createdByName ? ` · ${set.createdByName}` : ""}
                      </span>
                    </div>
                    {set.note && <p className="mt-1 text-sm text-foreground">« {set.note} »</p>}
                    {changes === null ? (
                      <p className="mt-2 text-xs text-muted-foreground">Version initiale (valeurs des prototypes).</p>
                    ) : changes.length === 0 ? (
                      <p className="mt-2 text-xs text-muted-foreground">Aucune valeur modifiée par rapport à la version précédente.</p>
                    ) : (
                      <ul className="mt-2 space-y-1 text-sm">
                        {changes.map((c) => (
                          <li key={c.key} className="[overflow-wrap:anywhere]">
                            <span className="text-foreground">{c.label}</span> :{" "}
                            <span className="text-muted-foreground line-through">{c.old}</span> → <span className="font-medium text-foreground">{c.new}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

// --- Taux de change -----------------------------------------------------------------------------

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function TcoRatesAdmin() {
  const { data, isLoading, error, refetch } = useExchangeRates();
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<{ date?: string; rate?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const toast = useToast();
  const queryClient = useQueryClient();
  const [date, setDate] = useState(today);
  const [rate, setRate] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  function start() {
    setDate(today());
    setErrors({});
    setFailure(null);
    setOpen(true);
  }

  async function record() {
    const problems = validateExchangeRate({ date, rate }, today());
    setErrors(problems);
    if (problems.date || problems.rate) return;
    setSending(true);
    setFailure(null);
    const value = parseNumber(rate.replace(/\s/g, ""));
    try {
      await apiClient.post("/tco/taux-change", { date, rate: String(value), note: note.trim() });
      toast.push({ variant: "success", title: "Taux enregistré", description: `${formatNumber(value)} CDF pour 1 USD au ${formatDate(date)}.` });
      setRate("");
      setNote("");
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["tco", "taux-change"] });
    } catch (err) {
      setFailure(errorMessage(err));
      toast.push({ variant: "error", title: "Taux non enregistré", description: errorMessage(err) });
    } finally {
      setSending(false);
    }
  }

  const latest = data?.latest;
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-foreground">Taux de change BCC</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Taux publié par la Banque Centrale du Congo (CDF pour 1 USD). Il convertit les montants saisis en francs congolais et figure dans
            chaque version de dossier ; il n&apos;intervient jamais dans le calcul lui-même.
          </p>
        </div>
        <Button type="button" onClick={start} className="shrink-0">
          <Plus className="h-4 w-4" aria-hidden />
          Saisir un taux
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Taux en vigueur</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-16 w-full" />
          ) : error ? (
            <p className="text-sm text-muted-foreground">Taux indisponible pour le moment.</p>
          ) : latest ? (
            <div data-testid="tco-latest-rate">
              <p className="font-display text-3xl font-bold tabular-nums text-foreground">{formatNumber(parseNumber(latest.rate))} CDF</p>
              <p className="text-sm text-muted-foreground">
                pour 1 USD · taux du {formatDate(latest.date)} · {latest.sourceLabel}
              </p>
              {latest.note && <p className="mt-1 text-sm text-foreground">« {latest.note} »</p>}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Aucun taux enregistré : la saisie en CDF est impossible.</p>
          )}
        </CardContent>
      </Card>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        locked={sending}
        title="Saisir un taux"
        description="Un seul taux saisi par date."
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={sending}>
              Annuler
            </Button>
            <Button type="submit" form="tco-rate-form" loading={sending}>
              Enregistrer le taux
            </Button>
          </>
        }
      >
        <form
          id="tco-rate-form"
          noValidate
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void record();
          }}
        >
          <div className="min-w-0">
            <label htmlFor="tco-rate-date" className="text-sm font-medium text-foreground">
              Date du taux
            </label>
            <input
              id="tco-rate-date"
              type="date"
              required
              value={date}
              max={today()}
              onChange={(e) => setDate(e.target.value)}
              aria-invalid={Boolean(errors.date)}
              aria-describedby={errors.date ? "tco-rate-date-error" : undefined}
              className={`${inputCls} mt-1`}
            />
            <FieldError id="tco-rate-date-error" message={errors.date} />
          </div>
          <div className="min-w-0">
            <label htmlFor="tco-rate-value" className="text-sm font-medium text-foreground">
              CDF pour 1 USD
            </label>
            <input
              id="tco-rate-value"
              required
              inputMode="decimal"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              placeholder="Ex. : 2 845,50"
              aria-invalid={Boolean(errors.rate)}
              aria-describedby={errors.rate ? "tco-rate-value-error" : undefined}
              className={`${inputCls} mt-1 text-right`}
            />
            <FieldError id="tco-rate-value-error" message={errors.rate} />
          </div>
          <div className="min-w-0 sm:col-span-2">
            <label htmlFor="tco-rate-note" className="text-sm font-medium text-foreground">
              Note (facultatif)
            </label>
            <input id="tco-rate-note" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className={`${inputCls} mt-1`} />
          </div>
        </form>
        <FormError message={failure} />
      </Modal>
      <Card>
        <CardHeader>
          <CardTitle>Historique</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : error ? (
            <EmptyState
              title="Historique indisponible"
              description={errorMessage(error)}
              action={
                <Button type="button" variant="outline" onClick={() => void refetch()}>
                  Réessayer
                </Button>
              }
            />
          ) : !data?.items?.length ? (
            <p className="text-sm text-muted-foreground">Aucun taux.</p>
          ) : (
            <table className="table-stack w-full text-sm">
              <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 text-right font-medium">CDF pour 1 USD</th>
                  <th className="px-3 py-2 font-medium">Source</th>
                  <th className="px-3 py-2 font-medium">Note</th>
                  <th className="px-3 py-2 font-medium">Saisi le</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td data-primary className="px-3 py-2 font-medium text-foreground">
                      {formatDate(r.date)}
                    </td>
                    <td data-label="CDF pour 1 USD" className="px-3 py-2 text-right tabular-nums">
                      {formatNumber(parseNumber(r.rate))}
                    </td>
                    <td data-label="Source" className="px-3 py-2">
                      {r.sourceLabel}
                    </td>
                    <td data-label="Note" className="px-3 py-2 text-muted-foreground">
                      {r.note || "-"}
                    </td>
                    <td data-label="Saisi le" className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                      {formatDateTime(r.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
