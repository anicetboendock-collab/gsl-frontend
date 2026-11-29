"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/ecoute";
import { ORIENTATION_LABELS, STAGE_LABELS, USAGE_LABELS } from "@/lib/particuliers";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

interface Person {
  id: string;
  fullName: string;
  email: string;
}
interface Summary {
  profiles: number;
  ideasPending: number;
  offersPending: number;
  authorizationsPending: number;
  cashFlowInterests: number;
  profilesList: { id: string; reference: string; fullName: string; email: string; residence: string; usages: string[]; createdAt: string }[];
}
interface Idea {
  id: string;
  sectorProvince: string;
  description: string;
  stage: string;
  status: string;
  orientation: string | null;
  author: Person;
}
interface Offer {
  id: string;
  domains: string;
  experience: string;
  status: string;
  mentor: Person;
}
interface Authorization {
  id: string;
  childName: string;
  childAgeSchool: string;
  childRelationship: string;
  status: string;
  parent: Person;
}

/** Profil Particuliers : fiches FE-GCL-PARTICULIER-2026, orientation des idées, mentors, autorisations parentales. */
export default function AdminParticuliersPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["admin-particuliers"] });
  const onError = (error: unknown) => push({ title: "Opération impossible", description: errorMessage(error), variant: "error" });
  const summary = useQuery({ queryKey: ["admin-particuliers", "summary"], queryFn: async () => (await apiClient.get<Summary>("/admin/particuliers")).data });
  const ideas = useQuery({ queryKey: ["admin-particuliers", "ideas"], queryFn: async () => (await apiClient.get<Idea[]>("/admin/particuliers/idees")).data ?? [] });
  const offers = useQuery({ queryKey: ["admin-particuliers", "offers"], queryFn: async () => (await apiClient.get<Offer[]>("/admin/particuliers/mentors")).data ?? [] });
  const auths = useQuery({
    queryKey: ["admin-particuliers", "auths"],
    queryFn: async () => (await apiClient.get<Authorization[]>("/admin/particuliers/autorisations")).data ?? [],
  });
  const act = useMutation({ mutationFn: ({ path, body }: { path: string; body: unknown }) => apiClient.post(path, body), onSuccess: refresh, onError });
  if (!summary.data) return <Spinner />;
  const s = summary.data;
  return (
    <div className="space-y-8">
      <h1 className="font-display text-2xl font-bold">Particuliers</h1>
      <div className="grid gap-4 sm:grid-cols-5">
        {[
          ["Fiches", s.profiles],
          ["Idées à orienter", s.ideasPending],
          ["Mentors en examen", s.offersPending],
          ["Autorisations à vérifier", s.authorizationsPending],
          ["« Être informé » Cash-Flow Direct", s.cashFlowInterests],
        ].map(([label, value]) => (
          <Card key={label}>
            <CardContent className="pt-6">
              <p className="text-xs uppercase text-muted-foreground">{label}</p>
              <p className="font-display text-2xl font-bold">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Idées de projet</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {(ideas.data ?? []).map((i) => (
            <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="font-medium">
                  {i.author.fullName} · {i.sectorProvince} · {STAGE_LABELS[i.stage]}
                </p>
                <p className="text-muted-foreground">{i.description}</p>
              </div>
              <Select
                aria-label="Orientation"
                value={i.orientation ?? ""}
                onChange={(e) => e.target.value && act.mutate({ path: `/admin/particuliers/idees/${i.id}/orienter`, body: { orientation: e.target.value } })}
                className="h-8 text-xs"
              >
                <option value="">Orienter vers…</option>
                {Object.entries(ORIENTATION_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Propositions de mentorat</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {(offers.data ?? []).map((o) => (
            <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>
                {o.mentor.fullName} · {o.domains} · {o.experience}
              </span>
              <span className="flex gap-2">
                <Badge>{o.status}</Badge>
                <Button size="sm" variant="outline" onClick={() => act.mutate({ path: `/admin/particuliers/mentors/${o.id}/decision`, body: { status: "ACCEPTED" } })}>
                  Retenir
                </Button>
                <Button size="sm" variant="ghost" onClick={() => act.mutate({ path: `/admin/particuliers/mentors/${o.id}/decision`, body: { status: "DECLINED" } })}>
                  Ne pas retenir
                </Button>
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Autorisations parentales (Guichet Adolescent)</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {(auths.data ?? []).map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>
                {a.parent.fullName} ({a.childRelationship}) · {a.childName} · {a.childAgeSchool}
              </span>
              <span className="flex gap-2">
                <Badge>{a.status}</Badge>
                <Button size="sm" variant="outline" onClick={() => act.mutate({ path: `/admin/particuliers/autorisations/${a.id}/decision`, body: { status: "VALIDATED" } })}>
                  Valider
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const note = window.prompt("Motif de la correction");
                    if (note) act.mutate({ path: `/admin/particuliers/autorisations/${a.id}/decision`, body: { status: "CORRECTION", note } });
                  }}
                >
                  À corriger
                </Button>
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Fiches FE-GCL-PARTICULIER-2026</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {s.profilesList.map((p) => (
            <p key={p.id} className="py-2">
              {p.reference} · {p.fullName} · {p.email} · {p.residence} · {p.usages.map((u) => USAGE_LABELS[u]).join(", ")} · {formatDate(p.createdAt)}
            </p>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
