"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ClipboardCheck,
  Layers,
  TrendingUp,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { RevealGroup, RevealItem } from "@/components/motion/reveal";
import {
  ClassBadge,
  EvaluationStatusBadge,
  PageHeader,
  StatCard,
  EntityLoadError,
} from "@/components/arbitrage/badges";
import {
  CreateEntityCard,
  EntityProfileCard,
  EvaluationsTable,
} from "@/components/arbitrage/entity-panels";
import { useGrid, useOwnEntity } from "@/components/arbitrage/queries";
import { formatScore, latestEvaluation, toNumber } from "@/lib/arbitrage";
import { WelcomePanel } from "@/components/dashboard/welcome-panel";
import { OwnershipRegistryCard } from "@/components/ownership-registry/mpme";
import { ToolsPanel } from "@/components/dashboard/tools-panel";
import { LoadError } from "@/components/admin-programme/kit";

const BASE = "/tableau-de-bord/pme";

export default function PmeOverviewPage() {
  const { entity, summary, isLoading, error } = useOwnEntity("SME");
  const gridQuery = useGrid("IVP");
  const { data: grid } = gridQuery;

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error) return <EntityLoadError error={error} />;

  if (!summary || !entity) {
    return (
      <div className="space-y-8">
        <WelcomePanel space="pme" />
      {/* Registre GCL de la propriete reelle (Partie F §7) : statut, prochaine echeance, action attendue. */}
      <OwnershipRegistryCard />
        <PageHeader
          title="Espace MPME et start-up"
          description="Mesurez votre Indice de Valeur Partagée (IVP) : il atteste votre contribution au contenu local auprès des donneurs d'ordre et du Programme."
        />
        <div id="fiche-entreprise" className="scroll-mt-4">
          <CreateEntityCard kind="SME" />
        </div>
        <ToolsPanel space="pme" />
      </div>
    );
  }

  const ivpEvaluations = entity.evaluations.filter((e) => e.gridCode === "IVP");
  const validated = latestEvaluation(entity.evaluations, "IVP", "VALIDATED");
  const latest = validated ?? latestEvaluation(entity.evaluations, "IVP");
  const score = toNumber(latest?.totalScore);

  return (
    <div className="space-y-8">
      <WelcomePanel space="pme" />
      {/* Registre GCL de la propriete reelle (Partie F §7) : statut, prochaine echeance, action attendue. */}
      <OwnershipRegistryCard />
      <PageHeader
        title={entity.name}
        description="Votre Indice de Valeur Partagée : score, classe, piliers et historique."
        action={
          <Link href={`${BASE}/evaluations`}>
            <Button size="lg">
              <ClipboardCheck className="h-4 w-4" /> Auto-évaluation IVP
            </Button>
          </Link>
        }
      />

      {entity.isBlocked && (
        <div className="flex items-start gap-3 rounded-xl bg-danger/10 p-4 text-sm text-danger">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            <strong>
              Compte bloqué par le disjoncteur d&apos;intégrité (IIAC &lt; 35).
            </strong>{" "}
            Aucune nouvelle évaluation n&apos;est possible. Autorité compétente
            : CENAREF / IGF.
          </p>
        </div>
      )}

      <RevealGroup className="grid auto-rows-fr gap-5 sm:grid-cols-3">
        <RevealItem>
          <StatCard
            icon={TrendingUp}
            label={validated ? "IVP validé" : "Dernier IVP (non validé)"}
            value={score === null ? "–" : `${formatScore(score)} / 100`}
          />
        </RevealItem>
        <RevealItem>
          <StatCard
            icon={Layers}
            label="Classe"
            value={
              latest?.totalScore
                ? latest.isDisqualified
                  ? "D (verrou)"
                  : latest.classification || "–"
                : "–"
            }
          />
        </RevealItem>
        <RevealItem>
          <StatCard
            icon={ClipboardCheck}
            label="Auto-évaluations IVP"
            value={ivpEvaluations.length}
            hint={
              entity.isBlocked
                ? "Compte bloqué : aucune nouvelle évaluation"
                : "Soumises, validées ou en brouillon"
            }
          />
        </RevealItem>
      </RevealGroup>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Piliers IVP</CardTitle>
              {latest && <EvaluationStatusBadge status={latest.status} />}
            </div>
            <CardDescription>
              {latest
                ? `Période ${latest.period}`
                : "Aucune évaluation IVP soumise."}
              {grid &&
                Object.keys(grid.pillarMinimums).length > 0 &&
                " · Pilier P2 (travail décent) : minimum 12 points, sinon disqualification."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {gridQuery.isError && !grid ? (
              <LoadError error={gridQuery.error} onRetry={() => void gridQuery.refetch()} />
            ) : !latest || !grid || !latest.totalScore ? (
              <EmptyState
                title="Pas encore de score"
                description="Renseignez et soumettez votre auto-évaluation IVP ; le Programme la valide ensuite."
              />
            ) : (
              <ul className="space-y-4">
                {grid.pillars.map((p) => {
                  const value = toNumber(latest.pillarScores?.[p.code]) ?? 0;
                  const max = toNumber(p.maxPoints) ?? 1;
                  return (
                    <li key={p.code}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate text-foreground">
                          <span className="font-mono text-xs font-semibold text-kicker">
                            {p.code}
                          </span>{" "}
                          {p.title}
                        </span>
                        <span className="shrink-0 font-medium">
                          {formatScore(value)} / {formatScore(max)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 rounded-full bg-surface-muted">
                        <div
                          className="h-2 rounded-full bg-primary"
                          style={{
                            width: `${Math.min(100, (value / max) * 100)}%`,
                          }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {latest?.isDisqualified && (
              <p className="mt-4 text-sm text-danger">
                Grille disqualifiée : {latest.lockReasons.join(" ; ")}
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Classes</CardTitle>
            <CardDescription>Paliers unifiés du MoU</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {(["A", "B", "C", "D"] as const).map((c) => (
              <div key={c} className="flex items-center gap-3">
                <ClassBadge value={c} />
                <span className="text-muted-foreground">
                  {c === "A"
                    ? "≥ 85"
                    : c === "B"
                      ? "60 à 84"
                      : c === "C"
                        ? "35 à 59"
                        : "< 35 ou verrou"}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <ToolsPanel space="pme" />

      <div id="fiche-entreprise" className="scroll-mt-4">
        <EntityProfileCard entity={entity} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Historique IVP</CardTitle>
        </CardHeader>
        <CardContent>
          <EvaluationsTable
            evaluations={ivpEvaluations}
            hrefFor={(id) => `${BASE}/evaluations/${id}`}
          />
        </CardContent>
      </Card>
    </div>
  );
}
