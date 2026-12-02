"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Eye, EyeOff, ImageMinus, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import type { EquipeAdminList, EquipeFicheAdmin, EquipeSection } from "@/lib/equipe";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

/**
 * Administration des fiches de la page Gouvernance (demande du client du 19 novembre 2026) : sections « Le Conseil
 * d'Administration » et « Rencontrer notre équipe ». Ajouter, modifier, ordonner, masquer, supprimer ; photo par le
 * téléversement sécurisé des documents. Nom, photo et présentation ne sont publiés qu'avec l'accord écrit de la personne
 * (case cochée ET date) ; sinon seul l'intitulé de la fonction apparaît. Numéros de téléphone et adresses électroniques
 * refusés : le seul contact publié est contact@generationcontenulocal.cd.
 */

const QUERY_KEY = ["admin", "equipe"];

const EMPTY = {
  section: "EQUIPE" as EquipeSection,
  groupe: "",
  fonction: "",
  nom: "",
  presentation: "",
  accordEcritRecu: false,
  accordEcritDate: "",
};
type FormState = typeof EMPTY;

function toForm(f: EquipeFicheAdmin): FormState {
  return {
    section: f.section,
    groupe: f.groupe,
    fonction: f.fonction,
    nom: f.nom,
    presentation: f.presentation,
    accordEcritRecu: f.accordEcritRecu,
    accordEcritDate: f.accordEcritDate ?? "",
  };
}

function toBody(form: FormState) {
  return {
    section: form.section,
    groupe: form.groupe.trim(),
    fonction: form.fonction.trim(),
    nom: form.nom.trim(),
    presentation: form.presentation.trim(),
    accordEcritRecu: form.accordEcritRecu,
    accordEcritDate: form.accordEcritRecu && form.accordEcritDate ? form.accordEcritDate : null,
  };
}

function formatDate(iso: string | null): string {
  return iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "";
}

export default function AdminEquipePage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => (await apiClient.get<EquipeAdminList>("/admin/equipe")).data!,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });

  async function save() {
    setSaving(true);
    try {
      if (editing) {
        await apiClient.patch(`/admin/equipe/${editing}`, toBody(form));
        push({ variant: "success", title: "Fiche modifiée" });
      } else {
        await apiClient.post("/admin/equipe", toBody(form));
        push({ variant: "success", title: "Fiche ajoutée", description: "Elle est placée en fin de section ; déplacez-la si besoin." });
      }
      setForm(EMPTY);
      setEditing(null);
      setFormOpen(false);
      await refresh();
    } catch (error) {
      push({ variant: "error", title: "Enregistrement impossible", description: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  async function act(id: string, run: () => Promise<unknown>, success: string) {
    setBusy(id);
    try {
      await run();
      push({ variant: "success", title: success });
      await refresh();
    } catch (error) {
      push({ variant: "error", title: "Action impossible", description: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  function uploadPhoto(fiche: EquipeFicheAdmin, file: File | undefined) {
    if (!file) return;
    const data = new FormData();
    data.append("file", file);
    void act(fiche.id, () => apiClient.upload(`/admin/equipe/${fiche.id}/photo`, data), "Photo enregistrée");
  }

  function startCreate() {
    setEditing(null);
    setForm(EMPTY);
    setFormOpen(true);
  }

  function startEdit(fiche: EquipeFicheAdmin) {
    setEditing(fiche.id);
    setForm(toForm(fiche));
    setFormOpen(true);
  }

  const data = query.data;
  const groupes = data?.groupes[form.section] ?? [];

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Gouvernance : Conseil et équipe</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Fiches des sections « Le Conseil d&apos;Administration » et « Rencontrer notre équipe » de la page{" "}
            <a href="/gouvernance" className="text-primary underline" target="_blank" rel="noreferrer">
              Gouvernance
            </a>
            . Sans accord écrit enregistré (case cochée et date), seul l&apos;intitulé de la fonction est publié : ni nom, ni
            photo, ni présentation. Aucun numéro de téléphone ni aucune adresse électronique personnelle : le seul contact
            affiché est {data?.contact ?? "contact@generationcontenulocal.cd"}.
          </p>
        </div>
        <Button type="button" onClick={startCreate}>
          <Plus className="h-4 w-4" />
          Nouvelle fiche
        </Button>
      </div>

      <Modal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
          setForm(EMPTY);
        }}
        title={editing ? "Modifier la fiche" : "Nouvelle fiche"}
        description="Une fiche par personne. Exemple : pour un membre du Conseil supplémentaire, ajoutez une fiche « Membre du Conseil d'Administration »."
        size="lg"
        locked={saving}
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              onClick={() => {
                setFormOpen(false);
                setEditing(null);
                setForm(EMPTY);
              }}
            >
              Annuler
            </Button>
            <Button type="submit" form="admin-equipe-form" loading={saving}>
              {editing ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {editing ? "Enregistrer" : "Ajouter la fiche"}
            </Button>
          </>
        }
      >
        <form
          id="admin-equipe-form"
          className="grid gap-4 md:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
            <div className="min-w-0">
              <Label htmlFor="eq-section">Section</Label>
              <Select id="eq-section" value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value as EquipeSection })}>
                {(data?.sections ?? [
                  { value: "CONSEIL", label: "Le Conseil d'Administration" },
                  { value: "EQUIPE", label: "Rencontrer notre équipe" },
                ]).map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0">
              <Label htmlFor="eq-groupe">Sous-titre (regroupement)</Label>
              <Input id="eq-groupe" list="eq-groupes" value={form.groupe} onChange={(e) => setForm({ ...form, groupe: e.target.value })} maxLength={160} />
              <datalist id="eq-groupes">
                {groupes.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
              <HelpText>Par exemple « Les pôles ». Vide : pas de sous-titre.</HelpText>
            </div>
            <div className="min-w-0 md:col-span-2">
              <Label htmlFor="eq-fonction">Fonction (intitulé publié)</Label>
              <Input id="eq-fonction" value={form.fonction} onChange={(e) => setForm({ ...form, fonction: e.target.value })} required minLength={2} maxLength={220} />
            </div>
            <div className="min-w-0">
              <Label htmlFor="eq-nom">Nom</Label>
              <Input id="eq-nom" value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} maxLength={160} />
              <HelpText>Publié seulement avec l&apos;accord écrit enregistré.</HelpText>
            </div>
            <div className="min-w-0 space-y-2">
              <div className="flex items-center gap-2 pt-7">
                <input
                  id="eq-accord"
                  type="checkbox"
                  className="focus-ring h-4 w-4 rounded border-border"
                  checked={form.accordEcritRecu}
                  onChange={(e) => setForm({ ...form, accordEcritRecu: e.target.checked, accordEcritDate: e.target.checked ? form.accordEcritDate : "" })}
                />
                <Label htmlFor="eq-accord" className="mb-0 cursor-pointer">
                  Accord écrit reçu
                </Label>
              </div>
              {form.accordEcritRecu && (
                <div>
                  <Label htmlFor="eq-accord-date">Date de l&apos;accord écrit</Label>
                  <Input
                    id="eq-accord-date"
                    type="date"
                    value={form.accordEcritDate}
                    onChange={(e) => setForm({ ...form, accordEcritDate: e.target.value })}
                    required
                  />
                </div>
              )}
            </div>
            <div className="min-w-0 md:col-span-2">
              <Label htmlFor="eq-presentation">Courte présentation</Label>
              <Textarea
                id="eq-presentation"
                rows={3}
                value={form.presentation}
                onChange={(e) => setForm({ ...form, presentation: e.target.value })}
                maxLength={800}
              />
              <HelpText>Quelques lignes, sans numéro de téléphone ni adresse électronique.</HelpText>
            </div>
          </form>
      </Modal>

      {query.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="Aucune fiche" description="Ajoutez la première fiche." />
      ) : (
        data.sections.map((section) => {
          const fiches = data.items.filter((f) => f.section === section.value);
          return (
            <Card key={section.value}>
              <CardHeader>
                <CardTitle>{section.label}</CardTitle>
                <CardDescription>{fiches.length} fiche(s), dans l&apos;ordre de la page publique.</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y divide-border" data-testid={`admin-equipe-${section.value}`}>
                  {fiches.map((fiche, index) => {
                    const disabled = busy === fiche.id;
                    return (
                      <li key={fiche.id} className="flex flex-col gap-3 py-4 lg:flex-row lg:items-start lg:justify-between" data-testid="admin-equipe-fiche">
                        <div className="min-w-0">
                          {fiche.groupe && <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{fiche.groupe}</p>}
                          <p className="font-medium text-foreground">{fiche.fonction}</p>
                          {fiche.nom && <p className="text-sm text-foreground/80">{fiche.nom}</p>}
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {!fiche.estVisible && <Badge tone="muted">Masquée</Badge>}
                            {fiche.accordEcritRecu ? (
                              <Badge tone="success">Accord écrit du {formatDate(fiche.accordEcritDate)}</Badge>
                            ) : (
                              <Badge tone="warning">Sans accord écrit : intitulé seul publié</Badge>
                            )}
                            {fiche.personnePubliee && <Badge tone="primary">Nom publié</Badge>}
                            {fiche.photo && (
                              <Badge tone={fiche.photo.publiee ? "primary" : "default"}>
                                {fiche.photo.publiee ? "Photo publiée" : fiche.photo.utilisable ? "Photo non publiée" : "Photo en cours d'analyse"}
                              </Badge>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            aria-label={`Monter : ${fiche.fonction}`}
                            disabled={disabled || index === 0}
                            onClick={() => void act(fiche.id, () => apiClient.post(`/admin/equipe/${fiche.id}/deplacer`, { direction: "up" }), "Fiche déplacée")}
                          >
                            <ArrowUp className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            aria-label={`Descendre : ${fiche.fonction}`}
                            disabled={disabled || index === fiches.length - 1}
                            onClick={() => void act(fiche.id, () => apiClient.post(`/admin/equipe/${fiche.id}/deplacer`, { direction: "down" }), "Fiche déplacée")}
                          >
                            <ArrowDown className="h-4 w-4" />
                          </Button>
                          <Button size="sm" variant="outline" disabled={disabled} onClick={() => startEdit(fiche)}>
                            <Pencil className="h-4 w-4" /> Modifier
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={disabled}
                            onClick={() =>
                              void act(
                                fiche.id,
                                () => apiClient.patch(`/admin/equipe/${fiche.id}`, { estVisible: !fiche.estVisible }),
                                fiche.estVisible ? "Fiche masquée" : "Fiche affichée",
                              )
                            }
                          >
                            {fiche.estVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            {fiche.estVisible ? "Masquer" : "Afficher"}
                          </Button>
                          <label className="focus-within:ring-2 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface-muted">
                            <Upload aria-hidden className="h-4 w-4" />
                            {fiche.photo ? "Remplacer la photo" : "Téléverser une photo"}
                            <input
                              type="file"
                              accept="image/jpeg,image/png"
                              className="sr-only"
                              disabled={disabled}
                              onChange={(e) => {
                                uploadPhoto(fiche, e.target.files?.[0]);
                                e.target.value = "";
                              }}
                            />
                          </label>
                          {fiche.photo && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={disabled}
                              onClick={() => void act(fiche.id, () => apiClient.delete(`/admin/equipe/${fiche.id}/photo`), "Photo retirée")}
                            >
                              <ImageMinus className="h-4 w-4" /> Retirer la photo
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={disabled}
                            onClick={() => {
                              if (window.confirm(`Supprimer la fiche « ${fiche.fonction} » ?`)) {
                                void act(fiche.id, () => apiClient.delete(`/admin/equipe/${fiche.id}`), "Fiche supprimée");
                              }
                            }}
                          >
                            <Trash2 className="h-4 w-4" /> Supprimer
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}
