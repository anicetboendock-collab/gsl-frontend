"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { NIVEAU_TONE, STATUT_TONE, referencePath, type LigneDocument } from "@/lib/documentaire";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { LoadError } from "@/components/admin-programme/kit";

interface EspaceReponse {
  espace: string;
  espaceLabel: string;
  documents: LigneDocument[];
}

/**
 * Espace des administrateurs : documents au statut « projet » soumis au Conseil d'Administration (filigrane « PROJET, non
 * adopté » sur chaque page) et documents adoptés destinés à cet espace. Seuls les documents que la personne connectée peut
 * lire sont listés (règle de l'API).
 */
export default function EspaceAdministrateursPage() {
  const query = useQuery({
    queryKey: ["documentaire", "espace", "ADMINISTRATEURS"],
    queryFn: async () => (await apiClient.get<EspaceReponse>("/documentaire/espaces/administrateurs")).data!,
  });
  const documents = query.data?.documents ?? [];
  const rubriques = [...new Set(documents.map((d) => d.rubriqueLabel))];

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Documents du Conseil d&apos;Administration</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Projets soumis au Conseil et dossiers de séance. Chaque consultation est inscrite au journal ; les documents strictement
          confidentiels se lisent à l&apos;écran seulement, avec votre nom en filigrane.
        </p>
      </div>
      {query.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : query.isError ? (
        <LoadError error={query.error} onRetry={() => void query.refetch()} />
      ) : documents.length === 0 ? (
        <EmptyState title="Aucun document pour le moment" description="Les projets déposés par le Secrétariat Général apparaîtront ici." />
      ) : (
        rubriques.map((rubrique) => (
          <Card key={rubrique}>
            <CardHeader>
              <CardTitle>{rubrique}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-border" data-testid="gd-espace-administrateurs">
                {documents
                  .filter((d) => d.rubriqueLabel === rubrique)
                  .map((d) => (
                    <li key={d.reference} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <Link
                          href={`/espace-administrateurs/documents/${referencePath(d.reference)}`}
                          className="font-medium text-primary underline [overflow-wrap:anywhere]"
                        >
                          {d.titre}
                        </Link>
                        <p className="font-mono text-xs text-muted-foreground">
                          {d.reference} · version {d.version}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Badge tone={NIVEAU_TONE[d.niveau]}>{d.niveauLabel}</Badge>
                        <Badge tone={STATUT_TONE[d.statut]}>{d.statutLabel}</Badge>
                      </div>
                    </li>
                  ))}
              </ul>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
