"use client";

import { useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Trash2, Upload } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { fileTypeLabel, formatFileSize } from "@/lib/file-format";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HelpText, Input, Label, Select } from "@/components/ui/form-fields";

export interface AdminGuichetResource {
  id: string;
  title: string;
  /** `TDR` : termes de reference officiels (bouton « Telecharger le TDR » du site public). */
  kind?: "TDR" | "OTHER";
  createdAt: string;
  downloadUrl: string | null;
  document: { id: string; originalName: string; mimeType: string; sizeBytes: number; confidentiality: string } | null;
}

const ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.png,.jpg,.jpeg";

function availability(resource: AdminGuichetResource): { label: string; tone: "success" | "warning" | "muted" } {
  if (resource.downloadUrl) return { label: "Téléchargeable par le public", tone: "success" };
  if (resource.document?.confidentiality === "PUBLIC") return { label: "Analyse antivirale en cours", tone: "warning" };
  return { label: "Non public", tone: "muted" };
}

/**
 * « Ressources telechargeables » d'un guichet (guichet:manage) : le fichier est televerse en PUBLIC
 * par POST /documents, puis rattache au guichet par POST /guichets/{id}/resources. Le retrait
 * (DELETE /guichets/{id}/ressources/{resourceId}) conserve le document pour la tracabilite.
 */
export function GuichetResourcesAdmin({
  guichetId,
  resources,
  queryKey,
}: {
  guichetId: string;
  resources: AdminGuichetResource[];
  queryKey: readonly unknown[];
}) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"TDR" | "OTHER">("OTHER");
  const [file, setFile] = useState<File | null>(null);
  const [kindChangingId, setKindChangingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const titleError = title.trim().length > 0 && title.trim().length < 3 ? "3 caractères minimum." : undefined;

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    if (!file || title.trim().length < 3) return;
    setAdding(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("confidentiality", "PUBLIC");
      const uploaded = await apiClient.upload<{ id: string }>("/documents", formData);
      if (!uploaded.data) throw new Error("Téléversement impossible.");
      await apiClient.post(`/guichets/${guichetId}/resources`, { title: title.trim(), documentId: uploaded.data.id, kind });
      push({
        title: "Ressource ajoutée",
        description: "Elle devient téléchargeable sur la page publique du guichet après l'analyse antivirale.",
        variant: "success",
      });
      setTitle("");
      setKind("OTHER");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      await queryClient.invalidateQueries({ queryKey });
    } catch (error) {
      push({ title: "Ajout impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setAdding(false);
    }
  }

  /** Marque (ou demarque) la ressource comme TDR officiel du guichet (PATCH, journal d'audit). */
  async function handleKind(resource: AdminGuichetResource) {
    const next = resource.kind === "TDR" ? "OTHER" : "TDR";
    setKindChangingId(resource.id);
    try {
      await apiClient.patch(`/guichets/${guichetId}/ressources/${resource.id}`, { kind: next });
      push({
        title: next === "TDR" ? "Ressource marquée comme TDR" : "Statut TDR retiré",
        description:
          next === "TDR"
            ? "Le bouton « Télécharger le TDR » apparaît sur le site public dès que le document est disponible."
            : undefined,
        variant: "success",
      });
      await queryClient.invalidateQueries({ queryKey });
    } catch (error) {
      push({ title: "Modification impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setKindChangingId(null);
    }
  }

  async function handleRemove(resourceId: string) {
    setRemovingId(resourceId);
    try {
      await apiClient.delete(`/guichets/${guichetId}/ressources/${resourceId}`);
      push({ title: "Ressource retirée", variant: "success" });
      setConfirmId(null);
      await queryClient.invalidateQueries({ queryKey });
    } catch (error) {
      push({ title: "Retrait impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <Card data-testid="guichet-resources-admin">
      <CardHeader>
        <CardTitle>Ressources téléchargeables</CardTitle>
        <CardDescription>
          Termes de référence, guides et modèles proposés au public sur la page du guichet. Chaque fichier est publié
          en confidentialité « publique » : n&apos;y déposez aucun document interne.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {resources.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune ressource pour ce guichet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {resources.map((resource) => {
              const state = availability(resource);
              const details = resource.document
                ? [fileTypeLabel(resource.document.mimeType), formatFileSize(resource.document.sizeBytes)]
                    .filter(Boolean)
                    .join(" · ")
                : "Aucun fichier";
              return (
                <li key={resource.id} className="flex min-w-0 flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <FileText className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium text-foreground">{resource.title}</p>
                      <p className="text-xs text-muted-foreground">{details}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {resource.kind === "TDR" && <Badge tone="primary">TDR</Badge>}
                        <Badge tone={state.tone}>{state.label}</Badge>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {resource.downloadUrl && (
                      <a
                        href={resource.downloadUrl}
                        download
                        className="focus-ring inline-flex items-center gap-1 rounded px-2 py-1 text-sm font-medium text-primary hover:underline"
                      >
                        <Download className="h-4 w-4" />
                        Télécharger
                      </a>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={kindChangingId === resource.id}
                      onClick={() => handleKind(resource)}
                      aria-label={
                        resource.kind === "TDR"
                          ? `Retirer le statut TDR de ${resource.title}`
                          : `Marquer ${resource.title} comme TDR du guichet`
                      }
                    >
                      {resource.kind === "TDR" ? "Retirer le statut TDR" : "Marquer comme TDR"}
                    </Button>
                    {confirmId === resource.id ? (
                      <>
                        <Button
                          size="sm"
                          variant="danger"
                          loading={removingId === resource.id}
                          onClick={() => handleRemove(resource.id)}
                        >
                          Confirmer le retrait
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>
                          Annuler
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        className="inline-flex items-center gap-1.5"
                        onClick={() => setConfirmId(resource.id)}
                        aria-label={`Retirer la ressource ${resource.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                        Retirer
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <form onSubmit={handleAdd} className="space-y-4 border-t border-border pt-5" noValidate>
          <p className="font-sans text-sm font-semibold text-foreground">Ajouter une ressource</p>
          <div>
            <Label htmlFor="resource-title">Titre affiché</Label>
            <Input
              id="resource-title"
              value={title}
              maxLength={200}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ex. Termes de référence 2026"
            />
            {titleError && <p className="mt-1 text-sm text-danger">{titleError}</p>}
          </div>
          <div>
            <Label htmlFor="resource-kind">Type de document</Label>
            <Select id="resource-kind" value={kind} onChange={(event) => setKind(event.target.value as "TDR" | "OTHER")}>
              <option value="OTHER">Autre document</option>
              <option value="TDR">Termes de référence du guichet (TDR)</option>
            </Select>
            <HelpText>
              Un TDR fait apparaître le bouton « Télécharger le TDR » sur la page publique du guichet ; sans TDR, ce
              bouton reste masqué.
            </HelpText>
          </div>
          <div>
            <Label htmlFor="resource-file">Fichier</Label>
            <Input
              id="resource-file"
              ref={fileRef}
              type="file"
              accept={ACCEPT}
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
            <HelpText>PDF, Word, Excel, PowerPoint ou image ; 50 Mo au maximum.</HelpText>
          </div>
          <div className="flex justify-end">
            <Button
              type="submit"
              loading={adding}
              disabled={!file || title.trim().length < 3}
              className="inline-flex items-center gap-2"
            >
              <Upload className="h-4 w-4" />
              Ajouter la ressource
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
