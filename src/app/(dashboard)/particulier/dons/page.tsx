"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { formatDate } from "@/lib/ecoute";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/misc";
import { QueryState } from "@/components/parrains/query-state";

interface Donation {
  id: string;
  reference: string;
  amount: string;
  currency: string;
  allocation: string;
  admissibility: string | null;
  publicListing: boolean;
  createdAt: string;
}

/** « Mes dons » : fiches Contributeur santé enregistrées avec le courriel du compte (aucun paiement en ligne). */
export default function ParticulierDonsPage() {
  const query = useQuery({ queryKey: ["particulier-dons"], queryFn: async () => (await apiClient.get<Donation[]>("/particulier/dons")).data ?? [] });
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold">Mes dons</h1>
        <p className="text-sm text-muted-foreground">
          Chaque don est rattaché au dispositif choisi et suivi selon le Protocole de transparence financière (PTF-GCL-2026). Un don n&apos;est pas
          un investissement.
        </p>
      </header>
      {!query.data ? (
        <QueryState query={query} />
      ) : query.data.length === 0 ? (
        <EmptyState
          title="Aucun don enregistré avec votre courriel"
          description="Pour donner, utilisez la page « Faire un don » (fiche Contributeur santé)."
          action={
            <Link href="/is-sante" className="text-sm font-medium text-primary hover:underline">
              Faire un don
            </Link>
          }
        />
      ) : (
        <Card>
          <CardContent className="divide-y divide-border pt-2 text-sm">
            {query.data.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  {d.reference} · {formatDate(d.createdAt)} · {d.amount} {d.currency} · {d.allocation}
                </span>
                <span className="flex gap-2">
                  <Badge tone={d.admissibility === "RECEVABLE" ? "success" : "muted"}>{d.admissibility ?? "En examen"}</Badge>
                  <Badge tone="muted">{d.publicListing ? "Nom publié" : "Nom non publié"}</Badge>
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
