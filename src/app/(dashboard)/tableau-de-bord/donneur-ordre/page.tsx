"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  ClipboardList,
  PlusCircle,
  ShieldCheck,
  Users,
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
  GateBadge,
  OutcomeBadge,
  PageHeader,
  StatCard,
  EntityLoadError,
} from "@/components/arbitrage/badges";
import { BiAxialChart } from "@/components/arbitrage/charts-lazy";
import {
  CreateEntityCard,
  EntityProfileCard,
} from "@/components/arbitrage/entity-panels";
import { useOwnEntity } from "@/components/arbitrage/queries";
import { useOwnProblems } from "@/components/problems/own-problems";
import {
  LOCK_LABELS,
  formatDate,
  formatScore,
  latestEvaluation,
  type Evaluation,
} from "@/lib/arbitrage";

import { WelcomePanel } from "@/components/dashboard/welcome-panel";
import { ToolsPanel } from "@/components/dashboard/tools-panel";
import { LoadError } from "@/components/admin-programme/kit";

const BASE = "/tableau-de-bord/donneur-ordre";

function scoreOf(e: Evaluation | undefined) {
  return e?.totalScore ? `${formatScore(e.totalScore)} / 100` : "–";
}

/** Problematiques soumises par le donneur d'ordre : publiees et en cours d'examen. */
function ProblemsSummaryCard() {
  const { data, isLoading, isError, error: loadFailure, refetch } = useOwnProblems();
  const problems = data ?? [];
  const published = problems.filter((p) => p.status === "PUBLISHED").length;
  const underReview = problems.filter((p) => p.status === "SUBMITTED" || p.status === "UNDER_REVIEW").length;
  return (
    <Card data-testid="problems-summary">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-primary" />
          Problématiques
        </CardTitle>
        <CardDescription>
          Vos défis industriels soumis aux étudiants et chercheurs du programme.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <Skeleton className="h-12 w-full" />
        ) : isError && !data ? (
          <LoadError error={loadFailure} onRetry={() => void refetch()} />
        ) : (
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-muted-foreground">Publiées</dt>
              <dd className="text-2xl font-bold text-foreground">{published}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">En cours d&apos;examen</dt>
              <dd className="text-2xl font-bold text-foreground">{underReview}</dd>
            </div>
          </dl>
        )}
        <div className="flex flex-wrap gap-2">
          <Link href={`${BASE}/problematiques`}>
            <Button variant="outline" size="sm">
              Voir mes problématiques <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href={`${BASE}/problematiques/nouvelle`}>
            <Button size="sm">
              <PlusCircle className="h-4 w-4" /> Nouvelle problématique
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export default function DonneurOrdreOverviewPage() {
  const { entity, summary, isLoading, error } = useOwnEntity("PRINCIPAL");

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (error) return <EntityLoadError error={error} />;
  if (!summary || !entity) {
    return (
      <div className="space-y-8">
        <WelcomePanel space="donneur-ordre" />
        <PageHeader
          title="Espace donneur d'ordre"
          description="Licence Sociale d'Opérer (LSO) : auto-évaluation PCL, intégrité IIAC, baromètre citoyen IAC et décision motivée du Comité d'évaluation LSO du Programme."
        />
        <CreateEntityCard kind="PRINCIPAL" />
        <ToolsPanel space="donneur-ordre" />
        <ProblemsSummaryCard />
      </div>
    );
  }

  const decision = entity.decisions[0];
  const pcl = latestEvaluation(entity.evaluations, "PCL");
  const iiac = latestEvaluation(entity.evaluations, "IIAC");
  const iac = latestEvaluation(entity.evaluations, "IAC");

  return (
    <div className="space-y-8">
      <WelcomePanel space="donneur-ordre" />
      <PageHeader
        title={entity.name}
        description="Synthèse de votre Licence Sociale d'Opérer."
        action={
          <Link href={`${BASE}/evaluations`}>
            <Button size="lg">
              <ClipboardCheck className="h-4 w-4" /> Auto-évaluation PCL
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
            Aucune nouvelle évaluation n&apos;est possible. Autorité
            compétente : CENAREF / IGF.
          </p>
        </div>
      )}

      <RevealGroup className="grid auto-rows-fr gap-5 sm:grid-cols-3">
        <RevealItem>
          <StatCard
            icon={ClipboardCheck}
            label={`PCL ${pcl ? `(${pcl.period})` : ""}`}
            value={scoreOf(pcl)}
          />
        </RevealItem>
        <RevealItem>
          <StatCard
            icon={ShieldCheck}
            label="IIAC (intégrité)"
            value={scoreOf(iiac)}
            hint="Évalué par le Programme ou un auditeur invité"
          />
        </RevealItem>
        <RevealItem>
          <StatCard
            icon={Users}
            label="IAC (baromètre citoyen)"
            value={scoreOf(iac)}
            hint="Calculé à partir de la collecte"
          />
        </RevealItem>
      </RevealGroup>

      <ProblemsSummaryCard />

      <Card>
        <CardHeader>
          <CardTitle>Dernière décision LSO</CardTitle>
          <CardDescription>
            Rendue par le Comité d&apos;évaluation LSO du Programme après validation des évaluations IIAC, PCL
            et IAC.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!decision ? (
            <EmptyState
              title="Aucune décision pour le moment"
              description="Soumettez votre PCL ; le Comité d'évaluation LSO rendra la décision une fois le dossier complet."
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
              <div className="space-y-3">
                <div className="flex items-center gap-4">
                  <ClassBadge value={decision.classification} size="lg" />
                  <div>
                    <p className="text-2xl font-bold">
                      {decision.lsoScore === null
                        ? "–"
                        : formatScore(decision.lsoScore)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Score LSO · {decision.period}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <OutcomeBadge outcome={decision.outcome} />
                  <GateBadge gate={decision.integrityGate} />
                </div>
                {decision.locks.length > 0 && (
                  <ul className="space-y-1 text-sm text-danger">
                    {decision.locks.map((l) => (
                      <li key={l.code}>
                        {LOCK_LABELS[l.code]?.label ?? l.code} · {l.authority}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-muted-foreground">
                  Rendue le {formatDate(decision.decidedAt, true)}
                </p>
                <Link href={`${BASE}/decisions/${decision.id}`}>
                  <Button variant="outline" size="sm">
                    Détail et attestation <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
              <BiAxialChart decision={decision} />
            </div>
          )}
        </CardContent>
      </Card>

      <ToolsPanel space="donneur-ordre" />

      <EntityProfileCard entity={entity} />
    </div>
  );
}
