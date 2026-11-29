"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { FileSignature, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { TECHNOLOGY_STATUS_LABELS } from "@/lib/technologies";

export const HOLDER_BASE = "/detenteur";

export function TechnologyStatusBadge({ status }: { status: string }) {
  const meta = TECHNOLOGY_STATUS_LABELS[status] ?? { label: status, tone: "default" as const };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

/** Affiche a la place d'une page tant que l'accord de confidentialite en vigueur n'est pas signe. */
export function NdaRequired() {
  return (
    <Card data-testid="nda-required">
      <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-start">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
          <Lock className="h-5 w-5" />
        </span>
        <div className="min-w-0 space-y-2">
          <h2 className="font-display text-lg font-semibold text-foreground">Accord de confidentialité à signer</h2>
          <p className="text-sm text-muted-foreground">
            Les informations techniques que vous nous confiez sont protégées par un accord de confidentialité, signé avant
            tout échange détaillé. Signez-le pour présenter votre technologie.
          </p>
          <Link href={`${HOLDER_BASE}/accord-confidentialite`}>
            <Button className="mt-2">
              <FileSignature className="h-4 w-4" />
              Lire et signer l&apos;accord
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export function ReadOnlyField({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === "") return null;
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground">{children}</dd>
    </div>
  );
}

export function PageHeading({ title, description, aside }: { title: string; description?: string; aside?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold text-foreground">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {aside}
    </div>
  );
}
