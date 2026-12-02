"use client";

import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { STATUT_PROJET_LABELS, STATUT_PROJET_TONES, FRISE, type StatutProjet } from "@/lib/dcl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FieldError, Label } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

/** Lecture d'une route `/dcl/*` (enveloppe `{ data }`). */
export function useDcl<T>(path: string | null, key?: QueryKey) {
  return useQuery({
    queryKey: key ?? ["dcl", path],
    enabled: !!path,
    queryFn: async () => (await apiClient.get<T>(path as string)).data as T,
  });
}

/** Action d'écriture : toast de succès ou d'erreur, puis rafraîchissement des données du module. */
export function useDclAction<TBody = unknown, TResult = unknown>(
  method: "post" | "put" | "patch",
  path: string | ((body: TBody) => string),
  success = "Enregistré.",
) {
  const qc = useQueryClient();
  const { push } = useToast();
  return useMutation({
    mutationFn: async (body: TBody) => {
      const url = typeof path === "function" ? path(body) : path;
      return (await apiClient[method]<TResult>(url, body)).data as TResult;
    },
    onSuccess: () => {
      push({ title: success, variant: "success" });
      void qc.invalidateQueries({ queryKey: ["dcl"] });
    },
    onError: (error) => push({ title: errorMessage(error), variant: "error" }),
  });
}

export function Field({ label, htmlFor, children, hint, error, className }: { label: string; htmlFor?: string; children: ReactNode; hint?: ReactNode; error?: string; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      <FieldError id={htmlFor ? `${htmlFor}-error` : undefined} message={error} />
    </div>
  );
}

export function Block({ title, description, children, className, action }: { title: string; description?: ReactNode; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <CardTitle className="text-base">{title}</CardTitle>
          {description && <CardDescription className="mt-1">{description}</CardDescription>}
        </div>
        {action}
      </CardHeader>
      <CardContent className="space-y-3 text-sm">{children}</CardContent>
    </Card>
  );
}

export function PageTitle({ title, lead }: { title: string; lead?: ReactNode }) {
  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">{title}</h1>
      {lead && <p className="mt-1 text-sm text-muted-foreground">{lead}</p>}
    </div>
  );
}

export function StatutBadge({ statut }: { statut: StatutProjet }) {
  return <Badge tone={STATUT_PROJET_TONES[statut] ?? "default"}>{STATUT_PROJET_LABELS[statut] ?? statut}</Badge>;
}

export function Loading({ className }: { className?: string }) {
  return <Skeleton className={cn("h-32", className)} />;
}

export function ErrorNote({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (!error) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-danger/10 p-3 text-sm text-danger">
      <p className="min-w-0">{errorMessage(error)}</p>
      {onRetry && (
        <Button type="button" size="sm" variant="outline" onClick={onRetry}>
          Réessayer
        </Button>
      )}
    </div>
  );
}

/** Chargement et erreur (avec « Réessayer ») d'une lecture ; les états vides restent à la charge du contenu. */
export function QueryBlock<T>({
  query,
  children,
}: {
  query: { isLoading: boolean; error: unknown; data: T | undefined; refetch: () => unknown };
  children: (data: T) => ReactNode;
}) {
  if (query.isLoading) return <Loading />;
  if (query.error || query.data === undefined) return <ErrorNote error={query.error ?? new Error("Aucune donnée reçue.")} onRetry={() => void query.refetch()} />;
  return <>{children(query.data)}</>;
}

export function GratuiteBanner({ text }: { text: string }) {
  return <p className="rounded-xl bg-accent-50 p-4 text-sm font-medium text-foreground">{text}</p>;
}

/**
 * Frise des statuts du projet (soumis → étude → … → mature). Avec l'historique des statuts, une étape antérieure
 * n'est marquée franchie que si le projet y est réellement passé : un projet validé directement après l'étude
 * affiche « Structuration » comme non requise, jamais comme faite.
 */
export function Frise({ statut, historique }: { statut: StatutProjet; historique?: { de: string; vers: StatutProjet }[] }) {
  const current = FRISE.findIndex((step) => step.statuts.includes(statut));
  const visited = historique ? new Set<string>(historique.flatMap((h) => [h.de, h.vers]).filter(Boolean)) : null;
  return (
    <ol className="flex flex-wrap gap-2" aria-label="Frise des statuts">
      {FRISE.map((step, i) => {
        const state = i === current ? "current" : i > current ? "todo" : !visited || step.statuts.some((st) => visited.has(st)) ? "done" : "skipped";
        return (
          <li
            key={step.label}
            data-state={state}
            aria-current={state === "current" ? "step" : undefined}
            title={state === "skipped" ? "Étape non requise pour ce projet" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-xs",
              state === "done" && "border-success/40 bg-success/10 text-success",
              state === "current" && "border-primary bg-primary text-primary-foreground",
              state === "todo" && "border-border text-muted-foreground",
              state === "skipped" && "border-dashed border-border text-muted-foreground line-through",
            )}
          >
            {step.label}
            {state === "skipped" && <span className="sr-only"> (étape non requise)</span>}
          </li>
        );
      })}
    </ol>
  );
}

export function KeyValue({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[max-content_1fr]">
      {items.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="min-w-0 font-medium text-foreground">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SimpleTable({ headers, rows, empty = "Aucun élément." }: { headers: string[]; rows: ReactNode[][]; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
            {headers.map((h) => (
              <th key={h} scope="col" className="px-2 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row, i) => (
            <tr key={i} className="align-top">
              {row.map((cell, j) => (
                <td key={j} className="px-2 py-2">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const checkboxClass = "mt-1 h-4 w-4 shrink-0 accent-primary";
