"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LoadError } from "@/components/admin-programme/kit";

interface InstitutionTypeState {
  institutionType: string | null;
  label: string;
  validated: boolean;
  buyerTools: boolean;
  tools: string[];
  notice: string;
}

/** Profil Institutions (dossier v7.5, p. 164-165) : autorités ou acheteurs publics, outils accessibles selon le type validé. */
export function InstitutionTypePanel() {
  const query = useQuery({
    queryKey: ["institution-type"],
    queryFn: async () => (await apiClient.get<InstitutionTypeState>("/institution/type")).data,
  });
  if (query.isError && !query.data) return <LoadError error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data) return null;
  const s = query.data;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          Institutions : {s.institutionType === "ACHETEUR_PUBLIC" ? "acheteurs publics" : "autorités"}
          <Badge tone={s.validated ? "success" : "warning"}>{s.validated ? "Type validé par l'Incubateur" : "Type en attente de validation"}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <p>{s.label}</p>
        <ul className="list-disc pl-5">
          {s.tools.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        {s.buyerTools ? (
          <Link href="/institution/tco" className="font-medium text-primary hover:underline">
            Ouvrir le calculateur TCO donneur d&apos;ordre
          </Link>
        ) : (
          <p className="text-muted-foreground">{s.notice}</p>
        )}
      </CardContent>
    </Card>
  );
}
