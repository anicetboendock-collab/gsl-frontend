"use client";

import { Building2, CalendarRange, Download, FileSignature, FlaskConical, GraduationCap, UserRound, Wallet } from "lucide-react";
import { formatDate } from "@/lib/dashboard";
import { FOLLOWUP_STATUS, formatMoney, type FollowUpDetail } from "@/lib/followup";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

function Row({ icon: Icon, label, children, testId }: { icon: typeof UserRound; label: string; children: React.ReactNode; testId?: string }) {
  return (
    <div className="flex min-w-0 items-start gap-3" data-testid={testId}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" aria-hidden />
      <div className="min-w-0">
        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
        <dd className="text-sm text-foreground [overflow-wrap:anywhere]">{children}</dd>
      </div>
    </div>
  );
}

/** En-tete d'un dossier : boursier, projet, financeur, encadrement, convention et, si visibles, montants. */
export function FollowUpHeaderCard({ followUp, level = 2 }: { followUp: FollowUpDetail; level?: 1 | 2 }) {
  const Heading = level === 1 ? "h1" : "h2";
  const status = FOLLOWUP_STATUS[followUp.status];
  const pct = followUp.progress.total ? Math.round((followUp.progress.validated / followUp.progress.total) * 100) : 0;
  return (
    <Card>
      <CardContent className="space-y-5 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="font-mono text-xs font-semibold text-kicker">{followUp.guichet.code}</p>
            <Heading className="mt-1 font-display text-xl font-bold text-foreground [overflow-wrap:anywhere] sm:text-2xl">{followUp.projectTitle}</Heading>
            {followUp.technicalObjective && (
              <p className="mt-1 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">Objectif technique : </span>
                {followUp.technicalObjective}
              </p>
            )}
          </div>
          <Badge tone={status.tone} className="self-start" data-testid="follow-up-status">
            {status.label}
          </Badge>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {followUp.progress.validated} livrable{followUp.progress.validated > 1 ? "s" : ""} validé{followUp.progress.validated > 1 ? "s" : ""} sur{" "}
              {followUp.progress.total}
            </span>
            <span>{pct} %</span>
          </div>
          <div
            className="mt-1 h-2 w-full overflow-hidden rounded-full bg-surface-muted"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-label="Avancement du plan de livrables"
          >
            <div className="h-full rounded-full bg-success transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Row icon={GraduationCap} label="Boursier">
            {followUp.scholar.fullName}
            {followUp.scholar.email ? <span className="block text-xs text-muted-foreground">{followUp.scholar.email}</span> : null}
          </Row>
          <Row icon={Building2} label="Financeur" testId="follow-up-funder">
            {followUp.funder.name}
            {followUp.problem && <span className="block text-xs text-muted-foreground">Verrou : {followUp.problem.title}</span>}
          </Row>
          <Row icon={UserRound} label="Encadreur scientifique">
            {followUp.supervisor?.fullName ?? "-"}
          </Row>
          <Row icon={FlaskConical} label="Laboratoire d'accueil">
            {followUp.researchCenter ? `${followUp.researchCenter.name}${followUp.researchCenter.acronym ? ` (${followUp.researchCenter.acronym})` : ""}` : "-"}
          </Row>
          <Row icon={UserRound} label="Tuteur industriel">
            {followUp.tutor?.fullName ?? "-"}
            {followUp.tutor?.email ? <span className="block text-xs text-muted-foreground">{followUp.tutor.email}</span> : null}
          </Row>
          <Row icon={CalendarRange} label="Durée du projet">
            {formatDate(followUp.startDate)} → {formatDate(followUp.plannedEndDate)}
          </Row>
          <Row icon={FileSignature} label="Convention tripartite">
            {followUp.convention.reference ? `N° ${followUp.convention.reference}` : "Non renseignée"}
            {followUp.convention.signedAt ? ` · signée le ${formatDate(followUp.convention.signedAt)}` : ""}
            {followUp.convention.href && (
              <a href={followUp.convention.href} download className="mt-1 flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline">
                <Download className="h-3.5 w-3.5" aria-hidden /> Télécharger la convention
              </a>
            )}
          </Row>
          {followUp.viewer.amountsVisible && followUp.totalAmount !== undefined && (
            <Row icon={Wallet} label="Bourse d'amorçage" testId="follow-up-amounts">
              <span className="font-semibold tabular-nums">{formatMoney(followUp.totalAmount, followUp.currency)}</span>
              <span className="block text-xs text-muted-foreground">
                Versé : {formatMoney(followUp.paidAmount, followUp.currency)} · reste : {formatMoney(followUp.remainingAmount, followUp.currency)}
              </span>
            </Row>
          )}
        </dl>
      </CardContent>
    </Card>
  );
}
