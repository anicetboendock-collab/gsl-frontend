"use client";

import type { ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import { Label, FieldError, HelpText } from "@/components/ui/form-fields";
import type { KyuIssue } from "@/lib/kyu/types";

/** Points a completer renvoyes par le serveur pour une etape (memes messages qu'a la soumission). */
export function IssueList({ issues, title = "À compléter" }: { issues: KyuIssue[]; title?: string }) {
  if (!issues.length) return null;
  return (
    <div className="rounded-xl bg-warning/10 p-4 text-sm" data-testid="step-issues">
      <p className="flex items-center gap-2 font-medium text-foreground">
        <AlertCircle className="h-4 w-4 text-warning" /> {title}
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
        {issues.map((i, idx) => (
          <li key={`${i.field}-${idx}`}>{i.message}</li>
        ))}
      </ul>
    </div>
  );
}

export function Field({
  id,
  label,
  error,
  help,
  required,
  children,
  className,
}: {
  id: string;
  label: string;
  error?: string;
  help?: ReactNode;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label htmlFor={id}>
        {label}
        {required && <span className="text-danger"> *</span>}
      </Label>
      {children}
      <FieldError message={error} />
      {help && <HelpText>{help}</HelpText>}
    </div>
  );
}

export function StepIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div>
      <h2 className="font-display text-xl font-bold text-foreground">{title}</h2>
      {children && <div className="mt-1 text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

export function ReadRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-1 py-1.5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:gap-4">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-foreground">{value || "-"}</dd>
    </div>
  );
}
