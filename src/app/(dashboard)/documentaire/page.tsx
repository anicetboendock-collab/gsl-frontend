"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";
import { NIVEAU_LABELS, NIVEAU_TONE, STATUT_LABELS, STATUT_TONE, type LigneRegistre, type Referentiel } from "@/lib/documentaire";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { LoadError, AnnexError } from "@/components/admin-programme/kit";

const VIDE = {
  reference: "",
  titre: "",
  famille: "REFERENCE",
  rubrique: "01",
  niveau: "INTERNE",
  espaces: [] as string[],
  proprietaire: "",
  instanceAdoption: "CA",
  resumePublic: "",
  motsCles: "",
};

/** Registre documentaire : toutes les fiches, leur statut, les fichiers attendus du Secrétariat Général ; création d'une fiche. */
export default function RegistreDocumentairePage() {
  const { roles } = useSession();
  const gestion = roles.includes("SECRETARIAT_GENERAL");
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [filtre, setFiltre] = useState("");
  const [form, setForm] = useState(VIDE);
  const [ouvert, setOuvert] = useState(false);
  const [saving, setSaving] = useState(false);

  const registre = useQuery({
    queryKey: ["documentaire", "registre"],
    queryFn: async () => (await apiClient.get<{ fiches: LigneRegistre[] }>("/documentaire/registre")).data!.fiches,
  });
  const referentiel = useQuery({
    queryKey: ["documentaire", "referentiel"],
    queryFn: async () => (await apiClient.get<Referentiel>("/documentaire/referentiel")).data!,
    staleTime: Infinity,
  });

  const fiches = useMemo(() => {
    const terme = filtre.trim().toLowerCase();
    return (registre.data ?? []).filter((f) => !terme || `${f.reference} ${f.titre}`.toLowerCase().includes(terme));
  }, [registre.data, filtre]);
  const attendus = (registre.data ?? []).filter((f) => f.fichierAttendu).length;

  async function creer() {
    setSaving(true);
    try {
      await apiClient.post("/documentaire/registre", {
        ...form,
        motsCles: form.motsCles
          .split(",")
          .map((m) => m.trim())
          .filter(Boolean),
      });
      push({ variant: "success", title: "Fiche créée", description: form.reference.toUpperCase() });
      setForm(VIDE);
      setOuvert(false);
      await queryClient.invalidateQueries({ queryKey: ["documentaire", "registre"] });
    } catch (error) {
      push({ variant: "error", title: "Création impossible", description: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  const ref = referentiel.data;
  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Registre documentaire</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {gestion
              ? "Fiches, versions, statuts et droits. Une référence n'est jamais réutilisée, même abrogée ; un fichier déposé n'est jamais remplacé."
              : "Réglage des droits (F4) : métadonnées seulement, aucun accès au contenu des documents strictement confidentiels."}
          </p>
        </div>
        {gestion && (
          <Button onClick={() => setOuvert((x) => !x)}>
            <Plus className="h-4 w-4" aria-hidden /> Nouvelle fiche
          </Button>
        )}
      </div>

      {gestion && <AnnexError query={referentiel} message="Le référentiel documentaire n'a pas pu être chargé : la création de fiche attend son chargement." />}

      {gestion && ouvert && ref && (
        <Card>
          <CardHeader>
            <CardTitle>Nouvelle fiche</CardTitle>
            <CardDescription>Formats admis : {ref.formatsReference.join(" ; ")}.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="gd-ref">Référence</Label>
              <Input id="gd-ref" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="GCL-ETH-2026-01" />
              <HelpText>Non modifiable après la création.</HelpText>
            </div>
            <div>
              <Label htmlFor="gd-titre">Titre officiel</Label>
              <Input id="gd-titre" value={form.titre} onChange={(e) => setForm({ ...form, titre: e.target.value })} />
            </div>
            {(
              [
                ["famille", "Famille", ref.familles],
                ["rubrique", "Rubrique", ref.rubriques],
                ["niveau", "Niveau de confidentialité", ref.niveaux],
                ["instanceAdoption", "Instance d'adoption", ref.instances],
              ] as const
            ).map(([cle, label, options]) => (
              <div key={cle}>
                <Label htmlFor={`gd-${cle}`}>{label}</Label>
                <Select id={`gd-${cle}`} value={form[cle]} onChange={(e) => setForm({ ...form, [cle]: e.target.value })}>
                  {options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </div>
            ))}
            <div>
              <Label htmlFor="gd-prop">Fonction propriétaire</Label>
              <Input id="gd-prop" value={form.proprietaire} onChange={(e) => setForm({ ...form, proprietaire: e.target.value })} placeholder="Trésorier Général" />
            </div>
            <div>
              <Label htmlFor="gd-mots">Mots-clés (séparés par des virgules)</Label>
              <Input id="gd-mots" value={form.motsCles} onChange={(e) => setForm({ ...form, motsCles: e.target.value })} />
            </div>
            <fieldset className="sm:col-span-2">
              <legend className="text-sm font-medium text-foreground">Espaces de destination (après adoption)</legend>
              <div className="mt-2 flex flex-wrap gap-3">
                {ref.espaces.map((o) => (
                  <label key={o.value} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={form.espaces.includes(o.value)}
                      onChange={(e) =>
                        setForm({ ...form, espaces: e.target.checked ? [...form.espaces, o.value] : form.espaces.filter((x) => x !== o.value) })
                      }
                    />
                    {o.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="sm:col-span-2">
              <Label htmlFor="gd-resume">Résumé public</Label>
              <Textarea id="gd-resume" rows={3} value={form.resumePublic} onChange={(e) => setForm({ ...form, resumePublic: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Button loading={saving} disabled={!form.reference || !form.titre || !form.proprietaire} onClick={creer}>
                Créer la fiche
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>
            {registre.data ? `${registre.data.length} fiches · ${attendus} fichiers attendus du Secrétariat Général` : "Registre des fiches"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input aria-label="Filtrer" placeholder="Filtrer par référence ou titre" value={filtre} onChange={(e) => setFiltre(e.target.value)} />
          {registre.isLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : registre.isError && !registre.data ? (
            <LoadError error={registre.error} onRetry={() => void registre.refetch()} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm" data-testid="gd-registre">
                <thead className="text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-3">Référence</th>
                    <th className="py-2 pr-3">Titre</th>
                    <th className="py-2 pr-3">Niveau</th>
                    <th className="py-2 pr-3">Statut</th>
                    <th className="py-2">Fichier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {fiches.map((f) => (
                    <tr key={f.id}>
                      <td className="py-2 pr-3 font-mono text-xs">
                        <Link className="text-primary underline" href={`/documentaire/fiches/${f.id}`}>
                          {f.reference}
                        </Link>
                      </td>
                      <td className="py-2 pr-3">{f.titre}</td>
                      <td className="py-2 pr-3">
                        <Badge tone={NIVEAU_TONE[f.niveau]}>{NIVEAU_LABELS[f.niveau]}</Badge>
                      </td>
                      <td className="py-2 pr-3">
                        {f.statutCourant ? (
                          <Badge tone={STATUT_TONE[f.statutCourant]}>
                            {STATUT_LABELS[f.statutCourant]} {f.derniereVersion && `v${f.derniereVersion}`}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">Aucune version</span>
                        )}
                      </td>
                      <td className="py-2">
                        {f.fichierAttendu ? (
                          <Badge tone="warning">Fichier attendu{f.versionPrevue ? ` (v${f.versionPrevue})` : ""}</Badge>
                        ) : (
                          <Badge tone="muted">Déposé</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
