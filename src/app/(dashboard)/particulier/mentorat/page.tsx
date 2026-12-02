"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { formatDate } from "@/lib/ecoute";
import { MentorForm, type MentorOffer } from "@/components/particuliers/mentor-form";
import { QueryState } from "@/components/parrains/query-state";
import { Badge } from "@/components/ui/badge";

const STATUS: Record<string, string> = { SUBMITTED: "En examen", ACCEPTED: "Retenue", DECLINED: "Non retenue" };

/** « Mon mentorat » : engagement de confidentialité signé avant tout accès à un dossier ; aucune rémunération demandée. */
export default function ParticulierMentoratPage() {
  const query = useQuery({ queryKey: ["particulier-mentorat"], queryFn: async () => (await apiClient.get<{ offer: MentorOffer | null }>("/particulier/mentorat")).data });
  if (!query.data) return <QueryState query={query} />;
  const offer = query.data.offer;
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Mon mentorat</h1>
      {offer ? (
        <p className="text-sm">
          Proposition <Badge tone={offer.status === "ACCEPTED" ? "success" : "muted"}>{STATUS[offer.status]}</Badge> · engagement de confidentialité signé
          le {formatDate(offer.confidentialitySignedAt)}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">Vous n&apos;avez pas encore proposé vos compétences.</p>
      )}
      <MentorForm offer={offer} />
    </div>
  );
}
