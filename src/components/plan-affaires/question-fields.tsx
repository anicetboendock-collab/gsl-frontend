"use client";

import { useId } from "react";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { cn } from "@/lib/cn";
import { fmtMoney, fmtNumber, type FormulaResult } from "@/lib/plan-affaires/formulas";
import { isVisible, type Answers, type Definition, type FieldDef, type QuestionDef } from "@/lib/plan-affaires/api";
import { UI_FR as UI } from "@/lib/plan-affaires/texts.fr";
import { VoiceInput } from "@/components/plan-affaires/voice-input";

type Line = { libelle: string; montant: number | null; deja?: boolean };
type Product = {
  nom: string;
  unite: string;
  couts: Line[];
  prix_vente: number | null;
  ventes_debut: number | null;
  ventes_6_mois: number | null;
  prix_concurrents: number | null;
};
type Risk = { type: string; libelle: string; solution: string };

export interface FieldContext {
  def: Definition;
  answers: Answers;
  computed: FormulaResult;
  currency: string;
  set: (key: string, value: unknown) => void;
  disabled?: boolean;
}

const EMPTY_PRODUCT: Product = { nom: "", unite: "", couts: [], prix_vente: null, ventes_debut: null, ventes_6_mois: null, prix_concurrents: null };

function toNumber(raw: string): number | null {
  if (raw.trim() === "") return null;
  const n = Number(raw.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function NumberInput({
  value,
  onChange,
  integer,
  id,
  disabled,
  suffix,
  ariaLabel,
}: {
  value: unknown;
  onChange: (v: number | null) => void;
  integer?: boolean;
  id?: string;
  disabled?: boolean;
  suffix?: string;
  ariaLabel?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <Input
        id={id}
        type="number"
        inputMode={integer ? "numeric" : "decimal"}
        min={0}
        step={integer ? 1 : "any"}
        value={typeof value === "number" ? value : ""}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => onChange(toNumber(e.target.value))}
        className="h-11 text-base"
      />
      {suffix && <span className="shrink-0 text-sm text-muted-foreground">{suffix}</span>}
    </div>
  );
}

function TextInput({ field, ctx, id }: { field: FieldDef; ctx: FieldContext; id: string }) {
  const value = (ctx.answers[field.key] as string | undefined) ?? "";
  const max = field.maxLength ?? undefined;
  const append = (text: string) => {
    const next = value ? `${value} ${text}` : text;
    ctx.set(field.key, max ? next.slice(0, max) : next);
  };
  const common = {
    id,
    value,
    maxLength: max,
    disabled: ctx.disabled,
    onChange: (e: { target: { value: string } }) => ctx.set(field.key, e.target.value),
  };
  return (
    <div className="space-y-2">
      {field.kind === "textarea" ? <Textarea {...common} rows={4} className="text-base" /> : <Input {...common} className="h-11 text-base" />}
      <div className="flex items-center justify-between gap-2">
        {!ctx.disabled && <VoiceInput onText={append} />}
        {max && (
          <span className={cn("ml-auto text-xs", value.length > max * 0.9 ? "text-flame-700" : "text-muted-foreground")}>
            {value.length} / {max}
          </span>
        )}
      </div>
    </div>
  );
}

function YesNo({ value, onChange, disabled }: { value: unknown; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3" role="radiogroup">
      {[true, false].map((option) => (
        <button
          key={String(option)}
          type="button"
          role="radio"
          aria-checked={value === option}
          disabled={disabled}
          onClick={() => onChange(option)}
          className={cn(
            "focus-ring h-12 rounded-xl border text-base font-medium transition-colors",
            value === option ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface hover:bg-primary-50",
          )}
        >
          {option ? UI.yes : UI.no}
        </button>
      ))}
    </div>
  );
}

function Choice({ field, ctx }: { field: FieldDef; ctx: FieldContext }) {
  const value = ctx.answers[field.key];
  return (
    <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
      {field.options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={ctx.disabled}
          onClick={() => ctx.set(field.key, o.value)}
          className={cn(
            "focus-ring min-h-11 rounded-xl border px-3 py-2 text-left text-sm font-medium first-letter:uppercase",
            value === o.value ? "border-primary bg-primary-50 text-primary-700" : "border-border bg-surface hover:bg-surface-muted",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Multi({ field, ctx }: { field: FieldDef; ctx: FieldContext }) {
  const values = (ctx.answers[field.key] as string[] | undefined) ?? [];
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {field.options.map((o) => {
        const checked = values.includes(o.value);
        return (
          <label
            key={o.value}
            className={cn(
              "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm first-letter:uppercase",
              checked ? "border-primary bg-primary-50" : "border-border bg-surface",
            )}
          >
            <input
              type="checkbox"
              className="h-5 w-5 accent-primary"
              checked={checked}
              disabled={ctx.disabled}
              onChange={() => ctx.set(field.key, checked ? values.filter((v) => v !== o.value) : [...values, o.value])}
            />
            <span className="first-letter:uppercase">{o.label}</span>
          </label>
        );
      })}
    </div>
  );
}

function MetierField({ field, ctx, id }: { field: FieldDef; ctx: FieldContext; id: string }) {
  const value = (ctx.answers[field.key] as string | undefined) ?? "";
  const { families, other } = ctx.def.catalogue;
  const metier = families.flatMap((f) => f.metiers).find((m) => m.code === value);
  return (
    <div className="space-y-3">
      <Select id={id} value={value} disabled={ctx.disabled} onChange={(e) => ctx.set(field.key, e.target.value || null)} className="h-11 text-base">
        <option value="">{UI.choose}</option>
        {families.map((f) => (
          <optgroup key={f.code} label={f.label}>
            {f.metiers.map((m) => (
              <option key={m.code} value={m.code}>
                {m.code} · {m.label}
              </option>
            ))}
          </optgroup>
        ))}
        <option value={other.code}>{other.label}</option>
      </Select>
      {metier && (
        <div className="space-y-2 rounded-xl bg-accent-50 p-3 text-sm text-foreground">
          <p>{UI.metierPrefilled}</p>
          <p>
            <span className="font-semibold">{UI.vigilance} : </span>
            {metier.vigilance}
          </p>
        </div>
      )}
      {value === other.code && <p className="text-sm text-muted-foreground">{ctx.def.assistantTexts["assistant.autre_activite"]}</p>}
    </div>
  );
}

function ListChoice({ field, ctx, id }: { field: FieldDef; ctx: FieldContext; id: string }) {
  const value = (ctx.answers[field.key] as string | undefined) ?? "";
  if (field.kind === "pole" && field.options.length === 0) return <TextInput field={field} ctx={ctx} id={id} />;
  return (
    <Select id={id} value={value} disabled={ctx.disabled} onChange={(e) => ctx.set(field.key, e.target.value || null)} className="h-11 text-base">
      <option value="">{UI.choose}</option>
      {field.options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}

export function LinesEditor({
  lines,
  onChange,
  owned,
  currency,
  disabled,
}: {
  lines: Line[];
  onChange: (lines: Line[]) => void;
  owned?: boolean;
  currency: string;
  disabled?: boolean;
}) {
  const update = (index: number, patch: Partial<Line>) => onChange(lines.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  const total = lines.reduce((s, l) => s + (l.montant ?? 0), 0);
  return (
    <div className="space-y-2">
      {lines.map((line, index) => (
        <div key={index} className="rounded-xl border border-border bg-surface p-3">
          <div className="grid gap-2 sm:grid-cols-[1fr_10rem_auto] sm:items-center">
            <Input
              aria-label={UI.label}
              value={line.libelle}
              disabled={disabled}
              maxLength={150}
              onChange={(e) => update(index, { libelle: e.target.value })}
              className="h-11"
            />
            <NumberInput ariaLabel={UI.amount} value={line.montant} disabled={disabled} suffix={currency} onChange={(v) => update(index, { montant: v })} />
            {!disabled && (
              <Button variant="ghost" size="icon" type="button" aria-label={UI.remove} onClick={() => onChange(lines.filter((_, i) => i !== index))}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </Button>
            )}
          </div>
          {owned && (
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={!!line.deja} disabled={disabled} onChange={(e) => update(index, { deja: e.target.checked })} />
              Je l&apos;ai déjà
            </label>
          )}
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!disabled && (
          <Button type="button" variant="outline" size="sm" onClick={() => onChange([...lines, { libelle: "", montant: null, ...(owned ? { deja: false } : {}) }])}>
            <Plus className="h-4 w-4" aria-hidden /> {UI.addLine}
          </Button>
        )}
        <p className="ml-auto text-sm font-semibold">
          {UI.total} : {fmtMoney(total, currency)}
        </p>
      </div>
    </div>
  );
}

function Alerts({ messages }: { messages: string[] }) {
  if (!messages.length) return null;
  return (
    <ul className="space-y-2">
      {messages.map((m) => (
        <li key={m} className="flex items-start gap-2 rounded-xl bg-flame-50 p-3 text-sm text-flame-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{m}</span>
        </li>
      ))}
    </ul>
  );
}

function ProductsField({ field, ctx }: { field: FieldDef; ctx: FieldContext }) {
  const products = ((ctx.answers.produits as Product[] | undefined) ?? []).map((p) => ({ ...EMPTY_PRODUCT, ...p }));
  const setProducts = (next: Product[]) => ctx.set("produits", next);
  const update = (index: number, patch: Partial<Product>) => setProducts(products.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  const results = ctx.computed.produits;
  const part = field.part;
  const units = ctx.def.catalogue.families.flatMap((f) => f.metiers).find((m) => m.code === ctx.answers.metier_code)?.saleUnits ?? [];

  if (part === "nom") {
    return (
      <div className="space-y-3">
        {products.map((p, index) => (
          <div key={index} className="grid gap-2 rounded-xl border border-border bg-surface p-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
            <div>
              <Label>Produit ou service {index + 1}</Label>
              <Input value={p.nom} maxLength={120} disabled={ctx.disabled} onChange={(e) => update(index, { nom: e.target.value })} className="h-11 text-base" />
            </div>
            <div>
              <Label>Unité de vente</Label>
              <Input
                list={`unites-${index}`}
                value={p.unite}
                maxLength={60}
                disabled={ctx.disabled}
                onChange={(e) => update(index, { unite: e.target.value })}
                className="h-11"
              />
              <datalist id={`unites-${index}`}>
                {units.map((u) => (
                  <option key={u} value={u.charAt(0).toUpperCase() + u.slice(1)} />
                ))}
              </datalist>
            </div>
            {!ctx.disabled && (
              <Button variant="ghost" size="icon" type="button" aria-label={UI.remove} onClick={() => setProducts(products.filter((_, i) => i !== index))}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </Button>
            )}
          </div>
        ))}
        {!ctx.disabled && products.length < 5 && (
          <Button type="button" variant="outline" onClick={() => setProducts([...products, { ...EMPTY_PRODUCT, unite: units[0] ? units[0].charAt(0).toUpperCase() + units[0].slice(1) : "" }])}>
            <Plus className="h-4 w-4" aria-hidden /> {UI.addProduct}
          </Button>
        )}
      </div>
    );
  }

  const named = products.map((p, index) => ({ p, index })).filter(({ p }) => p.nom);
  if (!named.length) return <p className="text-sm text-muted-foreground">Indiquez d&apos;abord vos produits ou services (question précédente).</p>;
  return (
    <div className="space-y-4">
      {named.map(({ p, index }) => {
        const r = results[index];
        return (
          <div key={index} className="space-y-3 rounded-xl border border-border bg-surface p-4">
            <p className="font-semibold text-foreground">{p.nom}</p>
            {part === "couts" && (
              <>
                <LinesEditor lines={p.couts} currency={ctx.currency} disabled={ctx.disabled} onChange={(couts) => update(index, { couts })} />
                <p className="text-sm">
                  {UI.costPrice} : <strong>{fmtMoney(r?.cout_revient ?? 0, ctx.currency)}</strong>
                </p>
              </>
            )}
            {part === "prix_vente" && (
              <>
                <NumberInput value={p.prix_vente} suffix={ctx.currency} disabled={ctx.disabled} onChange={(v) => update(index, { prix_vente: v })} ariaLabel={p.nom} />
                <div>
                  <Label className="text-xs text-muted-foreground">{UI.competitors}</Label>
                  <NumberInput
                    value={p.prix_concurrents ?? (index === 0 ? ctx.answers.prix_concurrents : null)}
                    suffix={ctx.currency}
                    disabled={ctx.disabled}
                    onChange={(v) => update(index, { prix_concurrents: v })}
                  />
                </div>
                {r?.marge !== null && r?.marge !== undefined && (
                  <dl className="grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">{UI.costPrice}</dt>
                      <dd className="font-semibold">{fmtMoney(r.cout_revient, ctx.currency)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">{UI.margin}</dt>
                      <dd className={cn("font-semibold", r.marge < 0 && "text-flame-700")}>{fmtMoney(r.marge, ctx.currency)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">{UI.marginRate}</dt>
                      <dd className="font-semibold">{r.taux_marge === null ? "-" : `${fmtNumber(r.taux_marge)} %`}</dd>
                    </div>
                  </dl>
                )}
                {r?.phrase && <p className="rounded-xl bg-primary-50 p-3 text-sm text-primary-800">{r.phrase}</p>}
                <Alerts messages={(r?.alertes ?? []).map((a) => a.text)} />
              </>
            )}
            {part === "ventes" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Au début</Label>
                  <NumberInput value={p.ventes_debut} disabled={ctx.disabled} onChange={(v) => update(index, { ventes_debut: v })} suffix={p.unite || undefined} />
                </div>
                <div>
                  <Label>Après six mois</Label>
                  <NumberInput value={p.ventes_6_mois} disabled={ctx.disabled} onChange={(v) => update(index, { ventes_6_mois: v })} suffix={p.unite || undefined} />
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function RisksField({ field, ctx }: { field: FieldDef; ctx: FieldContext }) {
  const risks = (ctx.answers.risques as Risk[] | undefined) ?? [];
  const setRisks = (next: Risk[]) => ctx.set("risques", next);
  const update = (index: number, patch: Partial<Risk>) => setRisks(risks.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const labelOf = (r: Risk) => r.libelle || field.options.find((o) => o.value === r.type && r.type !== "AUTRE")?.label || "";
  if (field.part === "solution") {
    const listed = risks.map((r, index) => ({ r, index })).filter(({ r }) => labelOf(r));
    if (!listed.length) return <p className="text-sm text-muted-foreground">Indiquez d&apos;abord vos risques (question précédente).</p>;
    return (
      <div className="space-y-3">
        {listed.map(({ r, index }) => (
          <div key={index} className="space-y-2 rounded-xl border border-border bg-surface p-3">
            <p className="font-semibold first-letter:uppercase">{labelOf(r)}</p>
            <Textarea rows={3} maxLength={500} value={r.solution} disabled={ctx.disabled} onChange={(e) => update(index, { solution: e.target.value })} className="text-base" />
            {!ctx.disabled && <VoiceInput onText={(t) => update(index, { solution: r.solution ? `${r.solution} ${t}` : t })} />}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {risks.map((r, index) => (
        <div key={index} className="grid gap-2 rounded-xl border border-border bg-surface p-3 sm:grid-cols-[12rem_1fr_auto] sm:items-center">
          <Select value={r.type} disabled={ctx.disabled} onChange={(e) => update(index, { type: e.target.value })} className="h-11">
            {field.options.map((o) => (
              <option key={o.value} value={o.value} className="capitalize">
                {o.label.charAt(0).toUpperCase() + o.label.slice(1)}
              </option>
            ))}
          </Select>
          <Input value={r.libelle} maxLength={150} disabled={ctx.disabled} placeholder="Précisez" onChange={(e) => update(index, { libelle: e.target.value })} className="h-11" />
          {!ctx.disabled && (
            <Button variant="ghost" size="icon" type="button" aria-label={UI.remove} onClick={() => setRisks(risks.filter((_, i) => i !== index))}>
              <Trash2 className="h-4 w-4" aria-hidden />
            </Button>
          )}
        </div>
      ))}
      {!ctx.disabled && risks.length < 10 && (
        <Button type="button" variant="outline" onClick={() => setRisks([...risks, { type: "AUTRE", libelle: "", solution: "" }])}>
          <Plus className="h-4 w-4" aria-hidden /> {UI.addRisk}
        </Button>
      )}
    </div>
  );
}

function Coefficients({ field, ctx }: { field: FieldDef; ctx: FieldContext }) {
  const values = (ctx.answers[field.key] as Record<string, number> | undefined) ?? {};
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {UI.monthNames.map((name, i) => (
        <div key={name}>
          <Label className="text-xs capitalize">{name}</Label>
          <NumberInput
            value={values[String(i + 1)] ?? null}
            suffix="%"
            disabled={ctx.disabled}
            onChange={(v) => {
              const next = { ...values };
              if (v === null) delete next[String(i + 1)];
              else next[String(i + 1)] = v;
              ctx.set(field.key, next);
            }}
          />
        </div>
      ))}
    </div>
  );
}

function Milestones({ field, ctx, proposed }: { field: FieldDef; ctx: FieldContext; proposed: Record<string, string> }) {
  const values = (ctx.answers[field.key] as Record<string, string> | undefined) ?? {};
  return (
    <div className="space-y-2">
      {ctx.def.questionnaire.milestones.map((m) => (
        <div key={m.code} className="grid grid-cols-[4rem_1fr] items-center gap-2 sm:grid-cols-[4rem_1fr_11rem]">
          <span className="font-mono text-sm font-semibold text-primary-700">{m.code}</span>
          <span className="text-sm first-letter:uppercase">{m.label}</span>
          <Input
            type="date"
            className="col-span-2 h-11 sm:col-span-1"
            value={values[m.code] ?? proposed[m.code] ?? ""}
            disabled={ctx.disabled}
            onChange={(e) => {
              const next = { ...values };
              if (e.target.value) next[m.code] = e.target.value;
              else delete next[m.code];
              ctx.set(field.key, next);
            }}
          />
        </div>
      ))}
    </div>
  );
}

/** Un champ du questionnaire, rendu selon son type. */
export function FieldInput({ field, ctx, proposedMilestones }: { field: FieldDef; ctx: FieldContext; proposedMilestones: Record<string, string> }) {
  const id = useId();
  if (!isVisible(field, ctx.answers)) return null;
  let input: React.ReactNode;
  switch (field.kind) {
    case "text":
    case "textarea":
      input = <TextInput field={field} ctx={ctx} id={id} />;
      break;
    case "number":
    case "integer":
      input = (
        <NumberInput
          id={id}
          value={ctx.answers[field.key]}
          integer={field.kind === "integer"}
          disabled={ctx.disabled}
          suffix={field.kind === "number" && !field.key.startsWith("emplois") ? ctx.currency : undefined}
          onChange={(v) => ctx.set(field.key, v === null ? null : field.kind === "integer" ? Math.round(v) : v)}
        />
      );
      if (field.key === "clients_par_mois") {
        input = (
          <NumberInput id={id} value={ctx.answers[field.key]} integer disabled={ctx.disabled} onChange={(v) => ctx.set(field.key, v === null ? null : Math.round(v))} />
        );
      }
      break;
    case "bool":
      input = <YesNo value={ctx.answers[field.key]} disabled={ctx.disabled} onChange={(v) => ctx.set(field.key, v)} />;
      break;
    case "choice":
      input = <Choice field={field} ctx={ctx} />;
      break;
    case "multi":
      input = <Multi field={field} ctx={ctx} />;
      break;
    case "metier":
      input = <MetierField field={field} ctx={ctx} id={id} />;
      break;
    case "pole":
    case "legal_form":
      input = <ListChoice field={field} ctx={ctx} id={id} />;
      break;
    case "lines":
    case "lines_owned":
      input = (
        <LinesEditor
          lines={(ctx.answers[field.key] as Line[] | undefined) ?? []}
          owned={field.kind === "lines_owned"}
          currency={ctx.currency}
          disabled={ctx.disabled}
          onChange={(lines) => ctx.set(field.key, lines)}
        />
      );
      break;
    case "products":
      input = <ProductsField field={field} ctx={ctx} />;
      break;
    case "risks":
      input = <RisksField field={field} ctx={ctx} />;
      break;
    case "coefficients":
      input = <Coefficients field={field} ctx={ctx} />;
      break;
    case "milestones":
      input = <Milestones field={field} ctx={ctx} proposed={proposedMilestones} />;
      break;
    case "date":
      input = (
        <Input id={id} type="date" className="h-11" value={(ctx.answers[field.key] as string) ?? ""} disabled={ctx.disabled} onChange={(e) => ctx.set(field.key, e.target.value || null)} />
      );
      break;
  }
  return (
    <div className="space-y-2">
      {field.label && <Label htmlFor={id}>{field.label}</Label>}
      {input}
    </div>
  );
}

export function questionLabelFor(question: QuestionDef): string {
  return question.label;
}

export { HelpText };
