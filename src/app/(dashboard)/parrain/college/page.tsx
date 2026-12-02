"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate, formatDateTime } from "@/lib/ecoute";
import { COLLEGE_DOC_LABELS, downloadBlob, type CollegeDocument, type CollegeMeeting } from "@/lib/parrains";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { QueryState } from "@/components/parrains/query-state";
import { useToast } from "@/components/ui/toast";

/** Le Collège : calendrier, ordres du jour, comptes rendus, avis et réponses du Conseil d'Administration ; agenda. */
export default function ParrainCollegePage() {
  const { push } = useToast();
  const query = useQuery({
    queryKey: ["parrain-college"],
    queryFn: async () => (await apiClient.get<{ meetings: CollegeMeeting[]; documents: CollegeDocument[] }>("/parrain/college")).data,
  });
  if (!query.data) return <QueryState query={query} />;
  const download = async (d: CollegeDocument) => {
    try {
      const { blob } = await apiClient.getBlob(`/parrain/college/documents/${d.id}/fichier`);
      await downloadBlob(blob, d.fileName);
    } catch (error) {
      push({ title: "Téléchargement impossible", description: errorMessage(error), variant: "error" });
    }
  };
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Le Collège et l&apos;agenda</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Calendrier du Collège</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          {query.data.meetings.length === 0 && <p className="text-muted-foreground">Aucune réunion programmée.</p>}
          {query.data.meetings.map((m) => (
            <p key={m.id}>
              {formatDateTime(m.startsAt)} · {m.title} · {m.location}
            </p>
          ))}
          <p className="pt-2">
            Lancement, sessions du Jury Spécial (en qualité d&apos;observateur), Local Content Share Award — Trophées du Contenu Local :{" "}
            <Link href="/agenda" className="font-medium text-primary hover:underline">
              agenda du Programme
            </Link>
            .
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Documents du Collège</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {query.data.documents.length === 0 && <p className="text-muted-foreground">Aucun document publié.</p>}
          {query.data.documents.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {COLLEGE_DOC_LABELS[d.kind]} · {d.title} · {formatDate(d.publishedAt)}
              </span>
              <Button size="sm" variant="outline" onClick={() => void download(d)}>
                Télécharger
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
