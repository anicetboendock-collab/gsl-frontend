"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";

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

/**
 * Presentation publique d'un guichet (fiche B14 du dossier des contenus v1.8) et statut de son
 * appel a candidatures (« ouvert » ou « ferme », periode communiquee sur la plateforme).
 * Les textes sont ceux du dossier : ne les modifier qu'avec la validation ecrite de la direction.
 */
export function GuichetPublicContentAdmin({ guichetId, queryKey }: { guichetId: string; queryKey: readonly unknown[] }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey,
    queryFn: async () => (await apiClient.get<PublicContent & { id: string }>(`/guichets/${guichetId}`)).data ?? null,
  });
  const [form, setForm] = useState<PublicContent>(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) {
      setForm({
        englishName: data.englishName ?? "",
        importsText: data.importsText ?? "",
        subjectsText: data.subjectsText ?? "",
        disciplinesText: data.disciplinesText ?? "",
        specialProvisions: data.specialProvisions ?? "",
        callStatus: data.callStatus ?? "OPEN",
        callPeriod: data.callPeriod ?? "",
      });
    }
  }, [data]);

  const set = (key: keyof PublicContent) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await apiClient.patch(`/guichets/${guichetId}`, form);
      push({ title: "Présentation publique mise à jour", variant: "success" });
      await queryClient.invalidateQueries({ queryKey });
    } catch (error) {
      push({ title: "Mise à jour impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card data-testid="guichet-public-content-admin">
      <CardHeader>
        <CardTitle>Présentation publique et appel à candidatures</CardTitle>
        <CardDescription>
          Textes de la fiche B14 du dossier des contenus et statut de l&apos;appel à candidatures affichés sur la page
          publique du guichet.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <Label htmlFor="callStatus">Appel à candidatures</Label>
              <Select id="callStatus" value={form.callStatus} onChange={set("callStatus")}>
                <option value="OPEN">Ouvert</option>
                <option value="CLOSED">Fermé</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="callPeriod">Période de l&apos;appel (optionnel)</Label>
              <Input id="callPeriod" maxLength={200} value={form.callPeriod} onChange={set("callPeriod")} />
              <HelpText>Affichée telle quelle à côté du statut ; laissez vide tant qu&apos;elle n&apos;est pas arrêtée.</HelpText>
            </div>
          </div>
          <div>
            <Label htmlFor="englishName">Nom anglais (sous-titre)</Label>
            <Input id="englishName" maxLength={200} value={form.englishName} onChange={set("englishName")} />
          </div>
          <div>
            <Label htmlFor="importsText">Ce que les entreprises importent aujourd&apos;hui</Label>
            <Textarea id="importsText" rows={3} maxLength={3000} value={form.importsText} onChange={set("importsText")} />
          </div>
          <div>
            <Label htmlFor="subjectsText">Exemples de sujets</Label>
            <Textarea id="subjectsText" rows={4} maxLength={3000} value={form.subjectsText} onChange={set("subjectsText")} />
          </div>
          <div>
            <Label htmlFor="disciplinesText">Filières concernées</Label>
            <Textarea
              id="disciplinesText"
              rows={2}
              maxLength={3000}
              value={form.disciplinesText}
              onChange={set("disciplinesText")}
            />
          </div>
          <div>
            <Label htmlFor="specialProvisions">Dispositions particulières (optionnel)</Label>
            <Textarea
              id="specialProvisions"
              rows={3}
              maxLength={3000}
              value={form.specialProvisions}
              onChange={set("specialProvisions")}
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              Enregistrer la présentation
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
