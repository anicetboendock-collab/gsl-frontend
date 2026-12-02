"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/ecoute";
import { ORIENTATION_LABELS, STAGE_LABELS, USAGE_LABELS } from "@/lib/particuliers";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { ConfirmModal, QueryState, ReasonModal } from "@/components/admin-programme/kit";
import { MENTOR_OFFER_STATUS_LABELS, PARENTAL_AUTH_STATUS_LABELS, statusInfo } from "@/lib/admin-programme";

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
  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body: unknown }) => apiClient.post(path, body),
    onSuccess: () => {
      setDecision(null);
      push({ title: "Décision enregistrée", variant: "success" });
      refresh();
    },
    onError,
  });
  type Decision = { path: string; body: Record<string, unknown>; title: string; description: string; confirm: string; reason?: boolean };
  const [decision, setDecision] = useState<Decision | null>(null);
  const run = (path: string, body: Record<string, unknown>) => act.mutateAsync({ path, body }).then(() => undefined, () => undefined);
  const s = summary.data;
  if (!s) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-2xl font-bold">Particuliers</h1>
        <QueryState isLoading={summary.isLoading} error={summary.error} onRetry={() => void summary.refetch()} isEmpty emptyTitle="Aucune donnée" skeletonCount={4}>
          {null}
        </QueryState>
      </div>
    );
  }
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
          <QueryState isLoading={ideas.isLoading} error={ideas.error} onRetry={() => void ideas.refetch()} isEmpty={(ideas.data ?? []).length === 0} emptyTitle="Aucune idée de projet" emptyDescription="Les idées déposées par les particuliers apparaissent ici pour orientation." skeletonCount={1}>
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
                onChange={(e) =>
                  e.target.value &&
                  setDecision({
                    path: `/admin/particuliers/idees/${i.id}/orienter`,
                    body: { orientation: e.target.value },
                    title: "Orienter cette idée ?",
                    description: `${i.author.fullName} : « ${ORIENTATION_LABELS[e.target.value] ?? "orientation"} ».`,
                    confirm: "Confirmer l'orientation",
                  })
                }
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
          </QueryState>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Propositions de mentorat</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          <QueryState isLoading={offers.isLoading} error={offers.error} onRetry={() => void offers.refetch()} isEmpty={(offers.data ?? []).length === 0} emptyTitle="Aucune proposition de mentorat" skeletonCount={1}>
          {(offers.data ?? []).map((o) => (
            <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>
                {o.mentor.fullName} · {o.domains} · {o.experience}
              </span>
              <span className="flex gap-2">
                <Badge tone={statusInfo(MENTOR_OFFER_STATUS_LABELS, o.status).tone}>{statusInfo(MENTOR_OFFER_STATUS_LABELS, o.status).label}</Badge>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setDecision({
                      path: `/admin/particuliers/mentors/${o.id}/decision`,
                      body: { status: "ACCEPTED" },
                      title: "Retenir cette proposition ?",
                      description: `${o.mentor.fullName} · ${o.domains}`,
                      confirm: "Retenir",
                    })
                  }
                >
                  Retenir
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setDecision({
                      path: `/admin/particuliers/mentors/${o.id}/decision`,
                      body: { status: "DECLINED" },
                      title: "Ne pas retenir cette proposition ?",
                      description: `${o.mentor.fullName} · ${o.domains}`,
                      confirm: "Ne pas retenir",
                    })
                  }
                >
                  Ne pas retenir
                </Button>
              </span>
            </div>
          ))}
          </QueryState>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Autorisations parentales (Guichet Adolescent)</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          <QueryState isLoading={auths.isLoading} error={auths.error} onRetry={() => void auths.refetch()} isEmpty={(auths.data ?? []).length === 0} emptyTitle="Aucune autorisation parentale" skeletonCount={1}>
          {(auths.data ?? []).map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>
                {a.parent.fullName} ({a.childRelationship}) · {a.childName} · {a.childAgeSchool}
              </span>
              <span className="flex gap-2">
                <Badge tone={statusInfo(PARENTAL_AUTH_STATUS_LABELS, a.status).tone}>{statusInfo(PARENTAL_AUTH_STATUS_LABELS, a.status).label}</Badge>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setDecision({
                      path: `/admin/particuliers/autorisations/${a.id}/decision`,
                      body: { status: "VALIDATED" },
                      title: "Valider cette autorisation parentale ?",
                      description: `${a.parent.fullName} · ${a.childName}`,
                      confirm: "Valider l'autorisation",
                    })
                  }
                >
                  Valider
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setDecision({
                      path: `/admin/particuliers/autorisations/${a.id}/decision`,
                      body: { status: "CORRECTION" },
                      title: "Demander une correction",
                      description: `${a.parent.fullName} · ${a.childName}. Le motif est transmis au parent.`,
                      confirm: "Demander la correction",
                      reason: true,
                    })
                  }
                >
                  À corriger
                </Button>
              </span>
            </div>
          ))}
          </QueryState>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Fiches FE-GCL-PARTICULIER-2026</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {s.profilesList.length === 0 ? (
            <p className="py-2 text-muted-foreground">Aucune fiche enregistrée pour le moment.</p>
          ) : (
            s.profilesList.map((p) => (
              <p key={p.id} className="py-2">
                {p.reference} · {p.fullName} · {p.email} · {p.residence} · {p.usages.map((u) => USAGE_LABELS[u] ?? "Usage non précisé").join(", ")} · {formatDate(p.createdAt)}
              </p>
            ))
          )}
        </CardContent>
      </Card>

      <ReasonModal
        open={decision?.reason === true}
        onClose={() => setDecision(null)}
        onConfirm={(note) => (decision ? run(decision.path, { ...decision.body, note }) : undefined)}
        title={decision?.title ?? ""}
        description={decision?.description}
        confirmLabel={decision?.confirm ?? "Confirmer"}
        reasonLabel="Motif de la correction"
      />
      <ConfirmModal
        open={decision !== null && decision.reason !== true}
        onClose={() => setDecision(null)}
        onConfirm={() => (decision ? run(decision.path, decision.body) : undefined)}
        title={decision?.title ?? ""}
        description={decision?.description ?? ""}
        confirmLabel={decision?.confirm ?? "Confirmer"}
      />
    </div>
  );
}
