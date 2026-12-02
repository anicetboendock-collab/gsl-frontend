"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { formatDate } from "@/lib/ecoute";
import { ORIENTATION_LABELS, STAGE_LABELS } from "@/lib/particuliers";
import { IdeaForm } from "@/components/particuliers/idea-form";
import { QueryState } from "@/components/parrains/query-state";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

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
  const query = useQuery({ queryKey: ["particulier-idees"], queryFn: async () => (await apiClient.get<Idea[]>("/particulier/idees")).data ?? [] });
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Mon idée et orientation</h1>
      <IdeaForm />
      {!query.data ? (
        <QueryState query={query} />
      ) : query.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune idée présentée pour l&apos;instant.</p>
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
