"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { ECOUTE_SPACE_LABELS, formatDateTime, type EcouteWorkshop } from "@/lib/ecoute";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { LoadError } from "@/components/admin-programme/kit";

interface WorkshopDetail extends EcouteWorkshop {
  participants: { id: string; fullName: string | null; email: string | null; space: string | null; attended: boolean | null; registeredAt: string }[];
}

export default function EcouteWorkshopDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const key = ["ecoute-workshop", id];
  const query = useQuery({ queryKey: key, queryFn: async () => (await apiClient.get<WorkshopDetail>(`/ecoute/equipe/ateliers/${id}`)).data });
  const run = useMutation({
    mutationFn: ({ path, body, method }: { path: string; body: unknown; method: "post" | "patch" }) =>
      method === "post" ? apiClient.post<WorkshopDetail>(path, body) : apiClient.patch<WorkshopDetail>(path, body),
    onSuccess: (res) => {
      queryClient.setQueryData(key, res.data);
      void queryClient.invalidateQueries({ queryKey: ["ecoute-workshops"] });
    },
    onError: (error) => push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" }),
  });
  if (query.isError && !query.data) return <LoadError error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data) return <Spinner />;
  const w = query.data;
  const mark = (registrationId: string, attended: boolean) =>
    run.mutate({ path: `/ecoute/equipe/ateliers/${id}/presences`, method: "post", body: { items: [{ registrationId, attended }] } });
  return (
    <div className="space-y-6">
      <Link href="/espace-ecoute/ateliers" className="text-sm text-primary hover:underline">
        ← Ateliers et groupes de parole
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">{w.title}</h1>
          <p className="text-sm text-muted-foreground">
            {formatDateTime(w.startsAt)} · {w.location}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => run.mutate({ path: `/ecoute/equipe/ateliers/${id}`, method: "patch", body: { status: "DONE" } })}>
            Atelier tenu
          </Button>
          <Button variant="ghost" onClick={() => run.mutate({ path: `/ecoute/equipe/ateliers/${id}`, method: "patch", body: { status: "CANCELLED" } })}>
            Annuler l&apos;atelier
          </Button>
        </div>
      </header>
      <Card>
        <CardContent className="divide-y divide-border pt-2 text-sm">
          {w.participants.length === 0 && <p className="py-4 text-muted-foreground">Aucun inscrit.</p>}
          {w.participants.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <p>
                {p.fullName} · {p.email} · {p.space ? ECOUTE_SPACE_LABELS[p.space] : ""}
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant={p.attended === true ? "primary" : "outline"} onClick={() => mark(p.id, true)}>
                  Présent
                </Button>
                <Button size="sm" variant={p.attended === false ? "primary" : "outline"} onClick={() => mark(p.id, false)}>
                  Absent
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
