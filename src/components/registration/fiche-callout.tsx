"use client";

import Link from "next/link";
import { ArrowRight, ClipboardList } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FICHE_STATUS_META, useMyFiches } from "@/lib/registration";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

/** Encart « Ma fiche d'enregistrement » des pages de profil : etat de la fiche et lien vers elle. */
export function FicheCallout() {
  const { data, isError, error, refetch } = useMyFiches();
  if (isError && !data && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  const items = (data ?? []).filter((f) => f.href);
  if (items.length === 0) return null;
  return (
    <div className="space-y-3">
      {items.map((item) => {
        const meta = FICHE_STATUS_META[item.status];
        const todo = item.status === "NOT_STARTED" || item.status === "DRAFT" || item.status === "AJOURNEE";
        return (
          <Card key={item.kind} data-testid="fiche-callout">
            <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <ClipboardList className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-medium text-foreground">Ma fiche d&apos;enregistrement</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {item.formCode}
                    {item.reference ? ` · dossier n° ${item.reference}` : ""}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    {item.status === "DRAFT" && <span className="text-xs text-muted-foreground">Complète à {item.progress} %</span>}
                  </div>
                </div>
              </div>
              <Link href={item.href!}>
                <Button variant={todo ? "primary" : "outline"}>
                  {todo ? "Compléter ma fiche d'enregistrement" : "Consulter ma fiche"}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
