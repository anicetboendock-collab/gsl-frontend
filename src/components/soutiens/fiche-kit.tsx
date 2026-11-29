"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Lock, Send } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Option } from "@/lib/soutiens";
import { Button } from "@/components/ui/button";

/*
 * Briques des fiches d'enregistrement en plusieurs etapes (Contributeur santé, Partenaire et Sponsor) :
 * progression accessible, groupes de choix en fieldset/legend, cases de declaration jamais pre-cochees,
 * brouillon conserve dans sessionStorage (onglet courant seulement, jamais les coordonnees bancaires).
 */

/** Brouillon de session : lecture et ecriture protegees (navigation privee, stockage bloque). */
export function useSessionDraft<T extends object>(key: string, initial: T, exclude: (keyof T)[] = []) {
  const [value, setValue] = useState<T>(initial);
  const [restored, setRestored] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(key);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<T>;
        setValue((v) => ({ ...v, ...saved }));
        const changed = Object.entries(saved).some(
          ([k, v]) => k !== "step" && JSON.stringify(v) !== JSON.stringify((initial as Record<string, unknown>)[k]),
        );
        setRestored(changed);
      }
    } catch {
      /* stockage indisponible : le formulaire fonctionne sans brouillon */
    }
    loaded.current = true;
    // `initial` est une constante de module par formulaire : lecture unique au montage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      const copy: Record<string, unknown> = { ...(value as Record<string, unknown>) };
      for (const k of exclude) delete copy[k as string];
      window.sessionStorage.setItem(key, JSON.stringify(copy));
    } catch {
      /* quota ou stockage bloque : on continue sans brouillon */
    }
    // `exclude` est une liste constante par formulaire.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, value]);

  const clear = useCallback(() => {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      /* rien a effacer */
    }
  }, [key]);

  return { value, setValue, restored, clear };
}

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  const percent = Math.round(((current + 1) / steps.length) * 100);
  return (
    <nav aria-label="Progression" className="mb-6">
      <p className="text-sm font-medium text-foreground" aria-live="polite">
        Étape {current + 1} sur {steps.length} : {steps[current]}
      </p>
      <div
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-muted"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label="Avancement de la fiche"
      >
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${percent}%` }} />
      </div>
      <ol className="mt-3 hidden flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground sm:flex">
        {steps.map((label, i) => (
          <li key={label} aria-current={i === current ? "step" : undefined} className={cn(i === current && "font-semibold text-foreground")}>
            {i + 1}. {label}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Section({ title, badge, children }: { title: string; badge?: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="font-display text-lg font-semibold text-foreground">
        {title}
        {badge && <span className="ml-2 align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground">· {badge}</span>}
      </h2>
      {children}
    </section>
  );
}

export function Notice({ title, children, tone = "info" }: { title: string; children: ReactNode; tone?: "info" | "muted" }) {
  return (
    <div
      className={cn(
        "rounded-xl border p-4 text-sm leading-relaxed",
        tone === "info" ? "bg-primary/5 text-foreground" : "border-border bg-surface-muted/60 text-muted-foreground",
      )}
    >
      <p className="mb-1 flex items-center gap-2 font-semibold uppercase tracking-wide text-foreground">
        {tone === "info" && <Lock className="h-4 w-4 shrink-0" aria-hidden />}
        {title}
      </p>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function ErrorText({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={`${id}-error`} className="mt-1 text-sm text-danger">
      {error}
    </p>
  );
}

interface GroupProps {
  id: string;
  legend: string;
  required?: boolean;
  error?: string;
  help?: ReactNode;
  children: ReactNode;
}

function Group({ id, legend, required, error, help, children }: GroupProps) {
  return (
    <fieldset
      id={id}
      tabIndex={-1}
      aria-invalid={error ? true : undefined}
      aria-describedby={[help ? `${id}-help` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined}
      className="min-w-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <legend className="mb-2 text-sm font-medium text-foreground">
        {legend}
        {!required && <span className="font-normal text-muted-foreground"> (facultatif)</span>}
      </legend>
      {help && (
        <p id={`${id}-help`} className="-mt-1 mb-2 text-xs text-muted-foreground">
          {help}
        </p>
      )}
      <div className="space-y-2">{children}</div>
      <ErrorText id={id} error={error} />
    </fieldset>
  );
}

const choiceRow = "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5 text-sm hover:bg-surface-muted/60";
const control = "focus-ring mt-0.5 h-5 w-5 shrink-0 accent-primary";

export function RadioGroup({
  id,
  legend,
  options,
  value,
  onChange,
  required = true,
  error,
  help,
}: Omit<GroupProps, "children"> & { options: Option[]; value: string; onChange: (value: string) => void }) {
  return (
    <Group id={id} legend={legend} required={required} error={error} help={help}>
      {options.map((o) => (
        <label key={o.value} className={cn(choiceRow, value === o.value && "border-primary bg-primary/5")}>
          <input type="radio" name={id} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className={control} />
          <span className="min-w-0">{o.label}</span>
        </label>
      ))}
    </Group>
  );
}

export function CheckGroup({
  id,
  legend,
  options,
  values,
  onChange,
  required = false,
  error,
  help,
}: Omit<GroupProps, "children"> & { options: Option[]; values: string[]; onChange: (values: string[]) => void }) {
  return (
    <Group id={id} legend={legend} required={required} error={error} help={help}>
      {options.map((o) => {
        const checked = values.includes(o.value);
        return (
          <label key={o.value} className={cn(choiceRow, checked && "border-primary bg-primary/5")}>
            <input
              type="checkbox"
              name={id}
              value={o.value}
              checked={checked}
              onChange={(e) => onChange(e.target.checked ? [...values, o.value] : values.filter((v) => v !== o.value))}
              className={cn(control, "rounded")}
            />
            <span className="min-w-0">{o.label}</span>
          </label>
        );
      })}
    </Group>
  );
}

export const YES_NO = [
  { value: "true", label: "Oui" },
  { value: "false", label: "Non" },
];

/** Reponse Oui / Non sans valeur par defaut ("" tant que rien n'est coche). */
export function YesNo({
  id,
  legend,
  value,
  onChange,
  error,
  noLabel = "Non",
  yesLabel = "Oui",
}: {
  id: string;
  legend: string;
  value: "" | "true" | "false";
  onChange: (value: "true" | "false") => void;
  error?: string;
  noLabel?: string;
  yesLabel?: string;
}) {
  return (
    <RadioGroup
      id={id}
      legend={legend}
      value={value}
      onChange={(v) => onChange(v as "true" | "false")}
      error={error}
      options={[
        { value: "true", label: yesLabel },
        { value: "false", label: noLabel },
      ]}
    />
  );
}

/** Declarations obligatoires, cases jamais pre-cochees, libelles exacts de la fiche. */
export function Declarations({
  id,
  legend,
  options,
  values,
  onChange,
  error,
}: {
  id: string;
  legend: string;
  options: Option[];
  values: string[];
  onChange: (values: string[]) => void;
  error?: string;
}) {
  return <CheckGroup id={id} legend={legend} options={options} values={values} onChange={onChange} required error={error} />;
}

export function StepNav({
  step,
  last,
  sending,
  onBack,
  submitLabel,
}: {
  step: number;
  last: boolean;
  sending: boolean;
  onBack: () => void;
  submitLabel: string;
}) {
  return (
    <div className="flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:justify-between">
      {step > 0 ? (
        <Button type="button" variant="outline" onClick={onBack} className="w-full sm:w-auto">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Étape précédente
        </Button>
      ) : (
        <span />
      )}
      <Button type="submit" size="lg" loading={sending} className="w-full sm:w-auto">
        {last ? (
          <>
            <Send className="h-4 w-4" aria-hidden /> {submitLabel}
          </>
        ) : (
          <>
            Étape suivante <ArrowRight className="h-4 w-4" aria-hidden />
          </>
        )}
      </Button>
    </div>
  );
}

export function todayLabel(): string {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Africa/Kinshasa" }).format(new Date());
}

/** Montant decimal positif a deux decimales au plus (virgule acceptee). */
export function parseAmount(raw: string): string | null {
  const text = raw.replace(/\s/g, "").replace(",", ".");
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(text) || Number(text) <= 0) return null;
  return text;
}
