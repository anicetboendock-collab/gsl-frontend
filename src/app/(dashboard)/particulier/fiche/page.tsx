"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { USAGE_LABELS, type ParticulierFiche } from "@/lib/particuliers";
import { FicheEditor } from "@/components/particuliers/fiche-form";
import { QueryState } from "@/components/parrains/query-state";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

/** Fiche d'inscription FE-GCL-PARTICULIER-2026 : libellés repris de la version papier du formulaire en ligne. */
export default function ParticulierFichePage() {
  const query = useQuery({ queryKey: ["particulier-fiche"], queryFn: async () => (await apiClient.get<ParticulierFiche>("/particulier/fiche")).data });
  if (!query.data) return <QueryState query={query} />;
  const fiche = query.data;
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold">Fiche d&apos;inscription : Particuliers</h1>
        <p className="text-sm text-muted-foreground">
          FE-GCL-PARTICULIER-2026{fiche.reference ? ` · N° d'inscription : ${fiche.reference}` : ""}. Pour les personnes de 18 ans révolus,
          en RDC ou dans la diaspora. Inscription gratuite : personne n&apos;est autorisé à demander un paiement au nom du Programme.
        </p>
      </header>
      <Card>
        <CardContent className="space-y-3 pt-6 text-sm">
          <Badge tone={fiche.completed ? "success" : "warning"}>{fiche.completed ? "Fiche enregistrée" : "Fiche à compléter"}</Badge>
          {fiche.completed && (
            <p className="break-words">
              {fiche.fullName} · usages : {(fiche.usages ?? []).map((u) => USAGE_LABELS[u] ?? u).join(", ") || "-"}
            </p>
          )}
          <div>
            <FicheEditor fiche={fiche} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
