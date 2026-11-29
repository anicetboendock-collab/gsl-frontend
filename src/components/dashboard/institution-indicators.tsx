"use client";

/**
 * Tableau de bord « Institutions » (dossier des contenus v3.1, Partie C) : suivi des verrous de
 * l'institution (nombres seulement) et indicateurs nationaux du Programme. Uniquement des donnees
 * agregees : aucune donnee individuelle ni information confidentielle d'entreprise ; une case de
 * moins de 3 elements est masquee (« < 3 ») par le serveur.
 */
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { PROBLEM_STATUS_LABELS } from "@/lib/status-labels";
import { formatDate } from "@/lib/dashboard";

export interface AggregateCell {
  label: string;
  value: number | null;
  masked: boolean;
}

export interface InstitutionOwnProblem {
  id: string;
  title: string;
  status: string;
  guichet: { code: string; name: string };
  isPublicInstitution: boolean;
  proposals: number;
  retained: number;
  researchProjects: number;
  validatedSolutions: number;
  createdAt: string;
}

export interface InstitutionDashboardData {
  own: {
    total: number;
    published: number;
    inReview: number;
    proposals: number;
    researchProjects: number;
    validatedSolutions: number;
    problems: InstitutionOwnProblem[];
  };
  national: {
    generatedAt: string;
    minCell: number;
    guichets: { code: string; name: string }[];
    researchProjects: {
      total: number;
      inProgress: number;
      completed: number;
      byGuichet: AggregateCell[];
      byProvince: AggregateCell[];
      byUniversity: AggregateCell[];
    };
    smes: { accompanied: number; diagnosed: number; attested: number; byClass: AggregateCell[] };
    enterprises: { created: number; jobs: number };
    subcontractingContracts: number | null;
    problems: { total: number; publicInstitutions: number; byGuichet: AggregateCell[]; byStatus: AggregateCell[] };
  };
}

export function useInstitutionDashboard() {
  return useQuery({
    queryKey: ["tableau-de-bord", "institution", "indicateurs"],
    queryFn: async () => (await apiClient.get<InstitutionDashboardData>("/tableau-de-bord/institution/indicateurs")).data!,
  });
}

export function StatTile({ label, value, hint }: { label: string; value: number | null | undefined; hint?: string }) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="font-display text-2xl font-bold text-foreground">{value == null ? "-" : value.toLocaleString("fr-FR")}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{label}</p>
        {hint && <p className="mt-1 text-xs italic text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

/** Repartition en barres horizontales (une seule mesure, une seule teinte, valeur toujours ecrite). */
export function AggregateBars({
  cells,
  names,
  testId,
}: {
  cells: AggregateCell[];
  names?: Record<string, string>;
  testId?: string;
}) {
  const max = Math.max(1, ...cells.map((c) => c.value ?? 0));
  if (cells.length === 0) return <p className="text-sm text-muted-foreground">Aucune donnée pour le moment.</p>;
  return (
    <ul className="space-y-2" data-testid={testId}>
      {cells.map((cell) => {
        const name = names?.[cell.label];
        const text = cell.masked ? "< 3" : (cell.value ?? 0).toLocaleString("fr-FR");
        return (
          <li key={cell.label} className="min-w-0" title={`${name ?? cell.label} : ${text}`}>
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="min-w-0 text-foreground [overflow-wrap:anywhere]">
                {name ? (
                  <>
                    <span className="font-mono font-semibold">{cell.label}</span> {name}
                  </>
                ) : (
                  cell.label
                )}
              </span>
              <span className="shrink-0 font-semibold tabular-nums text-foreground" data-testid="aggregate-value">
                {text}
              </span>
            </div>
            <div className="mt-1 h-2 w-full rounded-full bg-surface-muted" aria-hidden>
              {!cell.masked && (cell.value ?? 0) > 0 && (
                <div className="h-2 rounded-full bg-primary-600" style={{ width: `${((cell.value ?? 0) / max) * 100}%` }} />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const PRIVACY_NOTE =
  "Données agrégées uniquement : aucune donnée individuelle ni information confidentielle d'entreprise. Les cases de moins de 3 éléments sont masquées (« < 3 »).";

/** Indicateurs nationaux du Programme, par guichet, par province et par universite. */
export function NationalIndicators({ data }: { data: InstitutionDashboardData["national"] }) {
  const names = Object.fromEntries(data.guichets.map((g) => [g.code, g.name]));
  return (
    <div className="space-y-6" data-testid="national-indicators">
      <p className="text-xs text-muted-foreground">
        {PRIVACY_NOTE} Mise à jour : {formatDate(data.generatedAt)}.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Projets de recherche" value={data.researchProjects.total} />
        <StatTile label="MPME accompagnées" value={data.smes.accompanied} />
        <StatTile label="Emplois (entreprises créées)" value={data.enterprises.jobs} />
        <StatTile
          label="Contrats de sous-traitance"
          value={data.subcontractingContracts}
          hint={data.subcontractingContracts == null ? "Indicateur en cours de constitution." : undefined}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Projets de recherche par guichet</CardTitle>
            <CardDescription>
              {data.researchProjects.inProgress} en cours, {data.researchProjects.completed} terminés.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AggregateBars cells={data.researchProjects.byGuichet} names={names} testId="research-by-guichet" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>MPME accompagnées par classe IVP-MPME</CardTitle>
            <CardDescription>
              {data.smes.diagnosed} diagnostiquées, {data.smes.attested} titulaires d&apos;une Attestation GCL valide.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AggregateBars cells={data.smes.byClass.map((c) => ({ ...c, label: `Classe ${c.label}` }))} testId="smes-by-class" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Projets de recherche par province</CardTitle>
          </CardHeader>
          <CardContent>
            <AggregateBars cells={data.researchProjects.byProvince} testId="research-by-province" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Projets de recherche par université</CardTitle>
          </CardHeader>
          <CardContent>
            <AggregateBars cells={data.researchProjects.byUniversity} testId="research-by-university" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Verrous déposés par guichet</CardTitle>
            <CardDescription>
              {data.problems.total} verrous, dont {data.problems.publicInstitutions} déposés par des institutions publiques.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AggregateBars cells={data.problems.byGuichet} names={names} testId="problems-by-guichet" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Verrous par statut</CardTitle>
          </CardHeader>
          <CardContent>
            <AggregateBars cells={data.problems.byStatus} testId="problems-by-status" />
          </CardContent>
        </Card>
      </div>
      <p className="text-xs text-muted-foreground">
        Entreprises créées : {data.enterprises.created.toLocaleString("fr-FR")}.
      </p>
    </div>
  );
}

/** Suivi des verrous de l'institution : propositions recues, projets de recherche en cours, solutions validees. */
export function OwnProblemsFollowup({ data }: { data: InstitutionDashboardData["own"] }) {
  if (data.problems.length === 0) {
    return (
      <EmptyState
        title="Aucun verrou déposé"
        description="Déposez vos propres verrous : vos besoins deviennent des sujets de recherche et des opportunités pour les MPME congolaises."
        action={
          <Link href="/institution/verrous/nouvelle" className="font-medium text-primary-700 hover:underline">
            Déposer un verrou
          </Link>
        }
      />
    );
  }
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full min-w-[640px] text-left text-sm" data-testid="own-problems-followup">
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b border-border">
            <th className="py-2 pr-3 font-medium">Verrou</th>
            <th className="py-2 pr-3 font-medium">Statut</th>
            <th className="py-2 pr-3 text-right font-medium">Propositions reçues</th>
            <th className="py-2 pr-3 text-right font-medium">Projets en cours</th>
            <th className="py-2 text-right font-medium">Solutions validées</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {data.problems.map((p) => {
            const status = PROBLEM_STATUS_LABELS[p.status] ?? { label: p.status, tone: "default" as const };
            return (
              <tr key={p.id}>
                <td className="py-3 pr-3">
                  <Link href={`/institution/verrous/${p.id}`} className="font-medium text-foreground hover:text-primary-700 hover:underline">
                    {p.title}
                  </Link>
                  <p className="text-xs text-muted-foreground">{p.guichet.name}</p>
                </td>
                <td className="py-3 pr-3">
                  <Badge tone={status.tone}>{status.label}</Badge>
                </td>
                <td className="py-3 pr-3 text-right tabular-nums">{p.proposals}</td>
                <td className="py-3 pr-3 text-right tabular-nums">{p.researchProjects}</td>
                <td className="py-3 text-right tabular-nums">{p.validatedSolutions}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function InstitutionSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
