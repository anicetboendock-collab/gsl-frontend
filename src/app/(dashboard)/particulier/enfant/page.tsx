"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { formatDate } from "@/lib/ecoute";
import { ChildAuthorizationForm } from "@/components/particuliers/child-form";
import { QueryState } from "@/components/parrains/query-state";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Authorization {
  id: string;
  childName: string;
  childAgeSchool: string;
  childRelationship: string;
  signedAt: string;
  status: "SUBMITTED" | "VALIDATED" | "CORRECTION";
  decisionNote: string;
}
const STATUS: Record<string, string> = { SUBMITTED: "En vérification", VALIDATED: "Validée", CORRECTION: "À corriger" };

/** « Mon enfant » : autorisation écrite de participation au Guichet Adolescent « Imagine Ton Congo 2035 ». */
export default function ParticulierEnfantPage() {
  const query = useQuery({ queryKey: ["particulier-enfant"], queryFn: async () => (await apiClient.get<Authorization[]>("/particulier/enfant")).data ?? [] });
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold">Mon enfant : Guichet Adolescent</h1>
        <p className="text-sm text-muted-foreground">
          Aucun compte au nom d&apos;un mineur : le Guichet Adolescent « Imagine Ton Congo 2035 » passe par votre compte, et vous signez
          l&apos;autorisation écrite ; l&apos;enfant n&apos;a pas d&apos;identifiant propre.
        </p>
      </header>
      <ChildAuthorizationForm />
      {!query.data ? (
        <QueryState query={query} />
      ) : query.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune autorisation transmise.</p>
      ) : (
        query.data.map((a) => (
          <Card key={a.id}>
            <CardContent className="pt-6 text-sm">
              {a.childName} · {a.childAgeSchool} · {a.childRelationship} · signée le {formatDate(a.signedAt)}{" "}
              <Badge tone={a.status === "VALIDATED" ? "success" : a.status === "CORRECTION" ? "warning" : "muted"}>{STATUS[a.status]}</Badge>
              {a.decisionNote && <p className="mt-1 text-muted-foreground">{a.decisionNote}</p>}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
