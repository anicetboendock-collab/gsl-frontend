"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  ECOUTE_CALLBACK_LABELS,
  ECOUTE_CHANNEL_LABELS,
  ECOUTE_SPACE_LABELS,
  ECOUTE_STATUS_LABELS,
  ECOUTE_THEME_LABELS,
  ECOUTE_TIME_LABELS,
  formatDateTime,
} from "@/lib/ecoute";
import type { OrientationResource, TeamRequestDetail } from "@/components/ecoute/team-types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { LoadError, AnnexError } from "@/components/admin-programme/kit";

export default function EcouteRequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const key = ["ecoute-team-request", id];
  const query = useQuery({ queryKey: key, queryFn: async () => (await apiClient.get<TeamRequestDetail>(`/ecoute/equipe/demandes/${id}`)).data });
  const members = useQuery({
    queryKey: ["ecoute-team-members"],
    queryFn: async () => (await apiClient.get<{ id: string; fullName: string }[]>("/ecoute/equipe/membres")).data ?? [],
  });
  const directory = useQuery({
    queryKey: ["ecoute-directory"],
    queryFn: async () => (await apiClient.get<OrientationResource[]>("/ecoute/equipe/annuaire")).data ?? [],
  });
  const [note, setNote] = useState({ kind: "INTERVIEW", content: "" });
  const [callback, setCallback] = useState({ outcome: "REACHED", note: "" });
  const [referral, setReferral] = useState({ resourceId: "", note: "" });

  const run = useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: "post" | "patch"; body: unknown }) =>
      method === "post" ? apiClient.post(path, body) : apiClient.patch(path, body),
    onSuccess: (res) => {
      queryClient.setQueryData(key, res.data);
      void queryClient.invalidateQueries({ queryKey: ["ecoute-team-requests"] });
    },
    onError: (error) => push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" }),
  });

  if (query.isError && !query.data) return <LoadError error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data) return <Spinner />;
  const r = query.data;
  const base = `/ecoute/equipe/demandes/${id}`;
  return (
    <div className="space-y-6">
      <Link href="/espace-ecoute" className="text-sm text-primary hover:underline">
        ← Demandes de soutien
      </Link>
      <header>
        <h1 className="font-display text-2xl font-bold">
          {r.reference} · {r.requester.fullName ?? r.requester.full_name}
        </h1>
        <p className="text-sm text-muted-foreground">
          {ECOUTE_SPACE_LABELS[r.space]} · reçue le {formatDateTime(r.createdAt)} · {ECOUTE_CHANNEL_LABELS[r.channel]} ·{" "}
          {ECOUTE_TIME_LABELS[r.preferredTime]} · {r.contact}
          {r.requester.email ? ` · ${r.requester.email}` : ""}
        </p>
      </header>
      {r.message && (
        <Card>
          <CardContent className="pt-6 text-sm">« {r.message} »</CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Statut et attribution</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="ecoute-status">Statut</Label>
            <Select id="ecoute-status" value={r.status} onChange={(e) => run.mutate({ path: base, method: "patch", body: { status: e.target.value } })}>
              {Object.entries(ECOUTE_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="ecoute-assign">Attribuée à</Label>
            <Select
              id="ecoute-assign"
              value={r.assignedTo?.id ?? ""}
              onChange={(e) => run.mutate({ path: base, method: "patch", body: { assignedToId: e.target.value || null } })}
            >
              <option value="">Non attribuée</option>
              {/* Personne déjà attribuée gardée affichée même si la liste de l'équipe manque. */}
              {r.assignedTo && !(members.data ?? []).some((m) => m.id === r.assignedTo?.id) && (
                <option value={r.assignedTo.id}>{r.assignedTo.fullName ?? "Personne attribuée"}</option>
              )}
              {(members.data ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName}
                </option>
              ))}
            </Select>
            <AnnexError query={members} message="La liste de l'équipe n'a pas pu être chargée." />
          </div>
          <div>
            <Label htmlFor="ecoute-theme">Thème (statistiques anonymes)</Label>
            <Select id="ecoute-theme" value={r.theme ?? ""} onChange={(e) => run.mutate({ path: base, method: "patch", body: { theme: e.target.value } })}>
              <option value="">Non renseigné</option>
              {Object.entries(ECOUTE_THEME_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Rappels</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {r.callbacks.map((c) => (
            <p key={c.id}>
              {formatDateTime(c.createdAt)} · {ECOUTE_CALLBACK_LABELS[c.outcome]} · {c.by}
              {c.note ? ` · ${c.note}` : ""}
            </p>
          ))}
          <div className="flex flex-wrap items-end gap-2">
            <Select aria-label="Résultat du rappel" value={callback.outcome} onChange={(e) => setCallback({ ...callback, outcome: e.target.value })}>
              {Object.entries(ECOUTE_CALLBACK_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
            <input
              aria-label="Note du rappel"
              className="h-10 flex-1 rounded-lg border border-border bg-surface px-3"
              value={callback.note}
              onChange={(e) => setCallback({ ...callback, note: e.target.value })}
            />
            <Button
              onClick={() => run.mutate({ path: `${base}/rappels`, method: "post", body: callback }, { onSuccess: () => setCallback({ outcome: "REACHED", note: "" }) })}
            >
              Enregistrer le rappel
            </Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Dossier de suivi</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {r.notes.map((n) => (
            <div key={n.id} className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">
                {n.kind === "PLAN" ? "Plan d'accompagnement" : "Note d'entretien"} · {formatDateTime(n.createdAt)} · {n.author}
              </p>
              <p className="mt-1 whitespace-pre-line">{n.content}</p>
            </div>
          ))}
          <div className="space-y-2">
            <Select aria-label="Type de note" value={note.kind} onChange={(e) => setNote({ ...note, kind: e.target.value })}>
              <option value="INTERVIEW">Note d&apos;entretien</option>
              <option value="PLAN">Plan d&apos;accompagnement</option>
            </Select>
            <Textarea aria-label="Contenu" rows={4} value={note.content} onChange={(e) => setNote({ ...note, content: e.target.value })} />
            <Button
              disabled={!note.content.trim()}
              onClick={() => run.mutate({ path: `${base}/notes`, method: "post", body: note }, { onSuccess: () => setNote({ kind: "INTERVIEW", content: "" }) })}
            >
              Ajouter au dossier (chiffré)
            </Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Orientations</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {r.referrals.map((x) => (
            <p key={x.id}>
              {formatDateTime(x.createdAt)} · {x.resource.name} ({x.resource.province}) · {x.by}
              {x.note ? ` · ${x.note}` : ""}
            </p>
          ))}
          <div className="flex flex-wrap items-end gap-2">
            <Select aria-label="Structure" value={referral.resourceId} onChange={(e) => setReferral({ ...referral, resourceId: e.target.value })}>
              <option value="">Choisir une structure de l&apos;annuaire</option>
              {(directory.data ?? [])
                .filter((x) => x.active)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.province} · {x.name}
                  </option>
                ))}
            </Select>
            <input
              aria-label="Note d'orientation"
              className="h-10 flex-1 rounded-lg border border-border bg-surface px-3"
              value={referral.note}
              onChange={(e) => setReferral({ ...referral, note: e.target.value })}
            />
            <Button
              disabled={!referral.resourceId}
              onClick={() => run.mutate({ path: `${base}/orientations`, method: "post", body: referral }, { onSuccess: () => setReferral({ resourceId: "", note: "" }) })}
            >
              Orienter
            </Button>
          </div>
          <AnnexError query={directory} message="L'annuaire des structures n'a pas pu être chargé." />
        </CardContent>
      </Card>
    </div>
  );
}
