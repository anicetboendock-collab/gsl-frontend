"use client";

import { useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { BookOpen, Eraser, Wand2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import {
  applyPreset,
  formatDate,
  formatNumber,
  isVisible,
  parseNumber,
  setValue,
  type Currency,
  type ExchangeRate,
  type FieldValue,
  type Finances,
  type Hypotheses,
  type RateSnapshot,
  type Row,
  type TcoField,
  type TcoFieldsSection,
  type TcoMatrixSection,
  type TcoPreset,
  type TcoSchema,
} from "@/lib/tco";

/**
 * Formulaire genere a partir du schema du serveur (`GET /tco/formulaires/{tool}/{tab}`) :
 * sections de champs, matrices d'offres (une colonne par offre sur ecran large, une offre a la
 * fois sur telephone), reperes de reference, preglages, exemples et parametres financiers.
 */

const subscribeMedia = (query: string) => (callback: () => void) => {
  const mql = window.matchMedia(query);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
};

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    subscribeMedia(query),
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export type RateInfo = (ExchangeRate | RateSnapshot) & { sourceLabel?: string };

interface Context {
  readOnly: boolean;
  currency: Currency;
  rate: number | null;
  scope: Record<string, unknown>;
}

const RANGE_PREFIX = /^repère[^:]*:\s*[\d\s ,.]+à\s*[\d\s ,.]+%\s*([—;,.:]\s*)?/i;

function displayUnit(field: TcoField, currency: Currency): string | undefined {
  if (!field.unit) return undefined;
  return field.monetary && currency === "CDF" ? field.unit.replace("USD", "CDF") : field.unit;
}

function displayHint(field: TcoField, currency: Currency): string | undefined {
  let hint = field.hint;
  if (!hint) return undefined;
  if (field.range) hint = hint.replace(RANGE_PREFIX, "").trim();
  if (field.monetary && currency === "CDF") hint = hint.replace(/USD/g, "CDF");
  return hint || undefined;
}

function RangeChip({ field, value }: { field: TcoField; value: FieldValue }) {
  const range = field.range;
  if (!range) return null;
  const n = parseNumber(value);
  const outside = value !== "" && value !== null && (n < range.lo || n > range.hi);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
        outside ? "border-warning/40 bg-warning/10 text-warning" : "border-border bg-surface-muted text-muted-foreground",
      )}
      title={range.note}
    >
      {range.source} : {formatNumber(range.lo)} à {formatNumber(range.hi)} %{outside ? " · hors repère" : ""}
    </span>
  );
}

function Equivalent({ field, value, ctx }: { field: TcoField; value: FieldValue; ctx: Context }) {
  if (!field.monetary || !ctx.rate) return null;
  const n = parseNumber(value);
  if (!n) return null;
  const text =
    ctx.currency === "CDF" ? `≈ ${formatNumber(n / ctx.rate)} USD` : `≈ ${formatNumber(n * ctx.rate)} CDF`;
  return (
    <span className="text-[11px] tabular-nums text-muted-foreground" data-testid="tco-equivalent">
      {text}
    </span>
  );
}

function FieldControl({
  field,
  id,
  value,
  onChange,
  ctx,
  ariaLabel,
  describedBy,
}: {
  field: TcoField;
  id: string;
  value: FieldValue;
  onChange: (value: FieldValue) => void;
  ctx: Context;
  ariaLabel?: string;
  describedBy?: string;
}) {
  const common = {
    id,
    "aria-label": ariaLabel,
    "aria-describedby": describedBy,
    disabled: ctx.readOnly,
    className:
      "focus-ring h-9 w-full min-w-0 rounded-lg border border-border bg-surface px-2.5 text-sm text-foreground disabled:cursor-not-allowed disabled:bg-surface-muted/60 disabled:opacity-100",
  };
  if (field.type === "select") {
    return (
      <select {...common} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>
        {(field.options ?? []).map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }
  const unit = displayUnit(field, ctx.currency);
  if (field.type === "text") {
    return (
      <input
        {...common}
        type="text"
        value={String(value ?? "")}
        placeholder={field.placeholder}
        maxLength={300}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  return (
    <div
      className={cn(
        "flex h-9 w-full min-w-0 items-center rounded-lg border border-border bg-surface focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[hsl(var(--ring))]",
        ctx.readOnly && "bg-surface-muted/60",
      )}
    >
      <input
        id={id}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        disabled={ctx.readOnly}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value === null || value === undefined ? "" : String(value)}
        onChange={(e) => onChange(e.target.value)}
        className="h-full w-full min-w-0 flex-1 rounded-lg bg-transparent px-2.5 text-right text-sm tabular-nums text-foreground outline-none disabled:cursor-not-allowed"
      />
      {unit && (
        <span className="shrink-0 whitespace-nowrap pr-2.5 text-[11px] text-muted-foreground" aria-hidden>
          {unit}
        </span>
      )}
    </div>
  );
}

function FieldsSection({
  section,
  row,
  onChange,
  ctx,
}: {
  section: TcoFieldsSection;
  row: Row;
  onChange: (key: string, value: FieldValue) => void;
  ctx: Context;
}) {
  const fields = section.fields.filter((f) => isVisible(f.visibleWhen, ctx.scope));
  return (
    <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
      {fields.map((field) => {
        const id = `tco-${section.path}-${field.key}`;
        const hint = displayHint(field, ctx.currency);
        const unit = displayUnit(field, ctx.currency);
        return (
          <div key={field.key} className="flex min-w-0 flex-col">
            <label htmlFor={id} className="text-sm font-medium text-foreground">
              {field.label}
            </label>
            {(hint || (unit && field.type === "number")) && (
              <p id={`${id}-hint`} className="mb-1 text-xs text-muted-foreground">
                {hint ?? unit}
              </p>
            )}
            <div className="mt-auto">
              <FieldControl
                field={field}
                id={id}
                value={row[field.key] ?? ""}
                onChange={(v) => onChange(field.key, v)}
                ctx={ctx}
                describedBy={hint ? `${id}-hint` : undefined}
              />
              <div className="mt-1 flex min-h-4 flex-wrap items-center gap-2">
                <RangeChip field={field} value={row[field.key] ?? ""} />
                <Equivalent field={field} value={row[field.key] ?? ""} ctx={ctx} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function columnTitle(section: TcoMatrixSection, rows: Row[], i: number): string {
  const name = rows[i]?.nom;
  return typeof name === "string" && name.trim() ? `${section.columns[i]} · ${name.trim()}` : section.columns[i]!;
}

const COLUMN_ACCENTS = ["text-[color:var(--tco-malachite)]", "text-[color:var(--tco-navy-2)]", "text-[color:var(--tco-copper)]"];

function MatrixSection({
  section,
  rows,
  onChange,
  ctx,
}: {
  section: TcoMatrixSection;
  rows: Row[];
  onChange: (index: number, key: string, value: FieldValue) => void;
  ctx: Context;
}) {
  const wide = useMediaQuery("(min-width: 640px)");
  const [active, setActive] = useState(0);
  const tabsId = useId();
  const groups = section.groups
    .map((g) => ({ ...g, fields: g.fields.filter((f) => isVisible(f.visibleWhen, ctx.scope)) }))
    .filter((g) => g.fields.length > 0);

  if (!wide) {
    return (
      <div>
        <div role="tablist" aria-label={`Colonne affichée : ${section.title}`} className="flex gap-1 overflow-x-auto rounded-lg border border-border bg-surface-muted/60 p-1">
          {section.columns.map((column, i) => (
            <button
              key={column}
              type="button"
              role="tab"
              id={`${tabsId}-tab-${i}`}
              aria-selected={active === i}
              aria-controls={`${tabsId}-panel`}
              onClick={() => setActive(i)}
              className={cn(
                "focus-ring min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-xs font-medium",
                active === i ? "bg-surface text-foreground shadow-sm" : "text-muted-foreground",
              )}
            >
              {column}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`${tabsId}-panel`} aria-labelledby={`${tabsId}-tab-${active}`} className="mt-3 space-y-5">
          <p className="truncate text-sm font-semibold text-foreground">{columnTitle(section, rows, active)}</p>
          {groups.map((group) => (
            <fieldset key={group.title} className="min-w-0 space-y-3">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.title}</legend>
              {group.fields.map((field) => {
                const id = `tco-${section.path}-${active}-${field.key}`;
                const hint = displayHint(field, ctx.currency);
                const value = rows[active]?.[field.key] ?? "";
                return (
                  <div key={field.key} className="min-w-0">
                    <label htmlFor={id} className="block text-sm font-medium text-foreground">
                      {field.label}
                    </label>
                    {hint && (
                      <p id={`${id}-hint`} className="mb-1 text-xs text-muted-foreground">
                        {hint}
                      </p>
                    )}
                    <FieldControl
                      field={field}
                      id={id}
                      value={value}
                      onChange={(v) => onChange(active, field.key, v)}
                      ctx={ctx}
                      ariaLabel={`${field.label} : ${section.columns[active]}`}
                      describedBy={hint ? `${id}-hint` : undefined}
                    />
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <RangeChip field={field} value={value} />
                      <Equivalent field={field} value={value} ctx={ctx} />
                    </div>
                  </div>
                );
              })}
            </fieldset>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th scope="col" className="w-[38%] border-b border-border pb-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Paramètre
            </th>
            {section.columns.map((column, i) => (
              <th
                key={column}
                scope="col"
                className={cn("border-b border-border px-2 pb-2 text-center font-sans text-sm font-bold", COLUMN_ACCENTS[i % 3])}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        {groups.map((group) => (
          <tbody key={group.title}>
            <tr>
              <th
                colSpan={section.columns.length + 1}
                scope="colgroup"
                className="bg-surface-muted/70 px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                {group.title}
              </th>
            </tr>
            {group.fields.map((field) => {
              const hint = displayHint(field, ctx.currency);
              const hintId = `tco-${section.path}-${field.key}-hint`;
              return (
                <tr key={field.key} className="align-top">
                  <th scope="row" className="border-b border-border/60 py-2 pr-3 text-left font-normal">
                    <span className="block font-medium text-foreground">{field.label}</span>
                    {hint && (
                      <span id={hintId} className="block text-xs text-muted-foreground">
                        {hint}
                      </span>
                    )}
                    {field.range && (
                      <span className="mt-1 block">
                        <RangeChip field={field} value={rows[0]?.[field.key] ?? ""} />
                      </span>
                    )}
                  </th>
                  {section.columns.map((column, i) => {
                    const value = rows[i]?.[field.key] ?? "";
                    return (
                      <td key={column} className="border-b border-border/60 px-2 py-2">
                        <FieldControl
                          field={field}
                          id={`tco-${section.path}-${i}-${field.key}`}
                          value={value}
                          onChange={(v) => onChange(i, field.key, v)}
                          ctx={ctx}
                          ariaLabel={`${field.label} : ${column}`}
                          describedBy={hint ? hintId : undefined}
                        />
                        <Equivalent field={field} value={value} ctx={ctx} />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function SectionCard({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
      <h2 className="font-display text-base font-semibold text-foreground">{title}</h2>
      {lead && <p className="mt-1 text-sm text-muted-foreground">{lead}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export interface TcoFormProps {
  schema: TcoSchema;
  hypotheses: Hypotheses;
  finances: Finances;
  currency: Currency;
  rate: RateInfo | null;
  /** Taux disponible pour passer en CDF (le plus recent) ; null : saisie en CDF impossible. */
  latestRate: ExchangeRate | null;
  readOnly: boolean;
  onHypothesesChange: (next: Hypotheses) => void;
  onFinancesChange: (next: Finances) => void;
  onCurrencyChange: (next: Currency) => void;
  onLoadExample?: (variant: string) => void;
  onReset?: () => void;
  exampleVariants: string[];
  /** Resultats du dernier calcul : alimentent les preglages calcules par le serveur (`schema.resultPresets`). */
  results?: Record<string, unknown> | null;
}

/**
 * Preglage dont la valeur vient du dernier calcul du serveur (`results[...result]`) : boutons
 * « f₂ : droit 5/10/20 % » des onglets Intrant et Fiche de viabilite (calculateurs v2026.10).
 */
interface TcoResultPreset {
  id: string;
  label: string;
  hint?: string;
  path: string;
  field: string;
  result: string[];
  visibleWhen?: TcoPreset["visibleWhen"];
}

function resultValue(results: Record<string, unknown> | null | undefined, keys: string[]): number | null {
  let value: unknown = results;
  for (const key of keys) value = value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Barre d'outils : exemples (variantes ETU), preglages et remise a zero. */
function Toolbar({
  schema,
  hypotheses,
  scope,
  onLoadExample,
  onReset,
  onHypothesesChange,
  exampleVariants,
  results,
}: Pick<TcoFormProps, "schema" | "hypotheses" | "onLoadExample" | "onReset" | "onHypothesesChange" | "exampleVariants" | "results"> & {
  scope: Record<string, unknown>;
}) {
  const presets = schema.presets.filter((p) => isVisible(p.visibleWhen, scope));
  const resultPresets = ((schema as TcoSchema & { resultPresets?: TcoResultPreset[] }).resultPresets ?? []).filter((p) =>
    isVisible(p.visibleWhen, scope),
  );
  const variantLabel = (id: string) => schema.variants.find((v) => v.id === id)?.label ?? id;
  return (
    <div className="tco-no-print flex flex-wrap items-center gap-2">
      {onLoadExample &&
        exampleVariants.map((variant) => (
          <Button key={variant} type="button" variant="outline" size="sm" onClick={() => onLoadExample(variant)}>
            <BookOpen className="h-4 w-4" aria-hidden />
            {variant === "default" ? "Charger l'exemple" : `Exemple : ${variantLabel(variant).toLowerCase()}`}
          </Button>
        ))}
      {presets.map((preset: TcoPreset) => (
        <Button
          key={preset.id}
          type="button"
          variant="outline"
          size="sm"
          title={preset.hint}
          onClick={() => onHypothesesChange(applyPreset(hypotheses, preset))}
        >
          <Wand2 className="h-4 w-4" aria-hidden />
          {preset.label}
        </Button>
      ))}
      {resultPresets.map((preset) => {
        const value = resultValue(results, preset.result);
        return (
          <Button
            key={preset.id}
            type="button"
            variant="outline"
            size="sm"
            title={preset.hint}
            disabled={value === null}
            onClick={() => value !== null && onHypothesesChange(setValue(hypotheses, preset.path, null, preset.field, value))}
          >
            <Wand2 className="h-4 w-4" aria-hidden />
            {preset.label}
            {value !== null ? ` (${formatNumber(value)} %)` : ""}
          </Button>
        );
      })}
      {onReset && (
        <Button type="button" variant="ghost" size="sm" onClick={onReset}>
          <Eraser className="h-4 w-4" aria-hidden />
          Tout effacer
        </Button>
      )}
    </div>
  );
}

function FinancePanel({
  schema,
  finances,
  currency,
  rate,
  latestRate,
  readOnly,
  onFinancesChange,
  onCurrencyChange,
}: Pick<TcoFormProps, "schema" | "finances" | "currency" | "rate" | "latestRate" | "readOnly" | "onFinancesChange" | "onCurrencyChange">) {
  const scope = { finances };
  const ctx: Context = { readOnly, currency, rate: null, scope };
  const fields = schema.financeFields.filter((f) => isVisible(f.visibleWhen, scope));
  const shownRate = rate ?? (currency === "CDF" || String(finances.pay).startsWith("CDF") ? latestRate : null);
  return (
    <SectionCard
      title="Paramètres financiers communs et devise"
      lead="Actualisation et inflation s'appliquent à tous les onglets. Le taux de change sert à convertir les montants saisis en francs congolais ; il n'intervient jamais dans le calcul."
    >
      <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col">
          <label htmlFor="tco-currency" className="text-sm font-medium text-foreground">
            Devise de saisie des montants
          </label>
          <p className="mb-1 text-xs text-muted-foreground">Les résultats sont toujours exprimés en USD.</p>
          <select
            id="tco-currency"
            disabled={readOnly}
            value={currency}
            onChange={(e) => onCurrencyChange(e.target.value as Currency)}
            className="focus-ring mt-auto h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm text-foreground disabled:bg-surface-muted/60"
          >
            <option value="USD">Dollar américain (USD)</option>
            <option value="CDF" disabled={!latestRate && currency !== "CDF"}>
              Franc congolais (CDF){!latestRate && currency !== "CDF" ? " (aucun taux BCC enregistré)" : ""}
            </option>
          </select>
        </div>
        {fields.map((field) => {
          const id = `tco-finances-${field.key}`;
          return (
            <div key={field.key} className="flex min-w-0 flex-col">
              <label htmlFor={id} className="text-sm font-medium text-foreground">
                {field.label}
              </label>
              {field.hint && (
                <p id={`${id}-hint`} className="mb-1 text-xs text-muted-foreground">
                  {field.hint}
                </p>
              )}
              <div className="mt-auto">
                <FieldControl
                  field={field}
                  id={id}
                  value={(finances as unknown as Row)[field.key] ?? ""}
                  onChange={(v) => onFinancesChange({ ...finances, [field.key]: v } as Finances)}
                  ctx={ctx}
                  describedBy={field.hint ? `${id}-hint` : undefined}
                />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 rounded-xl border border-border bg-surface-muted/50 p-3 text-sm" data-testid="tco-rate">
        {shownRate ? (
          <p>
            <span className="font-medium text-foreground">Taux de change utilisé :</span>{" "}
            {formatNumber(parseNumber(shownRate.rate))} CDF pour 1 USD, taux BCC du {formatDate(shownRate.date)}
            {"sourceLabel" in shownRate && shownRate.sourceLabel ? ` (${shownRate.sourceLabel})` : ""}.
          </p>
        ) : latestRate ? (
          <p className="text-muted-foreground">
            Saisie en USD. Taux BCC le plus récent : {formatNumber(parseNumber(latestRate.rate))} CDF pour 1 USD (
            {formatDate(latestRate.date)}), utilisé pour les équivalents affichés sous les montants.
          </p>
        ) : (
          <p className="text-muted-foreground">Aucun taux BCC n&apos;est encore enregistré : saisie en USD uniquement.</p>
        )}
      </div>
    </SectionCard>
  );
}

export function TcoForm(props: TcoFormProps) {
  const { schema, hypotheses, finances, currency, rate, latestRate, readOnly, onHypothesesChange } = props;
  const scope: Record<string, unknown> = { ...hypotheses, finances };
  const rateValue = rate ? parseNumber(rate.rate) : latestRate ? parseNumber(latestRate.rate) : null;
  const ctx: Context = { readOnly, currency, rate: rateValue || null, scope };

  return (
    <div className="space-y-4">
      {!readOnly && (
        <Toolbar
          schema={schema}
          hypotheses={hypotheses}
          scope={scope}
          onLoadExample={props.onLoadExample}
          onReset={props.onReset}
          onHypothesesChange={onHypothesesChange}
          exampleVariants={props.exampleVariants}
          results={props.results}
        />
      )}
      {schema.warning && (
        <p className="rounded-xl bg-warning/10 p-3 text-sm text-foreground">{schema.warning}</p>
      )}
      {schema.sections
        .filter((section) => isVisible(section.visibleWhen, scope))
        .map((section) => (
          <SectionCard key={section.id} title={section.title} lead={section.lead}>
            {section.kind === "fields" ? (
              <FieldsSection
                section={section}
                row={(hypotheses[section.path] as Row) ?? {}}
                onChange={(key, value) => onHypothesesChange(setValue(hypotheses, section.path, null, key, value))}
                ctx={ctx}
              />
            ) : (
              <MatrixSection
                section={section}
                rows={(hypotheses[section.path] as Row[]) ?? []}
                onChange={(index, key, value) => onHypothesesChange(setValue(hypotheses, section.path, index, key, value))}
                ctx={ctx}
              />
            )}
          </SectionCard>
        ))}
      <FinancePanel {...props} />
    </div>
  );
}
