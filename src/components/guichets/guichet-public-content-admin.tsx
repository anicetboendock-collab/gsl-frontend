"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { Skeleton } from "@/components/ui/misc";
import { Field, FormError } from "@/components/admin-programme/kit";
import { LoadError } from "@/components/admin-programme/kit";

interface PublicContent {
  englishName: string;
  importsText: string;
  subjectsText: string;
  disciplinesText: string;
  specialProvisions: string;
  callStatus: "OPEN" | "CLOSED";
  callPeriod: string;
}

const EMPTY: PublicContent = {
  englishName: "",
  importsText: "",
  subjectsText: "",
  disciplinesText: "",
  specialProvisions: "",
  callStatus: "OPEN",
  callPeriod: "",
};

function fromApi(data: Partial<PublicContent> | null | undefined): PublicContent {
  return {
    englishName: data?.englishName ?? "",
    importsText: data?.importsText ?? "",
    subjectsText: data?.subjectsText ?? "",
    disciplinesText: data?.disciplinesText ?? "",
    specialProvisions: data?.specialProvisions ?? "",
    callStatus: data?.callStatus ?? "OPEN",
    callPeriod: data?.callPeriod ?? "",
  };
}

/**
 * Presentation publique d'un guichet (fiche B14 du dossier des contenus v1.8) et statut de son
 * appel a candidatures (« ouvert » ou « ferme », periode communiquee sur la plateforme).
 * Les textes sont ceux du dossier : ne les modifier qu'avec la validation ecrite de la direction.
 * Affichage en lecture, modification dans une modale a trois etapes.
 */
export function GuichetPublicContentAdmin({ guichetId, queryKey }: { guichetId: string; queryKey: readonly unknown[] }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey,
    queryFn: async () => (await apiClient.get<PublicContent & { id: string }>(`/guichets/${guichetId}`)).data ?? null,
  });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<PublicContent>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const current = fromApi(data);
  const set = (key: keyof PublicContent) => (event: { target: { value: string } }) =>
    setForm((state) => ({ ...state, [key]: event.target.value }));

  function openEdit() {
    setForm(fromApi(data));
    setSubmitError(null);
    setOpen(true);
  }

  async function onSubmit() {
    setSaving(true);
    setSubmitError(null);
    try {
      await apiClient.patch(`/guichets/${guichetId}`, form);
      push({ title: "Présentation publique mise à jour", variant: "success" });
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey });
    } catch (error) {
      setSubmitError(errorMessage(error));
      push({ title: "Mise à jour impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  const text = (value: string) => (value.trim() ? value : "Non renseigné");

  return (
    <Card data-testid="guichet-public-content-admin">
      <CardHeader>
        <CardTitle>Présentation publique et appel à candidatures</CardTitle>
        <CardDescription>
          Textes de la fiche B14 du dossier des contenus et statut de l&apos;appel à candidatures affichés sur la page
          publique du guichet.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : isError && !data ? (
          <LoadError error={error} onRetry={() => void refetch()} />
        ) : (
          <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-[14rem_minmax(0,1fr)]">
            <dt className="text-muted-foreground">Appel à candidatures</dt>
            <dd>
              <Badge tone={current.callStatus === "OPEN" ? "success" : "muted"}>{current.callStatus === "OPEN" ? "Ouvert" : "Fermé"}</Badge>{" "}
              {current.callPeriod && <span className="text-muted-foreground">{current.callPeriod}</span>}
            </dd>
            <dt className="text-muted-foreground">Nom anglais</dt>
            <dd className="break-words">{text(current.englishName)}</dd>
            <dt className="text-muted-foreground">Importations actuelles</dt>
            <dd className="whitespace-pre-line break-words">{text(current.importsText)}</dd>
            <dt className="text-muted-foreground">Exemples de sujets</dt>
            <dd className="whitespace-pre-line break-words">{text(current.subjectsText)}</dd>
            <dt className="text-muted-foreground">Filières concernées</dt>
            <dd className="whitespace-pre-line break-words">{text(current.disciplinesText)}</dd>
            <dt className="text-muted-foreground">Dispositions particulières</dt>
            <dd className="whitespace-pre-line break-words">{text(current.specialProvisions)}</dd>
          </dl>
        )}
        <div className="flex justify-end">
          <Button variant="outline" onClick={openEdit} disabled={isLoading || !data}>
            <Pencil className="h-4 w-4" aria-hidden /> Modifier la présentation
          </Button>
        </div>
      </CardContent>

      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title="Présentation publique du guichet"
        description="Ne modifiez ces textes qu'avec la validation écrite de la direction."
        size="lg"
        submitLabel="Enregistrer la présentation"
        submitting={saving}
        onSubmit={onSubmit}
        steps={[
          {
            id: "appel",
            label: "Appel à candidatures",
            content: (
              <div className="grid gap-5 sm:grid-cols-2">
                <Field id="callStatus" label="Appel à candidatures">
                  <Select id="callStatus" value={form.callStatus} onChange={set("callStatus")}>
                    <option value="OPEN">Ouvert</option>
                    <option value="CLOSED">Fermé</option>
                  </Select>
                </Field>
                <Field
                  id="callPeriod"
                  label="Période de l'appel (optionnel)"
                  help="Affichée telle quelle à côté du statut ; laissez vide tant qu'elle n'est pas arrêtée."
                >
                  <Input id="callPeriod" maxLength={200} value={form.callPeriod} onChange={set("callPeriod")} />
                </Field>
              </div>
            ),
          },
          {
            id: "textes",
            label: "Textes",
            content: (
              <div className="space-y-5">
                <Field id="englishName" label="Nom anglais (sous-titre)">
                  <Input id="englishName" maxLength={200} value={form.englishName} onChange={set("englishName")} />
                </Field>
                <Field id="importsText" label="Ce que les entreprises importent aujourd'hui">
                  <Textarea id="importsText" rows={3} maxLength={3000} value={form.importsText} onChange={set("importsText")} />
                </Field>
                <Field id="subjectsText" label="Exemples de sujets">
                  <Textarea id="subjectsText" rows={4} maxLength={3000} value={form.subjectsText} onChange={set("subjectsText")} />
                </Field>
              </div>
            ),
          },
          {
            id: "complements",
            label: "Compléments",
            content: (
              <div className="space-y-5">
                <Field id="disciplinesText" label="Filières concernées">
                  <Textarea id="disciplinesText" rows={2} maxLength={3000} value={form.disciplinesText} onChange={set("disciplinesText")} />
                </Field>
                <Field id="specialProvisions" label="Dispositions particulières (optionnel)">
                  <Textarea id="specialProvisions" rows={3} maxLength={3000} value={form.specialProvisions} onChange={set("specialProvisions")} />
                </Field>
                <FormError message={submitError} />
              </div>
            ),
          },
        ]}
      />
    </Card>
  );
}
