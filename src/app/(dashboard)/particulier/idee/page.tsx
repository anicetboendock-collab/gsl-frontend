"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/ecoute";
import { ORIENTATION_LABELS, STAGE_LABELS } from "@/lib/particuliers";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

interface Idea {
  id: string;
  sectorProvince: string;
  description: string;
  stage: string;
  status: "SUBMITTED" | "ORIENTED";
  orientation: string | null;
  orientationNote: string;
  createdAt: string;
}

/** « Mon idée » et « Orientation » : l'Incubateur oriente l'idée vers le Parcours MPME, un guichet sectoriel ou un Bootcamp. */
export default function ParticulierIdeePage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ sectorProvince: "", description: "", stage: "IDEE" });
  const query = useQuery({ queryKey: ["particulier-idees"], queryFn: async () => (await apiClient.get<Idea[]>("/particulier/idees")).data ?? [] });
  const submit = useMutation({
    mutationFn: () => apiClient.post("/particulier/idees", form),
    onSuccess: () => {
      setForm({ sectorProvince: "", description: "", stage: "IDEE" });
      push({ title: "Idée transmise à l'Incubateur", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["particulier-idees"] });
    },
    onError: (error) => push({ title: "Envoi impossible", description: errorMessage(error), variant: "error" }),
  });
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Mon idée et orientation</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Présenter mon idée</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              submit.mutate();
            }}
          >
            <div>
              <Label htmlFor="idea-sector">Secteur et province</Label>
              <Input id="idea-sector" required value={form.sectorProvince} onChange={(e) => setForm({ ...form, sectorProvince: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="idea-stage">Stade</Label>
              <Select id="idea-stage" value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })}>
                {Object.entries(STAGE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="idea-description">Description en quelques lignes</Label>
              <Textarea id="idea-description" required minLength={10} rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div>
              <Button type="submit" loading={submit.isPending}>
                Transmettre mon idée
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      {!query.data ? (
        <Spinner />
      ) : (
        query.data.map((i) => (
          <Card key={i.id}>
            <CardContent className="space-y-1 pt-6 text-sm">
              <p className="font-medium">
                {i.sectorProvince} · {STAGE_LABELS[i.stage]} · {formatDate(i.createdAt)}{" "}
                <Badge tone={i.status === "ORIENTED" ? "success" : "muted"}>{i.status === "ORIENTED" ? "Orientée" : "En attente d'orientation"}</Badge>
              </p>
              <p>{i.description}</p>
              {i.orientation && (
                <p className="text-primary">
                  Orientation : {ORIENTATION_LABELS[i.orientation]}
                  {i.orientationNote ? ` · ${i.orientationNote}` : ""}
                </p>
              )}
            </CardContent>
          </Card>
        ))
      )}
      <p className="text-xs text-muted-foreground">
        Un porteur d&apos;idée qui crée son entreprise est invité à ouvrir un profil MPME ; l&apos;historique du profil Particuliers est conservé.
      </p>
    </div>
  );
}
