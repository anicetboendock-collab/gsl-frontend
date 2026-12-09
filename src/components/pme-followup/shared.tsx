"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { AlertTriangle, CalendarClock, Download, FileUp, Moon } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import { ALERT_LABELS, CLASS_LABELS, CLASS_TONES, apiPath, type AlertKind, type PmeAlert, type PmeFile } from "@/lib/pme-followup";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

/** Téléverse un fichier (vérification du type réel, chiffrement, antivirus) et renvoie l'identifiant de la pièce. */
export async function uploadFile(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  form.append("confidentiality", "CONFIDENTIAL");
  return (await apiClient.upload<{ id: string }>("/documents", form)).data!.id;
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Indicateur chiffré (tuile). */
export function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  tone = "primary",
}: {
  icon: typeof AlertTriangle;
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "primary" | "danger" | "accent" | "warning" | "success";
}) {
  const toneCls = {
    primary: "border border-[var(--dash-soft-border)] bg-[var(--dash-soft)] text-[var(--dash-soft-fg)]",
    danger: "border border-danger/25 bg-danger/10 text-danger",
    accent: "border border-accent-200 bg-accent-100 text-accent-foreground",
    warning: "border border-warning/25 bg-warning/10 text-warning",
    success: "border border-success/25 bg-success/10 text-success",
  }[tone];
  return (
    <Card className="dash-card-accent h-full">
      <CardContent className="flex h-full items-center gap-4 p-5">
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${toneCls}`}>
          <Icon className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0">
          <p className="font-display text-2xl font-bold tabular-nums text-foreground">{value}</p>
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

export function ClassBadge({ value }: { value: string | null | undefined }) {
  if (!value) return <Badge tone="muted">Sans diagnostic</Badge>;
  return (
    <Badge tone={CLASS_TONES[value] ?? "default"} title={CLASS_LABELS[value]}>
      Classe {value === "DISQUALIFIE" ? "disqualifiée" : value}
    </Badge>
  );
}

const ALERT_ICONS: Record<AlertKind, typeof AlertTriangle> = {
  ATTESTATION_A_RENOUVELER: CalendarClock,
  PME_INACTIVE: Moon,
  PLAN_EN_RETARD: AlertTriangle,
};

export function AlertBadges({ alerts }: { alerts: PmeAlert[] }) {
  if (!alerts.length) return <span className="text-xs text-muted-foreground">Aucune</span>;
  return (
    <span className="inline-flex flex-wrap justify-end gap-1 sm:justify-start">
      {alerts.map((alert) => {
        const Icon = ALERT_ICONS[alert.kind];
        return (
          <Badge key={alert.kind} tone={alert.kind === "PME_INACTIVE" ? "muted" : "warning"} title={alert.message}>
            <Icon className="h-3 w-3" aria-hidden />
            {ALERT_LABELS[alert.kind]}
          </Badge>
        );
      })}
    </span>
  );
}

/** Téléchargement d'une pièce par la session (cookies), jamais par une URL directe : la lecture est journalisée. */
export function FileLink({ file }: { file: PmeFile | null | undefined }) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  if (!file) return <span className="text-muted-foreground">-</span>;
  async function download() {
    if (!file) return;
    setBusy(true);
    try {
      const { blob } = await apiClient.getBlob(apiPath(file.href));
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      push({ variant: "error", title: "Téléchargement impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      onClick={download}
      disabled={busy}
      className="focus-ring inline-flex min-w-0 max-w-full items-center gap-1 rounded text-left text-sm font-medium text-primary-700 hover:underline disabled:opacity-60"
    >
      <Download className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 truncate">{file.fileName}</span>
    </button>
  );
}

/** Champ fichier : la pièce est téléversée dès sa sélection ; `onUploaded` reçoit son identifiant. */
export function FilePicker({
  label,
  onUploaded,
  required = false,
}: {
  label: string;
  onUploaded: (id: string | null, name?: string) => void;
  required?: boolean;
}) {
  const id = useId();
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState<string | null>(null);
  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) {
      setName(null);
      onUploaded(null);
      return;
    }
    setBusy(true);
    try {
      const documentId = await uploadFile(file);
      setName(file.name);
      onUploaded(documentId, file.name);
    } catch (error) {
      push({ variant: "error", title: "Téléversement impossible", description: errorMessage(error) });
      e.target.value = "";
      onUploaded(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="min-w-0">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="file" accept="application/pdf,image/png,image/jpeg" onChange={onChange} disabled={busy} required={required} />
      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground" aria-live="polite">
        <FileUp className="h-3 w-3" aria-hidden />
        {busy ? "Téléversement et analyse en cours…" : name ? `Pièce prête : ${name}` : "PDF, PNG ou JPEG."}
      </p>
    </div>
  );
}

/** Évènement émis par `useAction` après un succès : la modale ouverte (`ModalSection`) se ferme. */
const ACTION_DONE_EVENT = "gcl:pme-action-done";

/**
 * Formulaire ouvert en modale (règle du projet) depuis un bouton. La modale se ferme toute seule quand une
 * action (`useAction`) réussit ; Annuler / Échap la ferment aussi.
 */
export function ModalSection({
  summary,
  title,
  description,
  variant = "outline",
  size = "md",
  children,
}: {
  summary: string;
  title?: string;
  description?: string;
  variant?: "outline" | "primary" | "accent" | "ghost";
  size?: "sm" | "md" | "lg";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener(ACTION_DONE_EVENT, close);
    return () => window.removeEventListener(ACTION_DONE_EVENT, close);
  }, [open]);
  return (
    <>
      <Button type="button" size="sm" variant={variant} onClick={() => setOpen(true)}>
        {summary}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={title ?? summary} description={description} size={size}>
        {children}
      </Modal>
    </>
  );
}

/** Bouton qui exécute une action de l'API et notifie le résultat. */
export function useAction<T>(onDone: (data: T) => void) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  async function run(call: () => Promise<{ data?: T }>, success: string, description?: string) {
    setBusy(true);
    try {
      const res = await call();
      push({ variant: "success", title: success, description });
      onDone(res.data as T);
      if (typeof window !== "undefined") window.dispatchEvent(new Event(ACTION_DONE_EVENT));
      return true;
    } catch (error) {
      push({ variant: "error", title: "Action impossible", description: errorMessage(error) });
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}

export function DateText({ value }: { value: string | null | undefined }) {
  return <>{formatDate(value)}</>;
}

export function SubmitRow({ busy, disabled, children }: { busy: boolean; disabled?: boolean; children: ReactNode }) {
  return (
    <div className="flex justify-end">
      <Button type="submit" size="sm" loading={busy} disabled={disabled}>
        {children}
      </Button>
    </div>
  );
}
