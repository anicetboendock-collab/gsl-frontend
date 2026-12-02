"use client";

import { useEffect, useId, useState } from "react";
import { Download, FileBarChart, Pencil } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import { downloadFile, formatDateTime, type ActivityReport, type Indicator, type ResultsFramework } from "@/lib/juries";
import { hasErrors, validateReportPeriod, validateTargets, type FieldErrors } from "@/lib/juries-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";
import { Field, FormError } from "@/components/admin-programme/kit";
import { HashText } from "@/components/juries/shared";

function RateBar({ rate }: { rate: number | null }) {
  if (rate === null) return <span className="text-xs text-muted-foreground">Sans cible</span>;
  const pct = Math.round(rate * 100);
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div
        className="h-2 w-full min-w-[4rem] overflow-hidden rounded-full bg-surface-muted"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Taux d'atteinte de la cible"
      >
        <div className={`h-full rounded-full ${pct >= 100 ? "bg-success" : pct >= 50 ? "bg-primary" : "bg-warning"}`} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <span className="shrink-0 text-xs tabular-nums">{pct} %</span>
    </div>
  );
}

/** Cadre de résultats : indicateurs consolidés par dispositif, comparés aux cibles (modifiables avec `me:configure`). */
export function ResultsFrameworkTable({ data, onChange }: { data: ResultsFramework; onChange: (d: ResultsFramework) => void }) {
  const { push } = useToast();
  const [editing, setEditing] = useState(false);
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const groups = new Map<string, Indicator[]>();
  for (const i of data.indicators) groups.set(i.dispositifLabel, [...(groups.get(i.dispositifLabel) ?? []), i]);

  function open() {
    setTargets(Object.fromEntries(data.indicators.map((i) => [i.code, i.target ?? ""])));
    setErrors({});
    setError(null);
    setEditing(true);
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const rows = Object.entries(targets)
        .filter(([, v]) => v.trim() !== "")
        .map(([indicator, target]) => ({ indicator, target }));
      const res = await apiClient.put<ResultsFramework>("/suivi-jurys/suivi-evaluation/cibles", { period: data.period, targets: rows });
      if (res.data) onChange(res.data);
      setEditing(false);
      push({ variant: "success", title: "Cibles enregistrées" });
    } catch (e) {
      setError(errorMessage(e));
      push({ variant: "error", title: "Enregistrement impossible", description: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <CardTitle>Cadre de résultats {data.period}</CardTitle>
          <CardDescription>Valeurs cumulées au {formatDateTime(data.computedAt)}, comparées aux cibles de l&apos;année.</CardDescription>
        </div>
        {data.canConfigure && (
          <Button size="sm" variant="outline" className="shrink-0" onClick={open}>
            <Pencil className="h-4 w-4" aria-hidden /> Modifier les cibles
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        {!data.pmeAvailable && <p className="rounded-lg bg-warning/10 p-3 text-sm text-warning">{data.pmeMessage}</p>}
        {data.indicators.length === 0 && <p className="text-sm text-muted-foreground">Aucun indicateur pour cette année.</p>}
        {[...groups.entries()].map(([label, rows]) => (
          <section key={label} aria-label={label}>
            <h3 className="mb-2 text-sm font-semibold">{label}</h3>
            <table className="table-stack w-full text-sm" data-testid="framework-table">
              <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-2 py-2 font-medium">Indicateur</th>
                  <th className="px-2 py-2 font-medium">Réalisé</th>
                  <th className="px-2 py-2 font-medium">Cible</th>
                  <th className="w-40 px-2 py-2 font-medium">Atteinte</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => (
                  <tr key={i.code} className="border-b border-border last:border-0">
                    <td data-primary className="px-2 py-2 [overflow-wrap:anywhere]">{i.label}</td>
                    <td data-label="Réalisé" className="px-2 py-2 font-semibold tabular-nums">
                      {i.available ? i.value : <Badge tone="muted">Non disponible</Badge>}
                    </td>
                    <td data-label="Cible" className="px-2 py-2 tabular-nums">{i.target ?? "-"}</td>
                    <td data-label="Atteinte" className="px-2 py-2">
                      <RateBar rate={i.rate} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </CardContent>
      <MultiStepModal
        open={editing}
        onClose={() => setEditing(false)}
        title={`Cibles ${data.period}`}
        description="Laissez vide un indicateur sans cible. Les valeurs réalisées ne sont pas modifiables."
        size="lg"
        submitLabel="Enregistrer les cibles"
        submitting={busy}
        onSubmit={save}
        steps={[
          {
            id: "targets",
            label: "Cibles",
            validate: () => {
              const e = validateTargets(targets);
              setErrors(e);
              return !hasErrors(e);
            },
            content: (
              <div className="space-y-3">
                {data.indicators.map((i) => (
                  <Field key={i.code} id={`target-${i.code}`} label={i.label} error={errors[i.code]}>
                    <Input
                      id={`target-${i.code}`}
                      type="number"
                      min={0}
                      aria-invalid={Boolean(errors[i.code])}
                      className="w-32"
                      value={targets[i.code] ?? ""}
                      onChange={(e) => setTargets({ ...targets, [i.code]: e.target.value })}
                    />
                  </Field>
                ))}
                <FormError message={error} />
              </div>
            ),
          },
        ]}
      />
    </Card>
  );
}

export function CostPerResult({ data }: { data: ResultsFramework }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Coût par résultat</CardTitle>
        <CardDescription>Rapprochement des résultats et des montants décaissés par dispositif (données de la Partie E).</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-3">
        {data.costPerResult.length === 0 && <p className="text-sm text-muted-foreground md:col-span-3">Aucun rapprochement disponible.</p>}
        {data.costPerResult.map((row) => (
          <div key={row.dispositif} className="min-w-0 rounded-xl border border-border p-4">
            <p className="font-medium">{row.label}</p>
            {!row.available ? (
              <p className="mt-2 text-sm text-muted-foreground">{row.message}</p>
            ) : (
              <>
                <p className="mt-1 text-xs text-muted-foreground">
                  Décaissé : {row.spending.length ? row.spending.map((s) => `${s.amount} ${s.currency}`).join(" · ") : "aucune dépense"}
                </p>
                <ul className="mt-3 space-y-1 text-sm">
                  {row.costs.map((c, i) => (
                    <li key={i} className="flex flex-wrap justify-between gap-2">
                      <span className="text-muted-foreground">{c.label}</span>
                      <span className="font-semibold tabular-nums">{c.amount ? `${c.amount} ${c.currency}` : "-"}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function ReportsPanel({ reports, canGenerate, onGenerated }: { reports: ActivityReport[]; canGenerate: boolean; onGenerated: () => void }) {
  const id = useId();
  const { push } = useToast();
  const initial = () => ({ periodStart: `${new Date().getFullYear()}-01-01`, periodEnd: new Date().toISOString().slice(0, 10) });
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setPeriod(initial());
      setErrors({});
      setError(null);
    }
  }, [open]);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      await apiClient.post<ActivityReport>("/suivi-jurys/rapports", period);
      push({ variant: "success", title: "Rapport d'activité généré" });
      setOpen(false);
      onGenerated();
    } catch (e) {
      setError(errorMessage(e));
      push({ variant: "error", title: "Génération impossible", description: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <CardTitle>Rapports d&apos;activité</CardTitle>
          <CardDescription>Rapports périodiques destinés à la Coordination Générale et aux partenaires, avec l&apos;empreinte du fichier.</CardDescription>
        </div>
        {canGenerate && (
          <Button className="shrink-0" onClick={() => setOpen(true)}>
            <FileBarChart className="h-4 w-4" aria-hidden /> Nouveau rapport
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {reports.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun rapport généré.</p>
        ) : (
          <ul className="divide-y divide-border" data-testid="reports-list">
            {reports.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium [overflow-wrap:anywhere]">{r.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(r.periodStart)} – {formatDate(r.periodEnd)} · {r.generatedBy} · {formatDateTime(r.createdAt)}
                  </p>
                  <HashText value={r.fileHash} />
                </div>
                <Button size="sm" variant="outline" className="shrink-0" onClick={() => void downloadFile(`/suivi-jurys/rapports/${r.id}/fichier`, "rapport.pdf")}>
                  <Download className="h-4 w-4" aria-hidden /> PDF
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title="Générer un rapport d'activité"
        description="Le rapport est généré en PDF, avec l'empreinte du fichier pour en garantir l'intégrité."
        submitLabel="Générer le rapport"
        submitting={busy}
        onSubmit={generate}
        steps={[
          {
            id: "period",
            label: "Période",
            validate: () => {
              const e = validateReportPeriod(period);
              setErrors(e);
              return !hasErrors(e);
            },
            content: (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id={`${id}-start`} label="Du" error={errors.periodStart}>
                  <Input id={`${id}-start`} type="date" value={period.periodStart} aria-invalid={Boolean(errors.periodStart)} onChange={(e) => setPeriod({ ...period, periodStart: e.target.value })} />
                </Field>
                <Field id={`${id}-end`} label="Au" error={errors.periodEnd}>
                  <Input id={`${id}-end`} type="date" value={period.periodEnd} aria-invalid={Boolean(errors.periodEnd)} onChange={(e) => setPeriod({ ...period, periodEnd: e.target.value })} />
                </Field>
                <div className="sm:col-span-2">
                  <FormError message={error} />
                </div>
              </div>
            ),
          },
        ]}
      />
    </Card>
  );
}
