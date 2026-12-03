"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { solveAltcha } from "@/lib/altcha";
import { cn } from "@/lib/cn";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";

/*
 * Briques communes des formulaires publics : champs accessibles (aria-invalid,
 * aria-describedby), case de consentement jamais pre-cochee, champ piege, envoi
 * unique avec preuve de travail ALTCHA et message de reprise sur connexion faible.
 */

export type FieldErrors = Record<string, string>;

const HTML_TAG = /<\s*\/?\s*[a-zA-Z!?]|&#?[a-zA-Z0-9]+;/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ().-]{6,30}$/;
const SUBMIT_TIMEOUT_MS = 30_000;

/** Regles reprises de `backend/contact/inputs.py` : le serveur reste seul juge. */
export function checkText(
  value: string,
  { required = true, min = 2, max }: { required?: boolean; min?: number; max: number },
): string | undefined {
  const text = value.trim();
  if (!text) return required ? "Ce champ est obligatoire." : undefined;
  if (text.length < min) return `${min} caractères au moins.`;
  if (text.length > max) return `${max} caractères au plus.`;
  if (HTML_TAG.test(text)) return "Le texte ne doit contenir aucune balise HTML.";
  return undefined;
}

export function checkEmail(value: string): string | undefined {
  if (!value.trim()) return "Ce champ est obligatoire.";
  return EMAIL.test(value.trim()) ? undefined : "Adresse de courriel invalide.";
}

export function checkPhone(value: string, required = false): string | undefined {
  if (!value.trim()) return required ? "Ce champ est obligatoire." : undefined;
  return PHONE.test(value.trim()) ? undefined : "Numéro de téléphone invalide.";
}

function describe(error: string | undefined, help: string | undefined, id: string) {
  const ids = [help ? `${id}-help` : null, error ? `${id}-error` : null].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}

interface FieldShellProps {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  help?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function FieldShell({ id, label, required, error, help, className, children }: FieldShellProps) {
  return (
    <div className={cn("min-w-0", className)}>
      <Label htmlFor={id}>
        {label}
        {!required && <span className="font-normal text-muted-foreground"> (facultatif)</span>}
      </Label>
      {children}
      {help && (
        <p id={`${id}-help`} className="mt-1 text-xs text-muted-foreground">
          {help}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

interface BaseFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  error?: string;
  help?: string;
  className?: string;
}

export function TextField({
  type = "text",
  maxLength,
  autoComplete,
  inputMode,
  min,
  max,
  ...props
}: BaseFieldProps & {
  type?: "text" | "email" | "tel" | "number";
  maxLength?: number;
  autoComplete?: string;
  inputMode?: "text" | "email" | "tel" | "numeric";
  min?: number;
  max?: number;
}) {
  const { id, label, value, onChange, required, error, help, className } = props;
  return (
    <FieldShell id={id} label={label} required={required} error={error} help={help} className={className}>
      <Input
        id={id}
        name={id}
        type={type}
        value={value}
        maxLength={maxLength}
        min={min}
        max={max}
        autoComplete={autoComplete}
        inputMode={inputMode}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describe(error, help, id)}
        className={cn(error && "border-danger")}
        onChange={(e) => onChange(e.target.value)}
      />
    </FieldShell>
  );
}

export function TextAreaField({ maxLength, rows = 5, ...props }: BaseFieldProps & { maxLength: number; rows?: number }) {
  const { id, label, value, onChange, required, error, help, className } = props;
  return (
    <FieldShell
      id={id}
      label={label}
      required={required}
      error={error}
      help={help ?? `${value.length} / ${maxLength} caractères`}
      className={className}
    >
      <Textarea
        id={id}
        name={id}
        rows={rows}
        value={value}
        maxLength={maxLength}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describe(error, help ?? "compteur", id)}
        className={cn(error && "border-danger")}
        onChange={(e) => onChange(e.target.value)}
      />
    </FieldShell>
  );
}

export function SelectField({
  options,
  placeholder = "Choisir…",
  ...props
}: BaseFieldProps & { options: readonly { value: string; label: string }[] | readonly string[]; placeholder?: string }) {
  const { id, label, value, onChange, required, error, help, className } = props;
  const items = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  return (
    <FieldShell id={id} label={label} required={required} error={error} help={help} className={className}>
      <Select
        id={id}
        name={id}
        value={value}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describe(error, help, id)}
        className={cn("h-auto min-h-10 py-2", error && "border-danger")}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{placeholder}</option>
        {items.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </FieldShell>
  );
}

/** Case non pre-cochee (mode d'emploi, section 4). `privacy` : libelle court de la fiche B12. */
export function ConsentField({
  checked,
  onChange,
  error,
  variant = "full",
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
  variant?: "full" | "privacy";
}) {
  const link = "font-medium text-primary underline underline-offset-2";
  return (
    <div className="min-w-0 sm:col-span-2">
      <div className="flex items-start gap-3">
        <input
          id="consent"
          name="consent"
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "consent-error" : undefined}
          className="focus-ring mt-0.5 h-5 w-5 shrink-0 rounded border-border accent-primary"
        />
        <label htmlFor="consent" className="text-sm leading-relaxed text-foreground">
          {variant === "privacy" ? (
            <>
              J&apos;accepte la{" "}
              <Link href="/confidentialite" target="_blank" rel="noopener noreferrer" className={link}>
                Politique de confidentialité
              </Link>
            </>
          ) : (
            <>
              J&apos;accepte les{" "}
              <Link href="/conditions-utilisation" target="_blank" rel="noopener noreferrer" className={link}>
                Conditions d&apos;utilisation
              </Link>{" "}
              et la{" "}
              <Link href="/confidentialite" target="_blank" rel="noopener noreferrer" className={link}>
                Politique de confidentialité
              </Link>
            </>
          )}
        </label>
      </div>
      {error && (
        <p id="consent-error" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Champ piege : invisible et hors tabulation pour un humain, souvent rempli par les robots. */
export function Honeypot({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
      <label htmlFor="website">Ne pas remplir ce champ</label>
      <input
        id="website"
        name="website"
        type="text"
        tabIndex={-1}
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

const NAME_MAX = 80;

/** Texte d'un libelle, sans la mention « (facultatif) », l'asterisque ni les textes d'aide en bloc. */
function labelText(node: Element | null | undefined): string {
  if (!node) return "";
  const copy = node.cloneNode(true) as Element;
  copy.querySelectorAll(".block, [aria-hidden='true'], .sr-only").forEach((child) => child.remove());
  const text = (copy.textContent ?? "")
    .replace(/\s+/g, " ")
    .replace(/\(facultatif\)/gi, "")
    .replace(/[\s*:.]+$/, "")
    .trim();
  if (text.length <= NAME_MAX) return text;
  return `${text.slice(0, NAME_MAX).replace(/\s+\S*$/, "")}…`;
}

/** Nom affiche d'un champ, lu dans la page : `<legend>` pour un groupe de choix, sinon son `<label>`. */
export function fieldName(id: string, root: ParentNode = document): string {
  if (id === "consent" || id.endsWith("-consentement")) return "Consentement";
  const target = root.querySelector(`[id="${id}"]`);
  if (!target) return "";
  if (target.tagName === "FIELDSET" || target.getAttribute("type") === "radio") {
    const legend = labelText((target.closest("fieldset") ?? target).querySelector("legend"));
    if (legend) return legend;
  }
  return labelText(root.querySelector(`label[for="${id}"]`));
}

/** Place le focus sur un champ ; si c'est un bouton radio desactive, sur le premier choix actif du groupe. */
function focusField(id: string, root: ParentNode = document) {
  let target = root.querySelector<HTMLElement>(`[id="${id}"]`);
  if (target?.matches(":disabled")) target = target.closest("fieldset")?.querySelector<HTMLElement>("input:not(:disabled)") ?? null;
  target?.focus();
  target?.scrollIntoView?.({ block: "nearest" });
}

/** Formulaire ou modale du recapitulatif : deux formulaires d'une page peuvent partager un identifiant (« consent »). */
const scopeOf = (node: Element | null): ParentNode => node?.closest("form, [role='dialog']") ?? document;

/** Recapitulatif des erreurs : chaque ligne nomme son champ et y conduit (clic ou Entree). */
export function ErrorSummary({ errors, message }: { errors: FieldErrors; message: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const entries = Object.entries(errors);
  const count = entries.length;
  // Les libelles sont lus apres le rendu ; l'etat n'est remplace que s'ils changent.
  useEffect(() => {
    const root = scopeOf(ref.current);
    const next = Object.fromEntries(Object.keys(errors).map((id) => [id, fieldName(id, root)]));
    setNames((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  }, [errors]);

  if (!message && count === 0) return null;

  function goTo(event: MouseEvent, id: string) {
    event.preventDefault();
    focusField(id, scopeOf(ref.current));
  }

  return (
    <div ref={ref} role="alert" className="flex gap-3 rounded-xl bg-danger/5 p-4 text-sm text-danger sm:col-span-2">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div className="min-w-0">
        <p className="font-medium">{message ?? (count === 1 ? "Un champ est à corriger." : `${count} champs sont à corriger.`)}</p>
        {count > 0 && (
          <ul className="mt-1 list-disc pl-5">
            {entries.map(([field, error]) => {
              const name = names[field];
              return (
                <li key={field} className="break-words">
                  <a href={`#${field}`} onClick={(e) => goTo(e, field)} className="focus-ring rounded underline underline-offset-2">
                    {name && !error.startsWith(name) ? `${name} : ${error}` : error}
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export function SuccessPanel({ title, reference, children }: { title: string; reference?: string | null; children?: ReactNode }) {
  return (
    <div role="status" className="rounded-2xl bg-success/5 p-6 text-center sm:p-8" data-testid="form-success">
      <CheckCircle2 className="mx-auto h-12 w-12 text-success" aria-hidden />
      <h2 className="mt-4 font-display text-xl font-bold text-foreground">{title}</h2>
      {children && <div className="mx-auto mt-3 max-w-prose space-y-3 text-sm leading-relaxed text-muted-foreground">{children}</div>}
      {reference && (
        <p className="mt-4 text-sm text-muted-foreground">
          Référence : <span className="select-all font-mono font-semibold text-foreground">{reference}</span>
        </p>
      )}
    </div>
  );
}

function networkMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.status === 429) return "Trop d'envois depuis votre connexion. Patientez quelques minutes puis réessayez.";
    if (error.status === 400) return "Certaines informations n'ont pas été acceptées. Vérifiez le formulaire puis réessayez.";
    if (error.status === 404) return error.message;
    if (error.status >= 500) return "Le service est momentanément indisponible. Vos réponses sont conservées : réessayez dans un instant.";
    return error.message;
  }
  return "La connexion a échoué. Vos réponses sont conservées : vérifiez votre connexion puis cliquez de nouveau sur le bouton.";
}

/**
 * Un seul POST par envoi (apres le defi anti-robot) ; en cas d'echec, les champs
 * restent remplis et un message invite a reessayer.
 */
export function usePublicSubmit<T>() {
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const inFlight = useRef(false);

  const submit = useCallback(async (path: string, body: Record<string, unknown>): Promise<T | null> => {
    if (inFlight.current) return null;
    inFlight.current = true;
    setSending(true);
    setFailure(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), SUBMIT_TIMEOUT_MS);
    try {
      let altcha: string;
      try {
        altcha = await solveAltcha();
      } catch {
        setFailure("La vérification anti-robot n'a pas abouti. Vérifiez votre connexion puis réessayez.");
        return null;
      }
      const res = await apiClient.post<T>(path, { ...body, altcha }, controller.signal);
      return (res.data ?? null) as T | null;
    } catch (error) {
      setFailure(networkMessage(error));
      return null;
    } finally {
      window.clearTimeout(timer);
      inFlight.current = false;
      setSending(false);
    }
  }, []);

  return { submit, sending, failure, setFailure };
}

/** Deplace le focus sur le premier champ en erreur (lecteurs d'ecran, clavier). */
export function focusFirstError(errors: FieldErrors) {
  const first = Object.keys(errors)[0];
  if (first) focusField(first);
}
