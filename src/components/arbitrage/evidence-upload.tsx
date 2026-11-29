"use client";

import { useRef, useState } from "react";
import { FileText, Loader2, Upload, X } from "lucide-react";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import type { EvidenceRef } from "@/lib/arbitrage";

/**
 * Pieces justificatives d'un critere : envoi via `POST /documents` (meme
 * pipeline chiffre + antivirus que les candidatures), puis rattachement a la
 * note lors de l'enregistrement du brouillon (`evidence: [documentId]`).
 * Une piece encore en cours d'analyse antivirale sera refusee par l'API au
 * rattachement : le message de l'API est affiche tel quel.
 */
export function EvidenceUpload({
  value,
  onChange,
  disabled,
  max = 10,
}: {
  value: EvidenceRef[];
  onChange: (next: EvidenceRef[]) => void;
  disabled?: boolean;
  max?: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const { push } = useToast();

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("confidentiality", "CONFIDENTIAL");
      const res = await apiClient.upload<{ id: string; originalName: string; scanStatus: string }>("/documents", formData);
      if (res.data) onChange([...value, { id: res.data.id, originalName: res.data.originalName, scanStatus: res.data.scanStatus }]);
    } catch (error) {
      push({
        title: "Échec de l'envoi de la pièce",
        description: error instanceof ApiClientError ? error.message : "Réessayez.",
        variant: "error",
      });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="space-y-1.5">
          {value.map((doc) => (
            <li
              key={doc.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted/50 px-3 py-1.5 text-sm"
            >
              <span className="flex min-w-0 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-primary" />
                <span className="truncate">{doc.originalName}</span>
              </span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => onChange(value.filter((d) => d.id !== doc.id))}
                  className="focus-ring rounded p-1 text-muted-foreground hover:text-danger"
                  aria-label={`Retirer ${doc.originalName}`}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!disabled && value.length < max && (
        <>
          <input ref={inputRef} type="file" className="hidden" onChange={handleFile} disabled={uploading} />
          <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => inputRef.current?.click()}>
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {uploading ? "Envoi..." : "Joindre une preuve"}
          </Button>
        </>
      )}
    </div>
  );
}
