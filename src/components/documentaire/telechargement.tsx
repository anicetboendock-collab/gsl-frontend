"use client";

import { useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { apiPathFromHref, describeDownloadFailure, fileNameFromDisposition, type DownloadProblem } from "@/lib/documents-ui";
import { cn } from "@/lib/cn";

const baseCls =
  "focus-ring inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-foreground hover:bg-surface-muted disabled:opacity-60";

/**
 * Téléchargement d'un fichier protégé : appel existant de l'API (GET, cookies de session), lu en mémoire puis proposé
 * au navigateur. Si l'accès a expiré, un message clair et un bouton « Redemander le lien » relancent la même requête.
 * Un lien qui n'est pas de l'API (`/api/v1/...`) reste un lien de téléchargement ordinaire.
 */
export function TelechargementProtege({
  href,
  label,
  fallbackName,
  ariaLabel,
  className,
  icon,
}: {
  href: string;
  label: string;
  fallbackName: string;
  ariaLabel?: string;
  className?: string;
  icon?: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<DownloadProblem | null>(null);
  const path = apiPathFromHref(href);
  const iconNode = icon ?? <Download className="h-4 w-4" aria-hidden />;

  if (!path) {
    return (
      <a href={href} download className={cn(baseCls, className)} aria-label={ariaLabel}>
        {iconNode} {label}
      </a>
    );
  }

  async function run() {
    setBusy(true);
    setProblem(null);
    try {
      const { blob, headers } = await apiClient.getBlob(path!);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileNameFromDisposition(headers.get("content-disposition"), fallbackName);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (error) {
      setProblem(error instanceof ApiClientError ? describeDownloadFailure(error.status, error.code) : describeDownloadFailure(null));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <button type="button" onClick={() => void run()} disabled={busy} aria-label={ariaLabel} aria-busy={busy} className={cn(baseCls, className)}>
        {iconNode} {busy ? "Préparation…" : label}
      </button>
      {problem && (
        <div role="alert" className="max-w-sm text-xs text-danger" data-testid="download-problem">
          <p>{problem.message}</p>
          {problem.canRetry && (
            <button type="button" onClick={() => void run()} disabled={busy} className="focus-ring mt-1 inline-flex items-center gap-1 font-medium text-primary-700 hover:underline">
              <RefreshCw className="h-3 w-3" aria-hidden /> Redemander le lien
            </button>
          )}
        </div>
      )}
    </div>
  );
}
