"use client";

import { useRef, useState, type ReactNode } from "react";
import { Download, Mail, Upload } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import type { Option } from "@/lib/soutiens";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/components/public-forms/admin-kit";

/** Briques communes des pages /admin/contributeurs-sante et /admin/partenaires-sponsors (`soutiens:manage`). */

export interface Attachment {
  id: string;
  category: string;
  documentId: string;
  originalName: string;
  sizeBytes: number;
  scanStatus: string;
  channel: string;
  createdAt: string;
}

const ADMISSIBILITY_TONES: Record<string, "success" | "warning" | "danger" | "primary"> = {
  RECEVABLE: "success",
  AJOURNEE: "warning",
  REJETEE: "danger",
};

export function AdmissibilityBadge({ value, labels }: { value: string; labels: Record<string, string> }) {
  return <Badge tone={ADMISSIBILITY_TONES[value] ?? "primary"}>{value ? labels[value] ?? value : "En attente d'examen"}</Badge>;
}

export function DetailList({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[16rem_minmax(0,1fr)]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 whitespace-pre-line break-words text-foreground">{value === "" || value == null ? "-" : value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ChoiceSelect({
  id,
  label,
  options,
  value,
  onChange,
  allowEmpty = true,
}: {
  id: string;
  label: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  allowEmpty?: boolean;
}) {
  return (
    <div className="min-w-0">
      <Label htmlFor={id}>{label}</Label>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="h-auto min-h-10 py-2">
        {allowEmpty && <option value="">-</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

export function NotesField({ id, label, value, onChange, max = 3000 }: { id: string; label: string; value: string; onChange: (v: string) => void; max?: number }) {
  return (
    <div className="min-w-0 sm:col-span-2">
      <Label htmlFor={id}>{label}</Label>
      <Textarea id={id} maxLength={max} rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

const SCAN_LABELS: Record<string, string> = {
  PENDING: "analyse antivirale en cours",
  CLEAN: "saine",
  NOT_SCANNED: "non analysée (antivirus désactivé)",
  INFECTED: "bloquée par l'antivirus",
  SCAN_ERROR: "erreur d'analyse",
};

/** Pieces jointes : telechargement par lien signe de 15 min, demande au deposant, ajout par l'administration. */
export function PiecesPanel({
  basePath,
  attachments,
  pieces,
  requestedAt,
  locked,
  onChanged,
}: {
  basePath: string;
  attachments: Attachment[];
  pieces: Option[];
  requestedAt: string | null;
  locked: boolean;
  onChanged: () => void;
}) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  const [category, setCategory] = useState(pieces[0]?.value ?? "");
  const [note, setNote] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const labels = Object.fromEntries(pieces.map((p) => [p.value, p.label]));

  async function open(documentId: string) {
    try {
      const res = await apiClient.post<{ url: string }>(`/documents/${documentId}/download-link`);
      window.open(res.data!.url, "_blank", "noopener");
    } catch (error) {
      push({ variant: "error", title: "Téléchargement impossible", description: errorMessage(error) });
    }
  }

  async function request() {
    setBusy(true);
    try {
      await apiClient.post(`${basePath}/demande-pieces`, { message: note.trim() });
      push({ variant: "success", title: "Lien de dépôt envoyé au déposant" });
      setNote("");
      onChanged();
    } catch (error) {
      push({ variant: "error", title: "Envoi impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    const form = new FormData();
    form.append("categorie", category);
    form.append("file", file);
    setBusy(true);
    try {
      await apiClient.upload(`${basePath}/pieces`, form);
      push({ variant: "success", title: "Pièce ajoutée" });
      onChanged();
    } catch (error) {
      push({ variant: "error", title: "Ajout impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-foreground">Pièces jointes</h3>
      {attachments.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune pièce.</p>
      ) : (
        <ul className="space-y-2">
          {attachments.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">{labels[a.category] ?? a.category}</span>
              <span className="break-all text-muted-foreground">
                {a.originalName} · {SCAN_LABELS[a.scanStatus] ?? a.scanStatus} · {formatDateTime(a.createdAt)}
              </span>
              <Button size="sm" variant="outline" onClick={() => open(a.documentId)}>
                <Download className="h-4 w-4" aria-hidden /> Ouvrir
              </Button>
            </li>
          ))}
        </ul>
      )}
      {!locked && (
        <div className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-2">
          <div className="min-w-0 sm:col-span-2">
            <Label htmlFor={`${basePath}-note`}>Précision jointe à la demande (facultatif)</Label>
            <Textarea id={`${basePath}-note`} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            <p className="mt-1 text-xs text-muted-foreground">
              {requestedAt ? `Dernière demande : ${formatDateTime(requestedAt)} (une nouvelle demande remplace le lien précédent).` : "Aucune demande envoyée."}
            </p>
          </div>
          <div className="sm:col-span-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={request}>
              <Mail className="h-4 w-4" aria-hidden /> Demander les pièces au déposant
            </Button>
          </div>
          <ChoiceSelect id={`${basePath}-cat`} label="Ajouter une pièce reçue par un autre canal" options={pieces} value={category} onChange={setCategory} allowEmpty={false} />
          <div className="flex min-w-0 items-end">
            <label className="sr-only" htmlFor={`${basePath}-file`}>
              Fichier
            </label>
            <input
              ref={fileRef}
              id={`${basePath}-file`}
              type="file"
              disabled={busy}
              className="block w-full min-w-0 text-sm"
              onChange={(e) => void upload(e.target.files?.[0])}
            />
            <Upload className="ml-2 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </div>
        </div>
      )}
    </div>
  );
}
