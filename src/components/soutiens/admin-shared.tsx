"use client";

import { useState, type ReactNode } from "react";
import { Download, Mail, Upload } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import type { Option } from "@/lib/soutiens";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldError, HelpText, Label, Select, Textarea } from "@/components/ui/form-fields";
import { FormModal } from "@/components/admin/motif-modal";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/components/public-forms/admin-kit";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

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
  const [dialog, setDialog] = useState<"request" | "upload" | null>(null);
  const [category, setCategory] = useState(pieces[0]?.value ?? "");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | undefined>();
  const [fileError, setFileError] = useState<string | undefined>();
  const labels = Object.fromEntries(pieces.map((p) => [p.value, p.label]));
  const lastRequest = requestedAt
    ? `Dernière demande : ${formatDateTime(requestedAt)} (une nouvelle demande remplace le lien précédent).`
    : "Aucune demande envoyée.";

  async function open(documentId: string) {
    try {
      const res = await apiClient.post<{ url: string }>(`/documents/${documentId}/download-link`);
      window.open(res.data!.url, "_blank", "noopener");
    } catch (error) {
      push({ variant: "error", title: "Téléchargement impossible", description: errorMessage(error) });
    }
  }

  async function request() {
    try {
      await apiClient.post(`${basePath}/demande-pieces`, { message: note.trim() });
      push(
        COURRIEL_BRANCHE
          ? { variant: "success", title: "Lien de dépôt envoyé au déposant" }
          : { variant: "success", title: "Demande de pièces enregistrée", description: "L'envoi de courriels n'est pas encore actif : le déposant ne reçoit pas le lien de dépôt." },
      );
      setNote("");
      setDialog(null);
      onChanged();
    } catch (error) {
      push({ variant: "error", title: "Envoi impossible", description: errorMessage(error) });
    }
  }

  async function upload() {
    if (!file) {
      setFileError("Choisissez le fichier à ajouter.");
      return;
    }
    const form = new FormData();
    form.append("categorie", category);
    form.append("file", file);
    try {
      await apiClient.upload(`${basePath}/pieces`, form);
      push({ variant: "success", title: "Pièce ajoutée" });
      setDialog(null);
      onChanged();
    } catch (error) {
      push({ variant: "error", title: "Ajout impossible", description: errorMessage(error) });
    }
  }

  function openUpload() {
    setFile(undefined);
    setFileError(undefined);
    setDialog("upload");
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
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">{lastRequest}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setDialog("request")}>
              <Mail className="h-4 w-4" aria-hidden /> Demander les pièces au déposant
            </Button>
            <Button size="sm" variant="outline" onClick={openUpload}>
              <Upload className="h-4 w-4" aria-hidden /> Ajouter une pièce reçue
            </Button>
          </div>
          <FormModal
            open={dialog === "request"}
            onClose={() => setDialog(null)}
            title="Demander les pièces au déposant"
            description={COURRIEL_BRANCHE ? "Un lien de dépôt est envoyé au déposant." : "L'envoi de courriels n'est pas encore actif : le déposant ne recevra pas le lien de dépôt."}
            submitLabel={COURRIEL_BRANCHE ? "Envoyer la demande" : "Enregistrer la demande"}
            onSubmit={request}
          >
            <Label htmlFor={`${basePath}-note`}>Précision jointe à la demande (facultatif)</Label>
            <Textarea id={`${basePath}-note`} rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            <HelpText>{lastRequest}</HelpText>
          </FormModal>
          <FormModal
            open={dialog === "upload"}
            onClose={() => setDialog(null)}
            title="Ajouter une pièce reçue par un autre canal"
            submitLabel="Ajouter la pièce"
            onSubmit={upload}
          >
            <div className="space-y-4">
              <ChoiceSelect id={`${basePath}-cat`} label="Catégorie de la pièce" options={pieces} value={category} onChange={setCategory} allowEmpty={false} />
              <div className="min-w-0">
                <Label htmlFor={`${basePath}-file`}>Fichier</Label>
                <input
                  id={`${basePath}-file`}
                  type="file"
                  className="block w-full min-w-0 text-sm"
                  aria-invalid={fileError ? true : undefined}
                  onChange={(e) => {
                    setFile(e.target.files?.[0]);
                    setFileError(undefined);
                  }}
                />
                <FieldError message={fileError} />
              </div>
            </div>
          </FormModal>
        </div>
      )}
    </div>
  );
}
