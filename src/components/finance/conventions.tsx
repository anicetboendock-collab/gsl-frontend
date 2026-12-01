"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { formatMoney, useReferentials, type ConventionBrief } from "@/lib/finance";
import { reallocationSchema, thresholdSchema, zodErrors, type FieldErrors } from "@/lib/finance-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { EmptyState } from "@/components/ui/misc";
import { ErrorBlock, LoadingBlock, PageHeader, Section } from "@/components/finance/common";
import { FormModal, errProps, useFinanceSubmit } from "@/components/finance/modals";

interface ConventionDetail {
  convention: ConventionBrief & {
    thresholds: { doubleSignatureUsd: string; competitionUsd: string; cashCeilingUsd: string; alertPct: string; reallocationPct: string; managementFeePct: string; provisional: boolean };
    committeeFrequency: string;
    financialContact: string;
  };
  budget: {
    activeVersion: number | null;
    versions: { id: string; number: number; status: string; reason: string; total: string; createdAt: string }[];
    reallocations: { id: string; fromLine: string; toLine: string; amount: string; reason: string; status: string; requiresPartnerAgreement: boolean; requestedAt: string }[];
  };
  routes: { id: string; origin: string; projectRef: string; line: string; nature: string }[];
}

/** Paramétrage des conventions (coordination) et budget (versions, réaffectations). */
export function ConventionsPage({ canConfigure }: { canConfigure: boolean }) {
  const refs = useReferentials();
  const [id, setId] = useState("");
  const conventionId = id || refs.data?.conventions[0]?.id || "";
  const query = useQuery({
    queryKey: ["finances", "convention", conventionId],
    queryFn: async () => (await apiClient.get<ConventionDetail>(`/finances/conventions/${conventionId}`)).data!,
    enabled: !!conventionId,
  });
  return (
    <div className="space-y-6">
      <PageHeader title="Conventions et budgets" description="Fiche de paramétrage du protocole PTF-GCL-2026 : niveau d'accès, seuils, budget en vigueur et ses versions." />
      {refs.isLoading && <LoadingBlock />}
      {refs.error && <ErrorBlock error={refs.error} onRetry={() => void refs.refetch()} />}
      {!refs.isLoading && !refs.error && (refs.data?.conventions ?? []).length === 0 && <EmptyState title="Aucune convention" description="Aucune convention n'est paramétrée dans votre périmètre." />}
      {(refs.data?.conventions ?? []).length > 0 && (
        <div className="max-w-md">
          <Label htmlFor="conv-select">Convention</Label>
          <Select id="conv-select" value={conventionId} onChange={(e) => setId(e.target.value)}>
            {(refs.data?.conventions ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.reference} · {c.partner.name}
              </option>
            ))}
          </Select>
        </div>
      )}
      {query.isLoading && conventionId ? <LoadingBlock /> : query.error ? <ErrorBlock error={query.error} onRetry={() => void query.refetch()} /> : query.data ? <ConventionEditor key={conventionId} data={query.data} canConfigure={canConfigure} /> : null}
    </div>
  );
}

const THRESHOLD_FIELDS: { key: string; label: string }[] = [
  { key: "doubleSignatureThresholdUsd", label: "Seuil de double signature (USD)" },
  { key: "competitionThresholdUsd", label: "Seuil de mise en concurrence (USD)" },
  { key: "cashCeilingUsd", label: "Plafond des espèces (USD)" },
  { key: "alertThresholdPct", label: "Seuil d'alerte de dépassement (%)" },
  { key: "reallocationThresholdPct", label: "Seuil de réaffectation (%)" },
  { key: "managementFeeRatePct", label: "Taux plafond des frais de gestion (%)" },
];

function ConventionEditor({ data, canConfigure }: { data: ConventionDetail; canConfigure: boolean }) {
  const c = data.convention;
  const refs = useReferentials();
  const { busy, submit } = useFinanceSubmit();
  const [modal, setModal] = useState<null | "fiche" | "realloc" | "route">(null);
  const [form, setForm] = useState<Record<string, string | boolean>>({
    accessLevel: String(c.accessLevel),
    doubleSignatureThresholdUsd: c.thresholds.doubleSignatureUsd,
    competitionThresholdUsd: c.thresholds.competitionUsd,
    cashCeilingUsd: c.thresholds.cashCeilingUsd,
    alertThresholdPct: c.thresholds.alertPct,
    reallocationThresholdPct: c.thresholds.reallocationPct,
    managementFeeRatePct: c.thresholds.managementFeePct,
    thresholdsConfirmed: !c.thresholds.provisional,
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [realloc, setRealloc] = useState({ fromLineId: "", toLineId: "", amount: "", reason: "" });
  const [reallocErrors, setReallocErrors] = useState<FieldErrors>({});
  const [routeLine, setRouteLine] = useState("");
  const [routeError, setRouteError] = useState("");
  const lines = (refs.data?.lines ?? []).filter((l) => l.conventionId === c.id);
  const close = () => setModal(null);

  const thresholdInput = (key: string, label: string) => (
    <div key={key}>
      <Label htmlFor={`cv-${key}`}>{label}</Label>
      <Input id={`cv-${key}`} inputMode="decimal" value={String(form[key])} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value.replace(",", ".") }))} {...errProps(errors, key, `cv-${key}`)} />
      <FieldError id={`cv-${key}-error`} message={errors[key]} />
    </div>
  );
  const checkThresholds = (keys: string[]) => {
    const e: FieldErrors = {};
    for (const k of keys) {
      const r = thresholdSchema.safeParse(String(form[k]));
      if (!r.success) e[k] = r.error.issues[0]?.message ?? "Valeur invalide.";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const readOnly: [string, string][] = [
    ["Niveau d'accès du partenaire", c.accessLevelLabel],
    ["Seuil de double signature", formatMoney(c.thresholds.doubleSignatureUsd, "USD")],
    ["Seuil de mise en concurrence", formatMoney(c.thresholds.competitionUsd, "USD")],
    ["Plafond des espèces", formatMoney(c.thresholds.cashCeilingUsd, "USD")],
    ["Seuil d'alerte de dépassement", `${c.thresholds.alertPct.replace(".", ",")} %`],
    ["Seuil de réaffectation", `${c.thresholds.reallocationPct.replace(".", ",")} %`],
    ["Frais de gestion (plafond)", `${c.thresholds.managementFeePct.replace(".", ",")} %`],
  ];

  return (
    <>
      <Section
        title="Fiche de paramétrage"
        description={`${c.title} · ${formatMoney(c.totalAmount, c.currency)}`}
        actions={c.thresholds.provisional ? <Badge tone="warning">Seuils provisoires, à valider par la direction</Badge> : <Badge tone="success">Seuils confirmés</Badge>}
      >
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {readOnly.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 text-sm tabular-nums text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
        {canConfigure && (
          <div className="mt-4 border-t border-border pt-4">
            <Button onClick={() => setModal("fiche")} data-testid="convention-edit">
              Modifier la fiche
            </Button>
          </div>
        )}
      </Section>
      <MultiStepModal
        open={modal === "fiche"}
        onClose={close}
        size="lg"
        title="Modifier la fiche de paramétrage"
        description={`${c.reference} · les changements sont inscrits au journal d'audit.`}
        submitLabel="Enregistrer"
        submitting={busy}
        onSubmit={async () => {
          const res = await submit(
            () =>
              apiClient.patch(`/finances/conventions/${c.id}`, {
                ...form,
                accessLevel: Number(form.accessLevel),
              }),
            "Convention mise à jour",
            "Refusé",
          );
          if (res) close();
        }}
        steps={[
          {
            id: "signatures",
            label: "Accès et seuils de signature",
            validate: () => checkThresholds(["doubleSignatureThresholdUsd", "competitionThresholdUsd", "cashCeilingUsd"]),
            content: (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="cv-level">Niveau d&apos;accès du partenaire</Label>
                  <Select id="cv-level" value={String(form.accessLevel)} onChange={(e) => setForm((f) => ({ ...f, accessLevel: e.target.value }))}>
                    <option value="1">Niveau 1 : Synthèse</option>
                    <option value="2">Niveau 2 : Détail budgétaire</option>
                    <option value="3">Niveau 3 : Opérations et pièces (lot 2)</option>
                  </Select>
                </div>
                {THRESHOLD_FIELDS.slice(0, 3).map((f) => thresholdInput(f.key, f.label))}
              </div>
            ),
          },
          {
            id: "alertes",
            label: "Alertes, frais et confirmation",
            validate: () => checkThresholds(["alertThresholdPct", "reallocationThresholdPct", "managementFeeRatePct"]),
            content: (
              <div className="grid gap-3 sm:grid-cols-2">
                {THRESHOLD_FIELDS.slice(3).map((f) => thresholdInput(f.key, f.label))}
                <label className="flex items-center gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" checked={Boolean(form.thresholdsConfirmed)} onChange={(e) => setForm((f) => ({ ...f, thresholdsConfirmed: e.target.checked }))} />
                  Seuils fournis par la direction (fin du statut provisoire)
                </label>
              </div>
            ),
          },
        ]}
      />

      <Section title="Budget" description={data.budget.activeVersion ? `Version en vigueur : n° ${data.budget.activeVersion}. Les versions successives sont conservées.` : "Aucun budget en vigueur."}>
        {data.budget.versions.length === 0 && <p className="text-sm text-muted-foreground">Aucune version de budget.</p>}
        <ul className="divide-y divide-border text-sm">
          {data.budget.versions.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="font-medium">Version {v.number}</span>
              <Badge tone={v.status === "ACTIVE" ? "success" : "muted"}>{v.status === "ACTIVE" ? "en vigueur" : v.status === "DRAFT" ? "projet" : "remplacée"}</Badge>
              <span className="tabular-nums">{formatMoney(v.total, c.currency)}</span>
              <span className="text-muted-foreground">{v.reason}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Réaffectations" description={`Au-delà de ${c.thresholds.reallocationPct.replace(".", ",")} % de la ligne d'origine, l'accord du partenaire est enregistré avant prise d'effet.`}>
        {data.budget.reallocations.length === 0 && <p className="text-sm text-muted-foreground">Aucune réaffectation.</p>}
        <ul className="divide-y divide-border text-sm">
          {data.budget.reallocations.map((r) => (
            <li key={r.id} className="py-2">
              {r.fromLine} → {r.toLine} · <span className="tabular-nums">{formatMoney(r.amount, c.currency)}</span> · {r.reason}{" "}
              <Badge tone={r.status === "APPLIED" ? "success" : r.status === "REJECTED" ? "danger" : "warning"}>
                {r.status === "APPLIED" ? "appliquée" : r.status === "REJECTED" ? "refusée" : "en attente du partenaire"}
              </Badge>
            </li>
          ))}
        </ul>
        {canConfigure && (
          <div className="mt-4 border-t border-border pt-4">
            <Button variant="outline" onClick={() => setModal("realloc")}>
              Demander une réaffectation
            </Button>
          </div>
        )}
      </Section>
      <FormModal open={modal === "realloc"} onClose={close} formId="realloc-form" title="Demander une réaffectation" description="Déplacement de budget d'une ligne vers une autre de la même convention." submitLabel="Demander la réaffectation" busy={busy}>
        <form
          id="realloc-form"
          className="grid gap-3 sm:grid-cols-2"
          noValidate
          onSubmit={async (ev) => {
            ev.preventDefault();
            const e = zodErrors(reallocationSchema, realloc);
            setReallocErrors(e);
            if (Object.keys(e).length > 0) return;
            const res = await submit(() => apiClient.post(`/finances/conventions/${c.id}/reaffectations`, realloc), "Réaffectation enregistrée", "Refusé");
            if (res) {
              setRealloc({ fromLineId: "", toLineId: "", amount: "", reason: "" });
              close();
            }
          }}
        >
          {(["fromLineId", "toLineId"] as const).map((key) => (
            <div key={key}>
              <Label htmlFor={`ra-${key}`}>{key === "fromLineId" ? "De la ligne" : "Vers la ligne"}</Label>
              <Select id={`ra-${key}`} value={realloc[key]} onChange={(e) => setRealloc((r) => ({ ...r, [key]: e.target.value }))} {...errProps(reallocErrors, key, `ra-${key}`)}>
                <option value="">Choisir…</option>
                {lines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.code} · {l.label}
                  </option>
                ))}
              </Select>
              <FieldError id={`ra-${key}-error`} message={reallocErrors[key]} />
            </div>
          ))}
          <div className="sm:col-span-2">
            <Label htmlFor="ra-amount">Montant ({c.currency})</Label>
            <Input id="ra-amount" inputMode="decimal" value={realloc.amount} onChange={(e) => setRealloc((r) => ({ ...r, amount: e.target.value.replace(",", ".") }))} {...errProps(reallocErrors, "amount", "ra-amount")} />
            <FieldError id="ra-amount-error" message={reallocErrors.amount} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="ra-reason">Motif</Label>
            <Textarea id="ra-reason" value={realloc.reason} onChange={(e) => setRealloc((r) => ({ ...r, reason: e.target.value }))} {...errProps(reallocErrors, "reason", "ra-reason")} />
            <FieldError id="ra-reason-error" message={reallocErrors.reason} />
          </div>
        </form>
      </FormModal>

      <Section title="Routage des demandes de paiement" description="Les tranches de bourse validées par le suivi du Mémoire-projet entrent dans le circuit sur la ligne paramétrée.">
        {data.routes.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune règle sur cette convention.</p>
        ) : (
          <ul className="text-sm">
            {data.routes.map((r) => (
              <li key={r.id}>
                {r.origin} {r.projectRef ? `· dossier ${r.projectRef}` : "· règle par défaut"} → ligne {r.line} ({r.nature})
              </li>
            ))}
          </ul>
        )}
        {canConfigure && (
          <div className="mt-4 border-t border-border pt-4">
            <Button variant="outline" onClick={() => setModal("route")}>
              Définir le routage
            </Button>
          </div>
        )}
      </Section>
      <FormModal open={modal === "route"} onClose={close} formId="route-form" title="Routage des tranches de bourse" description="Règle par défaut : ligne budgétaire qui reçoit les tranches validées." submitLabel="Enregistrer le routage" busy={busy} size="sm">
        <form
          id="route-form"
          noValidate
          onSubmit={async (ev) => {
            ev.preventDefault();
            if (!routeLine) {
              setRouteError("Choisissez la ligne des tranches de bourse.");
              return;
            }
            setRouteError("");
            const res = await submit(() => apiClient.post("/finances/routage-paiements", { origin: "FOLLOWUP_TRANCHE", projectRef: "", budgetLineId: routeLine, natureCode: "BOURSE" }), "Routage enregistré", "Refusé");
            if (res) close();
          }}
        >
          <Label htmlFor="route-line">Ligne des tranches de bourse (règle par défaut)</Label>
          <Select id="route-line" value={routeLine} onChange={(e) => setRouteLine(e.target.value)} {...errProps({ line: routeError }, "line", "route-line")}>
            <option value="">Choisir…</option>
            {lines.map((l) => (
              <option key={l.id} value={l.id}>
                {l.code} · {l.label}
              </option>
            ))}
          </Select>
          <FieldError id="route-line-error" message={routeError} />
        </form>
      </FormModal>
    </>
  );
}
