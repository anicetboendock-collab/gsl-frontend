"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Building2, Calendar, Download, FileText, MapPin, Search, Wallet } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { RevealGroup, RevealItem } from "@/components/motion/reveal";
import { useToast } from "@/components/ui/toast";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Problematiques publiees (catalogue public : PUBLISHED + PUBLIC, guichet non sensible),
 * telles que renvoyees par `GET /problematiques?scope=public` et le detail `GET /problematiques/{id}`.
 */
export interface PublishedProblem {
  id: string;
  title: string;
  description: string;
  challenge: string;
  requiredSkills: string[] | null;
  budgetIndicative: string | number | null;
  deadline: string | null;
  location: string | null;
  createdAt: string;
  guichetId: string;
  guichet: { id: string; name: string; code: string; slug?: string };
  company: { name: string };
}

export interface ProblemDetailData extends Omit<PublishedProblem, "guichet" | "company"> {
  constraints: string | null;
  deliverables: string | null;
  status: string;
  confidentiality: string;
  guichet: { id: string; name: string; code: string; slug: string; sector?: string };
  company: { id?: string; name: string };
  documents: { document: { id: string; originalName: string; mimeType: string; confidentiality?: string } }[];
}

export function formatBudget(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  const amount = Number(value);
  if (Number.isNaN(amount)) return null;
  return `${amount.toLocaleString("fr-FR")} USD`;
}

export function formatDate(value: string | null | undefined): string | null {
  return value ? new Date(value).toLocaleDateString("fr-FR") : null;
}

export function excerpt(text: string, max = 220): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max).trimEnd()}…` : clean;
}

export function usePublishedProblems(guichetId?: string) {
  return useQuery({
    queryKey: ["problematiques", "public", guichetId ?? "all"],
    queryFn: async () => {
      const query = guichetId ? `&guichetId=${encodeURIComponent(guichetId)}` : "";
      const res = await apiClient.get<PublishedProblem[]>(`/problematiques?scope=public${query}`);
      return res.data ?? [];
    },
  });
}

export function ProblemMeta({ problem }: { problem: Pick<PublishedProblem, "deadline" | "budgetIndicative" | "location"> }) {
  const deadline = formatDate(problem.deadline);
  const budget = formatBudget(problem.budgetIndicative);
  if (!deadline && !budget && !problem.location) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
      {deadline && (
        <span className="flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5" />
          Échéance : {deadline}
        </span>
      )}
      {budget && (
        <span className="flex items-center gap-1.5">
          <Wallet className="h-3.5 w-3.5" />
          Budget indicatif : {budget}
        </span>
      )}
      {problem.location && (
        <span className="flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5" />
          {problem.location}
        </span>
      )}
    </div>
  );
}

export function SkillBadges({ skills, limit }: { skills: string[] | null; limit?: number }) {
  const list = (skills ?? []).filter(Boolean);
  if (list.length === 0) return null;
  const shown = limit ? list.slice(0, limit) : list;
  return (
    <div className="flex flex-wrap gap-1.5">
      {shown.map((skill) => (
        <Badge key={skill} tone="accent">
          {skill}
        </Badge>
      ))}
      {limit && list.length > limit && <Badge tone="muted">+{list.length - limit}</Badge>}
    </div>
  );
}

/** Carte d'une problematique publiee : entreprise, guichet, extrait, echeance, competences. */
export function PublishedProblemCard({ problem, href, actionLabel = "Voir la problématique" }: {
  problem: PublishedProblem;
  href: string;
  actionLabel?: string;
}) {
  return (
    <Link href={href} className="focus-ring block h-full rounded-2xl" data-testid="problem-card">
      <Card className="h-full transition-all hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-lg hover:shadow-primary/5">
        <CardContent className="flex h-full flex-col gap-3 p-5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="font-mono font-semibold text-kicker">{problem.guichet.code}</span>
            <span className="min-w-0 truncate text-muted-foreground">{problem.guichet.name}</span>
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold leading-snug text-foreground sm:text-lg">{problem.title}</h3>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
              <Building2 className="h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 truncate">{problem.company.name}</span>
            </p>
          </div>
          <p className="line-clamp-3 text-sm text-muted-foreground">{excerpt(problem.description)}</p>
          <SkillBadges skills={problem.requiredSkills} limit={4} />
          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-1">
            <ProblemMeta problem={problem} />
            <span className="ml-auto flex items-center gap-1 text-xs font-medium text-primary">
              {actionLabel} <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

/**
 * Catalogue filtrable (guichet + recherche plein texte) des problematiques publiees.
 * `detailHref` construit le lien de chaque carte (espace etudiant ou professeur).
 */
export function ProblemCatalog({
  detailHref,
  initialGuichetId = "",
  emptyDescription,
}: {
  detailHref: (problem: PublishedProblem) => string;
  initialGuichetId?: string;
  emptyDescription: string;
}) {
  const { data, isLoading, isError, error, refetch } = usePublishedProblems();
  const [guichetId, setGuichetId] = useState(initialGuichetId);
  const [search, setSearch] = useState("");

  const guichets = useMemo(() => {
    const map = new Map<string, PublishedProblem["guichet"]>();
    for (const problem of data ?? []) map.set(problem.guichet.id, problem.guichet);
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
  }, [data]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("fr");
    return (data ?? [])
      .filter((problem) => !guichetId || problem.guichet.id === guichetId)
      .filter((problem) => {
        if (!needle) return true;
        const haystack = [
          problem.title,
          problem.description,
          problem.challenge,
          problem.company.name,
          problem.guichet.name,
          ...(problem.requiredSkills ?? []),
        ]
          .join(" ")
          .toLocaleLowerCase("fr");
        return haystack.includes(needle);
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [data, guichetId, search]);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
        <div className="min-w-0">
          <Label htmlFor="problem-search">Rechercher</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="problem-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Titre, entreprise, compétence…"
              className="pl-9"
            />
          </div>
        </div>
        <div className="min-w-0">
          <Label htmlFor="problem-guichet">Guichet</Label>
          <Select id="problem-guichet" value={guichetId} onChange={(event) => setGuichetId(event.target.value)}>
            <option value="">Tous les guichets</option>
            {guichets.map((guichet) => (
              <option key={guichet.id} value={guichet.id}>
                {guichet.code} · {guichet.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {isError && !data ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={data && data.length > 0 ? "Aucune problématique ne correspond à votre recherche" : "Aucune problématique publiée pour le moment"}
          description={data && data.length > 0 ? "Modifiez le guichet ou les mots recherchés." : emptyDescription}
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {filtered.length} problématique{filtered.length > 1 ? "s" : ""} publiée{filtered.length > 1 ? "s" : ""}
          </p>
          <RevealGroup className="grid gap-4 md:grid-cols-2">
            {filtered.map((problem) => (
              <RevealItem key={problem.id} className="min-w-0">
                <PublishedProblemCard problem={problem} href={detailHref(problem)} />
              </RevealItem>
            ))}
          </RevealGroup>
        </>
      )}
    </div>
  );
}

function TextSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{children}</p>
      </CardContent>
    </Card>
  );
}

function PublicAttachment({ document }: { document: ProblemDetailData["documents"][number]["document"] }) {
  const { push } = useToast();
  const [loading, setLoading] = useState(false);

  async function download() {
    setLoading(true);
    try {
      const res = await apiClient.post<{ url: string }>(`/documents/${document.id}/download-link`);
      if (res.data?.url) window.open(res.data.url, "_blank", "noopener");
    } catch (error) {
      push({ title: "Téléchargement impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setLoading(false);
    }
  }

  return (
    <li className="flex min-w-0 items-center gap-2 text-sm text-foreground">
      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 truncate">{document.originalName}</span>
      <button
        type="button"
        onClick={download}
        disabled={loading}
        className="focus-ring ml-auto inline-flex shrink-0 items-center gap-1 rounded text-xs font-medium text-primary hover:underline disabled:opacity-60"
      >
        <Download className="h-3.5 w-3.5" />
        Télécharger
      </button>
    </li>
  );
}

/** Corps d'une problematique publiee (description, defi, contraintes, competences, livrables, pieces publiques). */
export function ProblemDetailSections({ problem }: { problem: ProblemDetailData }) {
  const publicDocuments = problem.documents.filter(({ document }) => document.confidentiality === "PUBLIC");
  return (
    <div className="space-y-6">
      <TextSection title="Description">{problem.description}</TextSection>
      <TextSection title="Le défi à résoudre">{problem.challenge}</TextSection>
      {problem.deliverables && <TextSection title="Livrables attendus">{problem.deliverables}</TextSection>}
      {problem.requiredSkills && problem.requiredSkills.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Compétences recherchées</CardTitle>
          </CardHeader>
          <CardContent>
            <SkillBadges skills={problem.requiredSkills} />
          </CardContent>
        </Card>
      )}
      {problem.constraints && <TextSection title="Contraintes">{problem.constraints}</TextSection>}
      {publicDocuments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Documents publics</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {publicDocuments.map(({ document }) => (
                <PublicAttachment key={document.id} document={document} />
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/** En-tete d'une problematique publiee : guichet, titre, entreprise, echeance, budget. */
export function ProblemHeader({ problem, aside }: { problem: ProblemDetailData; aside?: ReactNode }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <span className="font-mono text-xs font-semibold text-kicker">{problem.guichet.code}</span>
          <h1 className="mt-1 break-words font-display text-2xl font-bold text-foreground">{problem.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Building2 className="h-4 w-4 shrink-0" />
              {problem.company.name}
            </span>
            <span aria-hidden>·</span>
            <span>{problem.guichet.name}</span>
          </p>
        </div>
        {aside}
      </div>
      <ProblemMeta problem={problem} />
    </div>
  );
}
