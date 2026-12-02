"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Upload } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatBytes, formatDate, SPACE_LABELS, type DashboardSpace } from "@/lib/dashboard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

interface LibraryEntry {
  id: string;
  code: string | null;
  catalogTitle: string | null;
  title: string;
  description: string | null;
  audiences: DashboardSpace[];
  version: string | null;
  isPublished: boolean;
  document: { id: string; originalName: string; sizeBytes: number; scanStatus: string } | null;
  updatedAt: string;
}

interface LibraryList {
  items: LibraryEntry[];
  expected: { code: string; title: string; available: boolean }[];
}

const EMPTY = { code: "", title: "", description: "", version: "", audiences: [] as DashboardSpace[], publish: true };

/** Bibliotheque des documents du Programme (rubrique « A consulter » des tableaux de bord). */
export default function AdminBibliothequePage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["admin", "bibliotheque"],
    queryFn: async () => (await apiClient.get<LibraryList>("/admin/bibliotheque")).data!,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin", "bibliotheque"] });

  async function uploadFile(f: File): Promise<string> {
    const data = new FormData();
    data.append("file", f);
    data.append("confidentiality", "INTERNAL");
    return (await apiClient.upload<{ id: string }>("/documents", data)).data!.id;
  }

  async function create() {
    if (!file) return;
    setSaving(true);
    try {
      const documentId = await uploadFile(file);
      await apiClient.post("/admin/bibliotheque", {
        code: form.code,
        title: form.title.trim(),
        description: form.description.trim(),
        version: form.version.trim(),
        audiences: form.code ? [] : form.audiences,
        documentId,
        isPublished: form.publish,
      });
      push({ variant: "success", title: "Document ajouté", description: form.publish ? "Il est proposé dans « À consulter »." : "Publiez-le quand il est prêt." });
      setForm(EMPTY);
      setFile(null);
      setAddOpen(false);
      await refresh();
    } catch (error) {
      push({ variant: "error", title: "Ajout impossible", description: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  async function update(entry: LibraryEntry, body: Record<string, unknown>, success: string) {
    setBusy(entry.id);
    try {
      await apiClient.patch(`/admin/bibliotheque/${entry.id}`, body);
      push({ variant: "success", title: success });
      await refresh();
    } catch (error) {
      push({ variant: "error", title: "Action impossible", description: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  async function replaceFile(entry: LibraryEntry, f: File | undefined) {
    if (!f) return;
    setBusy(entry.id);
    try {
      const documentId = await uploadFile(f);
      await apiClient.patch(`/admin/bibliotheque/${entry.id}`, { documentId });
      push({ variant: "success", title: "Fichier remplacé" });
      await refresh();
    } catch (error) {
      push({ variant: "error", title: "Remplacement impossible", description: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  const data = query.data;

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Bibliothèque du Programme</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Guides, manuels et notes proposés dans la rubrique « À consulter » des tableaux de bord. Tant qu&apos;un document attendu n&apos;est pas
            publié, il s&apos;affiche « À paraître ».
          </p>
        </div>
        <Button type="button" onClick={() => setAddOpen(true)}>
          <Upload className="h-4 w-4" aria-hidden /> Ajouter un document
        </Button>
      </div>

      {query.isLoading || !data ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Documents attendus</CardTitle>
              <CardDescription>Documents cités par le dossier des contenus pour les tableaux de bord.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-border" data-testid="library-expected">
                {data.expected.map((e) => (
                  <li key={e.code} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-sm text-foreground [overflow-wrap:anywhere]">{e.title}</span>
                    <Badge tone={e.available ? "success" : "muted"}>{e.available ? "Publié" : "À paraître"}</Badge>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Modal
            open={addOpen}
            onClose={() => setAddOpen(false)}
            title="Ajouter un document"
            size="lg"
            locked={saving}
            footer={
              <>
                <Button type="button" variant="outline" onClick={() => setAddOpen(false)} disabled={saving}>
                  Annuler
                </Button>
                <Button type="submit" form="admin-library-form" loading={saving} disabled={!file || form.title.trim().length < 2}>
                  <Upload className="h-4 w-4" aria-hidden /> Ajouter
                </Button>
              </>
            }
          >
            <form
              id="admin-library-form"
              className="grid gap-4 md:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                void create();
              }}
            >
                <div className="min-w-0">
                  <Label htmlFor="library-code">Document attendu</Label>
                  <Select
                    id="library-code"
                    value={form.code}
                    onChange={(e) => {
                      const expected = data.expected.find((x) => x.code === e.target.value);
                      setForm({ ...form, code: e.target.value, title: expected ? expected.title : form.title });
                    }}
                  >
                    <option value="">Document supplémentaire</option>
                    {data.expected.map((e) => (
                      <option key={e.code} value={e.code}>
                        {e.title}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="min-w-0">
                  <Label htmlFor="library-title">Intitulé</Label>
                  <Input id="library-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required minLength={2} maxLength={220} />
                </div>
                <div className="min-w-0 md:col-span-2">
                  <Label htmlFor="library-description">Description (facultatif)</Label>
                  <Textarea id="library-description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={2000} />
                </div>
                <div className="min-w-0">
                  <Label htmlFor="library-version">Version (facultatif)</Label>
                  <Input id="library-version" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} maxLength={40} />
                </div>
                <div className="min-w-0">
                  <Label htmlFor="library-file">Fichier (PDF ou Word)</Label>
                  <input
                    id="library-file"
                    type="file"
                    accept="application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    className="mt-1 block w-full min-w-0 text-sm"
                    required
                  />
                </div>
                {!form.code && (
                  <fieldset className="min-w-0 md:col-span-2">
                    <legend className="text-sm font-medium text-foreground">Espaces concernés</legend>
                    <HelpText>Aucun espace coché : tous les tableaux de bord.</HelpText>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {(Object.keys(SPACE_LABELS) as DashboardSpace[]).map((space) => (
                        <label key={space} className="inline-flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={form.audiences.includes(space)}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                audiences: e.target.checked ? [...form.audiences, space] : form.audiences.filter((a) => a !== space),
                              })
                            }
                          />
                          {SPACE_LABELS[space]}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                <label className="inline-flex items-center gap-2 text-sm md:col-span-2">
                  <input type="checkbox" checked={form.publish} onChange={(e) => setForm({ ...form, publish: e.target.checked })} />
                  Publier tout de suite
                </label>
              </form>
          </Modal>

          {data.items.length === 0 ? (
            <EmptyState title="Bibliothèque vide" description="Aucun document n'a encore été ajouté." />
          ) : (
            <Card>
              <CardContent className="p-0">
                <ul className="divide-y divide-border" data-testid="library-items">
                  {data.items.map((entry) => (
                    <li key={entry.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        <p className="text-sm font-medium text-foreground [overflow-wrap:anywhere]">{entry.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {entry.catalogTitle ? `Catalogue : ${entry.catalogTitle}` : entry.audiences.length ? entry.audiences.map((a) => SPACE_LABELS[a]).join(", ") : "Tous les espaces"}
                          {entry.version ? ` · version ${entry.version}` : ""} · mis à jour le {formatDate(entry.updatedAt)}
                        </p>
                        {entry.document && (
                          <p className="text-xs text-muted-foreground">
                            {entry.document.originalName} · {formatBytes(entry.document.sizeBytes)}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={entry.isPublished ? "success" : "muted"}>{entry.isPublished ? "Publié" : "Non publié"}</Badge>
                        <Button
                          size="sm"
                          variant="outline"
                          loading={busy === entry.id}
                          onClick={() => update(entry, { isPublished: !entry.isPublished }, entry.isPublished ? "Document retiré" : "Document publié")}
                        >
                          {entry.isPublished ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                          {entry.isPublished ? "Retirer" : "Publier"}
                        </Button>
                        <label className="focus-within:ring-2 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface-muted">
                          <Upload className="h-4 w-4" aria-hidden /> Remplacer le fichier
                          <input
                            type="file"
                            className="sr-only"
                            accept="application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                            onChange={(e) => replaceFile(entry, e.target.files?.[0])}
                          />
                        </label>
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
