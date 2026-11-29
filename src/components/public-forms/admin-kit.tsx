"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

/** Briques communes des pages d'administration des formulaires (permission `contact:manage`). */

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Kinshasa" }).format(new Date(value));
}

const STATUS_TONES: Record<string, "primary" | "warning" | "success" | "muted" | "danger"> = {
  NEW: "primary",
  IN_PROGRESS: "warning",
  CLOSED: "muted",
  PENDING: "warning",
  ACCEPTED: "success",
  REFUSED: "danger",
  CONFIRMED: "success",
  UNSUBSCRIBED: "muted",
};

export function StatusBadge({ status, labels }: { status: string; labels: Record<string, string> }) {
  return <Badge tone={STATUS_TONES[status] ?? "default"}>{labels[status] ?? status}</Badge>;
}

/** Telechargement d'un export CSV : le fichier passe par la session (cookies), jamais par une URL publique. */
export function CsvButton({ path, filename, label = "Exporter en CSV" }: { path: string; filename: string; label?: string }) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    try {
      const { blob } = await apiClient.getBlob(path);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      push({ title: "Export impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button variant="outline" onClick={download} loading={busy}>
      <Download className="h-4 w-4" aria-hidden /> {label}
    </Button>
  );
}

export function AdminHeading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">{title}</h1>
      {children && <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{children}</p>}
    </div>
  );
}

export function query(params: Record<string, string | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  const text = search.toString();
  return text ? `?${text}` : "";
}
