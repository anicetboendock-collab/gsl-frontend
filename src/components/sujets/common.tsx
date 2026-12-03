"use client";

import type { ReactNode } from "react";
import { XCircle } from "lucide-react";
import { errorMessage } from "@/lib/api-client";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useSujetsReferentiels } from "@/components/sujets/use-sujets";
import { LoadError } from "@/components/admin-programme/kit";

/** Contenu affiché seulement si le module est ouvert (drapeau SUJETS_ENABLED), sinon un message calme. */
export function SujetsGate({ children }: { children: ReactNode }) {
  const { data, isLoading, isError, error, refetch } = useSujetsReferentiels();
  if (isLoading) return <Skeleton className="h-40 w-full" />;
  // Une panne n'est pas un module fermé (404, traduit en `null` par la lecture).
  if (isError && data === undefined) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!data) {
    return (
      <EmptyState
        title="Module des sujets : pas encore ouvert"
        description="Le catalogue des sujets et la validation en ligne ouvriront prochainement. Aucune action n'est attendue de votre part pour l'instant."
      />
    );
  }
  return <>{children}</>;
}

/** Erreur d'une action ou d'une lecture ; `onRetry` (lectures) ajoute « Réessayer ». */
export function ErrorNote({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-start gap-2 rounded-lg bg-danger/5 p-3 text-sm text-danger">
      <XCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1">{errorMessage(error)}</span>
      {onRetry && (
        <button type="button" className="focus-ring rounded font-medium underline underline-offset-2" onClick={onRetry}>
          Réessayer
        </button>
      )}
    </div>
  );
}

export function Fieldset({ legend, children, note }: { legend: string; children: ReactNode; note?: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-4 rounded-lg border border-border bg-surface p-4 sm:p-6">
      <legend className="px-1 font-display text-base font-semibold">{legend}</legend>
      {note}
      {children}
    </fieldset>
  );
}

export function Radio({
  name,
  options,
  value,
  onChange,
  required,
}: {
  name: string;
  options: Record<string, string>;
  value: string | undefined;
  onChange: (v: string) => void;
  required?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-5">
      {Object.entries(options).map(([k, label]) => (
        <label key={k} className="inline-flex min-h-[2.25rem] items-center gap-2 text-sm">
          <input type="radio" name={name} value={k} checked={value === k} onChange={() => onChange(k)} required={required} className="h-4 w-4" />
          {label}
        </label>
      ))}
    </div>
  );
}

export function Checks({ options, value, onChange }: { options: Record<string, string>; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {Object.entries(options).map(([k, label]) => (
        <label key={k} className="inline-flex min-h-[2.25rem] items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4"
            checked={value.includes(k)}
            onChange={(e) => onChange(e.target.checked ? [...value, k] : value.filter((x) => x !== k))}
          />
          {label}
        </label>
      ))}
    </div>
  );
}
