"use client";

import { useQuery } from "@tanstack/react-query";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { ProgrammeBudget } from "@/components/dashboard/programme-budget";
import type { ReactNode } from "react";
import { apiClient } from "@/lib/api-client";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { LoadError } from "@/components/admin-programme/kit";

export interface ProgrammeDocument {
  code: string;
  title: string;
  description: string | null;
  version: string | null;
  available: boolean;
  /** Téléchargement protégé par la bibliothèque (session requise, rôle contrôlé par l'API). */
  href: string | null;
  fileName: string | null;
  sizeBytes: number | null;
  updatedAt: string | null;
}

function size(bytes: number | null): string {
  if (!bytes) return "";
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`
    : `${Math.round(bytes / 1024)} Ko`;
}

/**
 * Rubrique réservée d'un tableau de bord (« Documents du Programme » des bailleurs, Économiste en chef du projet) :
 * fichiers servis chiffrés par la bibliothèque protégée, jamais depuis /public.
 */
function fileKind(fileName: string | null): {
  label: string;
  spreadsheet: boolean;
} {
  const ext = fileName?.split(".").pop()?.toLowerCase();
  if (ext === "pdf") return { label: "PDF", spreadsheet: false };
  if (ext === "docx") return { label: "Word (.docx)", spreadsheet: false };
  return { label: "Excel (.xlsx)", spreadsheet: true };
}

export function ProgrammeDocumentsPage({
  title,
  intro,
  endpoint,
  budget = false,
}: {
  title: string;
  intro: ReactNode;
  endpoint: string;
  /** Note GCL-SITE-2026-11-TRA : budget prévisionnel du Programme (comptes validés seulement, servi par l'API). */
  budget?: boolean;
}) {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["rubrique", endpoint],
    queryFn: async () =>
      (await apiClient.get<ProgrammeDocument[]>(endpoint)).data ?? [],
  });
  return (
    <div className="space-y-6">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold tracking-tight">
          {title}
        </h1>
        <div className="mt-1 max-w-3xl text-sm text-muted-foreground">
          {intro}
        </div>
      </div>
      {budget && <ProgrammeBudget />}
      {isError && !data ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Skeleton className="h-28 w-full" />
      ) : (
        <ul className="space-y-4">
          {(data ?? []).map((doc) => {
            const kind = fileKind(doc.fileName);
            const Icon = kind.spreadsheet ? FileSpreadsheet : FileText;
            return (
              <li key={doc.code}>
                <Card>
                  <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 gap-3">
                      <Icon
                        className="mt-0.5 h-6 w-6 shrink-0 text-primary"
                        aria-hidden
                      />
                      <div className="min-w-0">
                        <h2 className="font-semibold text-foreground [overflow-wrap:anywhere]">
                          {doc.title}
                        </h2>
                        {doc.description && (
                          <p className="mt-1 text-sm text-muted-foreground">
                            {doc.description}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                          {[
                            doc.fileName,
                            doc.version,
                            kind.label,
                            size(doc.sizeBytes),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                    </div>
                    {doc.available && doc.href ? (
                      <a
                        href={doc.href}
                        download
                        className="focus-ring inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-700"
                        aria-label={`Télécharger : ${doc.title}`}
                      >
                        <Download className="h-4 w-4" aria-hidden />
                        Télécharger
                      </a>
                    ) : (
                      <span className="text-sm text-muted-foreground">
                        Bientôt disponible
                      </span>
                    )}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
