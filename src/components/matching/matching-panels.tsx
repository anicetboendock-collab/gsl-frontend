"use client";

import Link from "next/link";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Info, Sparkles, UserCheck } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  LEVEL_LABELS,
  useCandidateRecommendations,
  useProfessorSuggestions,
  type MatchingDomainSet,
  type MatchingProblem,
  type MatchingReason,
} from "@/lib/matching";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

/** Raisons d'une suggestion : ce qui explique le score (domaine, université, disponibilité...). */
export function ReasonList({ reasons }: { reasons: MatchingReason[] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Pourquoi cette suggestion">
      {reasons.map((r) => (
        <li key={r.code + r.label}>
          <Badge tone={r.points > 0 ? "primary" : "muted"} className="font-normal">
            {r.label}
            {r.points > 0 && <span className="sr-only"> ({r.points} points)</span>}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

function ScorePill({ score }: { score: number }) {
  return (
    <span className="shrink-0 rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-semibold text-primary-700" title="Score de correspondance sur 100">
      {score}
      <span className="sr-only"> sur 100</span>
      <span aria-hidden>/100</span>
    </span>
  );
}

function DomainsLine({ domains }: { domains: MatchingDomainSet }) {
  if (!domains.principal) return null;
  return (
    <p className="text-sm text-muted-foreground">
      Vos domaines : <strong className="text-foreground">{domains.principalLabel}</strong>
      {domains.othersLabels.length > 0 && <> ; {domains.othersLabels.join(", ")}</>}
      {domains.source === "profil" && " (déduits de votre profil)"}
    </p>
  );
}

function Missing({ items, href }: { items: string[]; href: string }) {
  if (items.length === 0) return null;
  return (
    <div className="flex items-start gap-2 rounded-lg bg-accent-100/60 px-3 py-2 text-sm">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-foreground" aria-hidden />
      <div>
        {items.map((m) => (
          <p key={m}>{m}</p>
        ))}
        <Link href={href} className="focus-ring mt-1 inline-flex items-center gap-1 rounded font-medium text-primary hover:underline">
          Compléter ma fiche d&apos;enregistrement <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

function ProblemSuggestion({ problem, href }: { problem: MatchingProblem; href: string }) {
  return (
    <li className="rounded-xl border border-border p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={href} className="focus-ring rounded text-sm font-semibold text-foreground hover:text-primary hover:underline">
            {problem.title}
          </Link>
          <p className="text-xs text-muted-foreground">
            {problem.guichet.code} · {problem.company.name}
          </p>
        </div>
        <ScorePill score={problem.score} />
      </div>
      <ReasonList reasons={problem.reasons} />
    </li>
  );
}

// --- Espace etudiant ou chercheur ---------------------------------------------------------------------------------

/** Tableau de bord du candidat : professeur référent, professeurs et guichets suggérés, avec leurs raisons. */
export function CandidateMatchingPanel({ base }: { base: "/etudiant" | "/chercheur" }) {
  const { data, isLoading, isError, error, refetch } = useCandidateRecommendations();
  if (isLoading) return <Skeleton className="h-48 w-full" />;
  if (isError && !data && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!data) return null;
  return (
    <Card data-testid="matching-panel">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" aria-hidden /> Suggestions pour votre parcours
        </CardTitle>
        <CardDescription>{data.method}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <DomainsLine domains={data.profile.domains} />
        <Missing items={data.profile.missing} href={data.profile.ficheHref} />

        {(data.referents?.length ?? 0) > 0 && (
          <section aria-labelledby="referent-title">
            <h3 id="referent-title" className="text-sm font-semibold text-foreground">
              Votre professeur référent
            </h3>
            <ul className="mt-2 space-y-2">
              {data.referents.map((p) => (
                <li key={p.id} className="flex flex-col gap-2 rounded-xl border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <UserCheck className="h-4 w-4 text-success" aria-hidden /> {p.fullName}
                    </p>
                    <p className="text-xs text-muted-foreground">{[p.title, p.organization].filter(Boolean).join(" · ")}</p>
                  </div>
                  <Link href={`${base}/messages`}>
                    <Button size="sm" variant="outline">
                      Écrire à mon professeur
                    </Button>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="suggested-professors">
          <h3 id="suggested-professors" className="text-sm font-semibold text-foreground">
            Professeurs référents suggérés
          </h3>
          {(data.professors?.length ?? 0) === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">Aucune suggestion pour l&apos;instant : précisez vos domaines de compétence.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {data.professors.slice(0, 3).map((p) => (
                <li key={p.id} className="rounded-xl border border-border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{p.fullName}</p>
                      <p className="text-xs text-muted-foreground">
                        {[p.title, p.organization, p.domains.slice(0, 3).join(", ")].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <ScorePill score={p.score ?? 0} />
                  </div>
                  <ReasonList reasons={p.reasons} />
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            Pour demander un encadrement, choisissez votre encadreur dans{" "}
            <Link href={`${base}/candidatures`} className="font-medium text-primary hover:underline">
              votre candidature
            </Link>
            .
          </p>
        </section>

        {(data.guichets?.length ?? 0) > 0 && (
          <section aria-labelledby="suggested-guichets">
            <h3 id="suggested-guichets" className="text-sm font-semibold text-foreground">
              Guichets correspondant à vos domaines
            </h3>
            <ul className="mt-2 grid gap-2 md:grid-cols-3">
              {data.guichets.map((g) => (
                <li key={g.id} className="rounded-xl border border-border p-3">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`${base}/problematiques?guichet=${g.id}`} className="focus-ring rounded text-sm font-semibold hover:text-primary hover:underline">
                      {g.code}
                    </Link>
                    <ScorePill score={g.score} />
                  </div>
                  <p className="text-xs text-muted-foreground">{g.name}</p>
                  <ReasonList reasons={g.reasons} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </CardContent>
    </Card>
  );
}

/** Catalogue des problématiques : « Recommandé pour vous » (candidat). */
export function RecommendedProblems({ base }: { base: "/etudiant" | "/chercheur" }) {
  const { data, isLoading, isError, error, refetch } = useCandidateRecommendations();
  if (isLoading) return <Skeleton className="h-32 w-full" />;
  if (isError && !data && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!data) return null;
  return (
    <section aria-labelledby="recommended-problems" className="rounded-2xl bg-primary-50/40 p-4 sm:p-5" data-testid="recommended-problems">
      <h2 id="recommended-problems" className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
        <Sparkles className="h-5 w-5 text-primary" aria-hidden /> Recommandé pour vous
      </h2>
      <DomainsLine domains={data.profile.domains} />
      <div className="mt-2">
        <Missing items={data.profile.missing} href={data.profile.ficheHref} />
      </div>
      {data.problems.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Aucune problématique publiée ne correspond encore à vos domaines.</p>
      ) : (
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {data.problems.slice(0, 4).map((p) => (
            <ProblemSuggestion key={p.id} problem={p} href={`${base}/problematiques/${p.id}`} />
          ))}
        </ul>
      )}
    </section>
  );
}

// --- Espace professeur ---------------------------------------------------------------------------------------------

/** Tableau de bord du professeur : étudiants et chercheurs qui cherchent un encadreur dans ses domaines. */
export function ProfessorMatchingPanel() {
  const { data, isLoading, isError, error, refetch } = useProfessorSuggestions();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  if (isLoading) return <Skeleton className="h-48 w-full" />;
  if (isError && !data && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!data) return null;

  async function signal(id: string) {
    setBusy(id);
    try {
      await apiClient.post(`/matching/professeur/candidats/${id}/disponibilite`);
      push({ title: "Disponibilité signalée", description: "Le candidat reste libre de vous choisir comme encadreur.", variant: "success" });
      queryClient.invalidateQueries({ queryKey: ["matching", "professeur"] });
    } catch (e) {
      push({ title: "Envoi impossible", description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card data-testid="professor-matching-panel">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" aria-hidden /> Étudiants et chercheurs dans vos domaines
        </CardTitle>
        <CardDescription>{data.method}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <DomainsLine domains={data.profile.domains} />
        <p className="text-sm text-muted-foreground">
          Encadrements en cours : {data.profile.currentLoad} sur {data.profile.capacity}
          {data.profile.capacityDeclared ? "" : " (capacité par défaut : précisez-la dans votre fiche)"}
        </p>
        <Missing items={data.profile.missing} href={data.profile.ficheHref} />
        {data.students.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun candidat de vos domaines ne cherche d&apos;encadreur pour le moment.</p>
        ) : (
          <ul className="space-y-2">
            {data.students.map((s) => (
              <li key={s.id} className="rounded-xl border border-border p-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {s.fullName}{" "}
                      <span className="font-normal text-muted-foreground">({s.profileType === "RESEARCHER" ? "chercheur" : "étudiant"})</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {[s.university, s.filiere, LEVEL_LABELS[s.level] ?? s.level].filter(Boolean).join(" · ")}
                    </p>
                    <p className="text-xs text-muted-foreground">{s.target}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <ScorePill score={s.score} />
                    <Button size="sm" variant="outline" disabled={s.interestSent} loading={busy === s.id} onClick={() => signal(s.id)}>
                      {s.interestSent ? "Disponibilité signalée" : "Signaler ma disponibilité"}
                    </Button>
                  </div>
                </div>
                <ReasonList reasons={s.reasons} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** Problématiques publiées dans les domaines du professeur (« Recommandé pour vous »). */
export function ProfessorRecommendedProblems() {
  const { data, isLoading, isError, error, refetch } = useProfessorSuggestions();
  if (isLoading) return <Skeleton className="h-32 w-full" />;
  if (isError && !data && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!data || data.problems.length === 0) return null;
  return (
    <section aria-labelledby="professor-recommended" className="rounded-2xl bg-primary-50/40 p-4 sm:p-5">
      <h2 id="professor-recommended" className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
        <Sparkles className="h-5 w-5 text-primary" aria-hidden /> Recommandé pour vous
      </h2>
      <DomainsLine domains={data.profile.domains} />
      <ul className="mt-3 grid gap-3 md:grid-cols-2">
        {data.problems.slice(0, 4).map((p) => (
          <ProblemSuggestion key={p.id} problem={p} href={`/professeur/problematiques/${p.id}`} />
        ))}
      </ul>
    </section>
  );
}
