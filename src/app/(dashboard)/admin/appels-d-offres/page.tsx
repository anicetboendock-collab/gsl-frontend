"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  APPELS_OFFRES_PATH,
  TYPES,
  formatDay,
  formatDeadline,
  formatSize,
  isoToKinshasaLocal,
  kinshasaLocalToIso,
  type AdminPublication,
  type Rubrique,
} from "@/lib/appels-offres";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

/**
 * Administration de la page « Appels d'offres » (note GCL-SITE-2026-11-AO) : publications des blocs « Offres en cours »
 * (A : emplois, stages, volontariat) et « Appels en cours » (B : achats du Programme). Création hors ligne, dossier PDF,
 * mise en ligne (la première mise en ligne d'un appel B alerte les MPME inscrites de son secteur), réponses aux
 * questions, résultat d'attribution, retrait. Toutes les dates se saisissent en heure de Kinshasa.
 */

interface AdminList {
  items: AdminPublication[];
  referentiels: {
    domaines: { value: string; label: string }[];
    entites: { value: string; label: string }[];
    zones: { value: string; label: string }[];
  };
}

const EMPTY = {
  reference: "",
  objet: "",
  rubrique: "CARRIERES" as Rubrique,
  typePublication: "EMPLOI",
  description: "",
  // Note GCL-SITE-2026-11-CAR : entité, service et zone des offres (rubrique A), affichés sur /carrieres.
  entite: "IGCL_ASBL",
  service: "",
  zone: "",
  datePublication: "",
  dateLimiteQuestions: "",
  dateLimiteDepot: "",
  dossierLibelle: "",
  domaines: [] as string[],
};
type FormState = typeof EMPTY;

function toForm(p: AdminPublication): FormState {
  return {
    reference: p.reference,
    objet: p.objet,
    rubrique: p.rubrique,
    typePublication: p.typePublication,
    description: p.description,
    entite: p.entite || "IGCL_ASBL",
    service: p.service,
    zone: p.zone,
    datePublication: p.datePublication,
    dateLimiteQuestions: isoToKinshasaLocal(p.dateLimiteQuestions),
    dateLimiteDepot: isoToKinshasaLocal(p.dateLimiteDepot),
    dossierLibelle: p.dossierLibelle,
    domaines: p.domaines,
  };
}

function toBody(form: FormState) {
  return {
    reference: form.reference.trim(),
    objet: form.objet.trim(),
    rubrique: form.rubrique,
    typePublication: form.typePublication,
    description: form.description.trim(),
    ...(form.rubrique === "CARRIERES" ? { entite: form.entite, service: form.service.trim(), zone: form.zone } : {}),
    ...(form.datePublication ? { datePublication: form.datePublication } : {}),
    dateLimiteQuestions: form.rubrique === "ACHATS" ? kinshasaLocalToIso(form.dateLimiteQuestions) : null,
    dateLimiteDepot: kinshasaLocalToIso(form.dateLimiteDepot),
    dossierLibelle: form.dossierLibelle.trim(),
    domaines: form.rubrique === "ACHATS" ? form.domaines : [],
  };
}

export default function AdminAppelsOffresPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["admin", "appels-d-offres"],
    queryFn: async () => (await apiClient.get<AdminList>("/admin/appels-d-offres")).data!,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin", "appels-d-offres"] });

  async function save() {
    setSaving(true);
    try {
      if (editing) {
        await apiClient.patch(`/admin/appels-d-offres/${editing}`, toBody(form));
        push({ variant: "success", title: "Publication modifiée" });
      } else {
        await apiClient.post("/admin/appels-d-offres", toBody(form));
        push({ variant: "success", title: "Publication créée", description: "Elle reste hors ligne : joignez le dossier, puis mettez-la en ligne." });
      }
      setForm(EMPTY);
      setEditing(null);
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

  function uploadDossier(p: AdminPublication, file: File | undefined) {
    if (!file) return;
    const data = new FormData();
    data.append("file", file);
    void act(p.id, () => apiClient.upload(`/admin/appels-d-offres/${p.id}/dossier`, data), "Dossier joint");
  }

  const data = query.data;
  const types = TYPES[form.rubrique];

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Appels d&apos;offres et offres d&apos;emploi</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Publications de la page publique{" "}
          <a href={APPELS_OFFRES_PATH} className="text-primary underline" target="_blank" rel="noreferrer">
            Appels d&apos;offres
          </a>{" "}
          : « Offres en cours » (emplois, stages, volontariat) et « Appels en cours » (achats du Programme). Le statut « Clôturé » est
          automatique après la date limite de dépôt.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{editing ? "Modifier la publication" : "Nouvelle publication"}</CardTitle>
          <CardDescription>Dates et heures en heure de Kinshasa. Une nouvelle publication reste hors ligne jusqu&apos;à sa mise en ligne.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <div className="min-w-0">
              <Label htmlFor="ao-rubrique">Rubrique</Label>
              <Select
                id="ao-rubrique"
                value={form.rubrique}
                onChange={(e) => {
                  const rubrique = e.target.value as Rubrique;
                  setForm({ ...form, rubrique, typePublication: TYPES[rubrique][0]?.value ?? "" });
                }}
              >
                <option value="CARRIERES">A. Jobs, carrières et stages</option>
                <option value="ACHATS">B. Appels d&apos;offres</option>
              </Select>
            </div>
            <div className="min-w-0">
              <Label htmlFor="ao-type">Type de publication</Label>
              <Select id="ao-type" value={form.typePublication} onChange={(e) => setForm({ ...form, typePublication: e.target.value })}>
                {types.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0">
              <Label htmlFor="ao-reference">Référence</Label>
              <Input id="ao-reference" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} required minLength={3} maxLength={80} />
            </div>
            <div className="min-w-0">
              <Label htmlFor="ao-date-publication">Date de publication</Label>
              <Input id="ao-date-publication" type="date" value={form.datePublication} onChange={(e) => setForm({ ...form, datePublication: e.target.value })} />
              <HelpText>Vide : date du jour.</HelpText>
            </div>
            <div className="min-w-0 md:col-span-2">
              <Label htmlFor="ao-objet">Objet</Label>
              <Textarea id="ao-objet" value={form.objet} onChange={(e) => setForm({ ...form, objet: e.target.value })} required minLength={5} maxLength={600} />
            </div>
            <div className="min-w-0 md:col-span-2">
              <Label htmlFor="ao-description">Précisions (facultatif)</Label>
              <Textarea id="ao-description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={5000} />
              <HelpText>Poste, lieu, profil recherché, mode de dépôt des offres...</HelpText>
            </div>
            {form.rubrique === "CARRIERES" && data && (
              <>
                <div className="min-w-0">
                  <Label htmlFor="ao-entite">Entité</Label>
                  <Select id="ao-entite" value={form.entite} onChange={(e) => setForm({ ...form, entite: e.target.value })}>
                    {data.referentiels.entites.map((x) => (
                      <option key={x.value} value={x.value}>
                        {x.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="min-w-0">
                  <Label htmlFor="ao-service">Service</Label>
                  <Input id="ao-service" value={form.service} maxLength={160} onChange={(e) => setForm({ ...form, service: e.target.value })} />
                  <HelpText>Service auquel le poste est rattaché.</HelpText>
                </div>
                <div className="min-w-0">
                  <Label htmlFor="ao-zone">Zone</Label>
                  <Select id="ao-zone" value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })}>
                    <option value="">Non précisée</option>
                    {data.referentiels.zones.map((x) => (
                      <option key={x.value} value={x.value}>
                        {x.label}
                      </option>
                    ))}
                  </Select>
                </div>
              </>
            )}
            {form.rubrique === "ACHATS" && (
              <div className="min-w-0">
                <Label htmlFor="ao-questions">Date limite des questions</Label>
                <Input id="ao-questions" type="datetime-local" value={form.dateLimiteQuestions} onChange={(e) => setForm({ ...form, dateLimiteQuestions: e.target.value })} />
              </div>
            )}
            <div className="min-w-0">
              <Label htmlFor="ao-depot">{form.rubrique === "ACHATS" ? "Date et heure limites de dépôt" : "Clôture"}</Label>
              <Input id="ao-depot" type="datetime-local" value={form.dateLimiteDepot} onChange={(e) => setForm({ ...form, dateLimiteDepot: e.target.value })} />
            </div>
            <div className="min-w-0">
              <Label htmlFor="ao-libelle">Libellé du lien de téléchargement</Label>
              <Input
                id="ao-libelle"
                value={form.dossierLibelle}
                placeholder="Dossier à télécharger (PDF)"
                onChange={(e) => setForm({ ...form, dossierLibelle: e.target.value })}
                maxLength={160}
              />
            </div>
            {form.rubrique === "ACHATS" && data && (
              <fieldset className="min-w-0 md:col-span-2">
                <legend className="text-sm font-medium text-foreground">Secteurs visés par l&apos;alerte aux MPME</legend>
                <HelpText>Aucun secteur coché : toutes les MPME inscrites sont alertées à la première mise en ligne.</HelpText>
                <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {data.referentiels.domaines.map((d) => (
                    <label key={d.value} className="inline-flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={form.domaines.includes(d.value)}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            domaines: e.target.checked ? [...form.domaines, d.value] : form.domaines.filter((x) => x !== d.value),
                          })
                        }
                      />
                      {d.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <div className="flex flex-wrap gap-2 md:col-span-2">
              <Button type="submit" loading={saving} disabled={form.reference.trim().length < 3 || form.objet.trim().length < 5}>
                {editing ? <Pencil className="h-4 w-4" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
                {editing ? "Enregistrer" : "Créer"}
              </Button>
              {editing && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditing(null);
                    setForm(EMPTY);
                  }}
                >
                  Annuler
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {query.isLoading || !data ? (
        <Skeleton className="h-48 w-full" />
      ) : data.items.length === 0 ? (
        <EmptyState title="Aucune publication" description="Les blocs « Offres en cours » et « Appels en cours » sont vides." />
      ) : (
        <ul className="space-y-4" data-testid="admin-publications">
          {data.items.map((p) => (
            <li key={p.id}>
              <PublicationAdminCard
                p={p}
                busy={busy === p.id}
                onEdit={() => {
                  setEditing(p.id);
                  setForm(toForm(p));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                onToggle={() =>
                  act(
                    p.id,
                    () => apiClient.patch(`/admin/appels-d-offres/${p.id}`, { estPublie: !p.estPublie }),
                    p.estPublie ? "Publication retirée du site" : "Publication mise en ligne",
                  )
                }
                onDelete={() => act(p.id, () => apiClient.delete(`/admin/appels-d-offres/${p.id}`), "Publication supprimée")}
                onUpload={(file) => uploadDossier(p, file)}
                onAddQuestion={(question, reponse) =>
                  act(p.id, () => apiClient.post(`/admin/appels-d-offres/${p.id}/questions`, { question, reponse }), "Réponse publiée")
                }
                onRemoveQuestion={(qid) => act(p.id, () => apiClient.delete(`/admin/appels-d-offres/${p.id}/questions/${qid}`), "Question retirée")}
                onResult={(resultatAttribution) =>
                  act(p.id, () => apiClient.patch(`/admin/appels-d-offres/${p.id}`, { resultatAttribution }), "Résultat enregistré")
                }
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PublicationAdminCard({
  p,
  busy,
  onEdit,
  onToggle,
  onDelete,
  onUpload,
  onAddQuestion,
  onRemoveQuestion,
  onResult,
}: {
  p: AdminPublication;
  busy: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
  onUpload: (file: File | undefined) => void;
  onAddQuestion: (question: string, reponse: string) => void;
  onRemoveQuestion: (id: string) => void;
  onResult: (text: string) => void;
}) {
  const [question, setQuestion] = useState("");
  const [reponse, setReponse] = useState("");
  const [resultat, setResultat] = useState(p.resultatAttribution);
  const achats = p.rubrique === "ACHATS";
  return (
    <Card data-reference={p.reference}>
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <p className="text-xs text-muted-foreground">
              {p.rubriqueLabel} · {p.typeLabel} · {p.reference}
            </p>
            <p className="mt-1 text-sm font-medium text-foreground">{p.objet}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Publication : {formatDay(p.datePublication)}
              {p.dateLimiteQuestions ? ` · questions jusqu'au ${formatDeadline(p.dateLimiteQuestions)}` : ""}
              {p.dateLimiteDepot ? ` · dépôt jusqu'au ${formatDeadline(p.dateLimiteDepot)}` : ""}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {p.dossierFichier
                ? `Dossier : ${p.dossierFichier.originalName} (${formatSize(p.dossierFichier.sizeBytes)}, analyse ${p.dossierFichier.scanStatus})`
                : "Aucun dossier joint"}
              {achats && p.alerteEnvoyeeLe ? ` · alerte envoyée à ${p.alerteDestinataires} MPME` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={p.estPublie ? "success" : "muted"}>{p.estPublie ? "En ligne" : "Hors ligne"}</Badge>
            <Badge tone={p.statut === "EN_COURS" ? "primary" : "default"}>{p.statutLabel}</Badge>
            <Button size="sm" variant="outline" loading={busy} onClick={onToggle}>
              {p.estPublie ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
              {p.estPublie ? "Retirer du site" : "Mettre en ligne"}
            </Button>
            <Button size="sm" variant="outline" onClick={onEdit}>
              <Pencil className="h-4 w-4" aria-hidden /> Modifier
            </Button>
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium focus-within:ring-2 hover:bg-surface-muted">
              <Upload className="h-4 w-4" aria-hidden /> {p.dossierFichier ? "Remplacer le dossier" : "Joindre le dossier (PDF)"}
              <input type="file" className="sr-only" accept="application/pdf" onChange={(e) => onUpload(e.target.files?.[0])} />
            </label>
            {!p.publieLe && (
              <Button size="sm" variant="outline" onClick={onDelete} loading={busy}>
                <Trash2 className="h-4 w-4" aria-hidden /> Supprimer
              </Button>
            )}
          </div>
        </div>

        {achats && (
          <details className="rounded-md border border-border p-3">
            <summary className="cursor-pointer text-sm font-medium">
              Questions et réponses publiées ({p.questions.length}), résultat d&apos;attribution
            </summary>
            <ul className="mt-3 space-y-2">
              {p.questions.map((q) => (
                <li key={q.id} className="flex items-start justify-between gap-3 text-sm">
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <strong>{q.question}</strong>
                    <br />
                    {q.reponse}
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => onRemoveQuestion(q.id)} aria-label="Retirer la question">
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
            <form
              className="mt-3 grid gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                onAddQuestion(question.trim(), reponse.trim());
                setQuestion("");
                setReponse("");
              }}
            >
              <Label htmlFor={`q-${p.id}`}>Question reçue</Label>
              <Textarea id={`q-${p.id}`} value={question} onChange={(e) => setQuestion(e.target.value)} minLength={5} maxLength={3000} required />
              <Label htmlFor={`r-${p.id}`}>Réponse publiée pour tous les candidats</Label>
              <Textarea id={`r-${p.id}`} value={reponse} onChange={(e) => setReponse(e.target.value)} minLength={2} maxLength={5000} required />
              <div>
                <Button type="submit" size="sm" loading={busy}>
                  Publier la réponse
                </Button>
              </div>
            </form>
            <div className="mt-4 grid gap-2">
              <Label htmlFor={`res-${p.id}`}>Résultat d&apos;attribution (vide : non attribué)</Label>
              <Textarea id={`res-${p.id}`} value={resultat} onChange={(e) => setResultat(e.target.value)} maxLength={5000} />
              <div>
                <Button size="sm" variant="outline" loading={busy} onClick={() => onResult(resultat.trim())}>
                  Enregistrer le résultat
                </Button>
              </div>
            </div>
          </details>
        )}
      </CardContent>
    </Card>
  );
}
