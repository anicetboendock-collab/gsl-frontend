"use client";

import type { ReactNode } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, Download, FileText, MessageSquareText, Wallet } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatBytes, formatDate } from "@/lib/dashboard";
import {
  DELIVERABLE_STATUS,
  OPINION_ROLE_LABELS,
  TRANCHE_STATUS,
  formatMoney,
  type Criterion,
  type Deliverable,
  type FollowUpDetail,
  type Opinion,
} from "@/lib/followup";
import { Badge } from "@/components/ui/badge";

const DOT: Record<string, string> = {
  A_VENIR: "bg-surface border-border",
  DEPOSE: "bg-primary-100 border-primary-400",
  EN_EVALUATION: "bg-accent-100 border-accent-400",
  A_CORRIGER: "bg-warning/20 border-warning",
  VALIDE: "bg-success border-success",
  REJETE: "bg-danger/20 border-danger",
};

const linkCls =
  "focus-ring inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-foreground hover:bg-surface-muted";

function ScoreList({ opinion, criteria }: { opinion: Opinion; criteria: Criterion[] }) {
  return (
    <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
      {criteria.map((c) => (
        <div key={c.code} className="flex min-w-0 justify-between gap-2">
          <dt className="min-w-0 truncate text-muted-foreground">{c.label}</dt>
          <dd className="shrink-0 font-medium tabular-nums text-foreground">
            {opinion.scores[c.code] ?? "-"}/{c.max}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function OpinionCard({ opinion, criteria }: { opinion: Opinion; criteria: Criterion[] }) {
  const tone = opinion.recommendation === "VALIDER" ? "success" : opinion.recommendation === "CORRIGER" ? "warning" : "danger";
  return (
    <li className="rounded-xl border border-border bg-surface-muted/40 p-3" data-testid={`opinion-${opinion.role}`}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium text-foreground">{opinion.roleLabel}</p>
        <Badge tone={tone}>{opinion.recommendationLabel}</Badge>
        <span className="text-xs text-muted-foreground">
          {opinion.authorName} · version {opinion.versionNumber} · {formatDate(opinion.createdAt)}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm text-foreground [overflow-wrap:anywhere]">{opinion.comment}</p>
      <ScoreList opinion={opinion} criteria={criteria} />
    </li>
  );
}

/**
 * Plan de livrables en frise : statut, echeance (retard signale), versions deposees, avis, decisions
 * du Programme et, si les montants sont visibles, tranche et versements. `renderActions` ajoute les
 * formulaires propres a l'espace (depot, avis, decision, versement).
 */
export function DeliverableTimeline({
  followUp,
  renderActions,
}: {
  followUp: FollowUpDetail;
  renderActions?: (deliverable: Deliverable) => ReactNode;
}) {
  const amounts = followUp.viewer.amountsVisible;
  const total = followUp.deliverables.length;
  return (
    <ol className="relative space-y-4" aria-label="Plan de livrables" data-testid="deliverable-timeline">
      {followUp.deliverables.map((d, index) => {
        const status = DELIVERABLE_STATUS[d.status];
        const tranche = d.trancheStatus ? TRANCHE_STATUS[d.trancheStatus] : null;
        const isLast = index === total - 1;
        return (
          <li key={d.id} className="relative pl-8 sm:pl-10" data-testid={`deliverable-${d.order}`}>
            {!isLast && <span aria-hidden className="absolute left-[11px] top-7 h-[calc(100%-0.5rem)] w-px bg-border sm:left-[15px]" />}
            <span
              aria-hidden
              className={cn(
                "absolute left-0 top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 text-[11px] font-bold sm:h-8 sm:w-8 sm:text-xs",
                DOT[d.status],
                d.status === "VALIDE" ? "text-white" : "text-foreground",
              )}
            >
              {d.status === "VALIDE" ? <CheckCircle2 className="h-4 w-4" /> : d.order}
            </span>
            <article className="min-w-0 rounded-2xl border border-border bg-surface p-4 shadow-sm">
              <header className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Livrable {d.order} sur {total} · {d.typeLabel}
                  </p>
                  <h3 className="mt-0.5 font-display text-base font-semibold text-foreground [overflow-wrap:anywhere]">{d.title}</h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={status.tone} data-testid={`deliverable-status-${d.order}`}>
                    {status.label}
                  </Badge>
                  {d.isLate && (
                    <Badge tone="danger">
                      <AlertTriangle className="h-3 w-3" aria-hidden /> En retard
                    </Badge>
                  )}
                </div>
              </header>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden /> Échéance : {formatDate(d.dueDate)}
                </span>
                {amounts && d.trancheAmount !== undefined && (
                  <span className="inline-flex items-center gap-1" data-testid={`tranche-${d.order}`}>
                    <Wallet className="h-3.5 w-3.5" aria-hidden /> Tranche : {formatMoney(d.trancheAmount, followUp.currency)}
                    {tranche && (
                      <Badge tone={tranche.tone} className="ml-1" data-testid={`tranche-status-${d.order}`}>
                        {tranche.label}
                        {d.trancheStatus === "PAYE" && d.lastPaidOn ? ` le ${formatDate(d.lastPaidOn)}` : ""}
                      </Badge>
                    )}
                  </span>
                )}
              </div>

              {d.expectedContent && <p className="mt-2 text-sm text-muted-foreground">{d.expectedContent}</p>}
              {d.correctionReason && (
                <p className="mt-2 rounded-lg bg-warning/10 px-3 py-2 text-sm text-foreground" data-testid={`correction-${d.order}`}>
                  <span className="font-medium">Correction demandée : </span>
                  {d.correctionReason}
                </p>
              )}

              {d.versions.length > 0 && (
                <section className="mt-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Versions déposées</h4>
                  <ul className="mt-1 divide-y divide-border">
                    {[...d.versions].reverse().map((v) => (
                      <li key={v.id} className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-sm text-foreground">
                            <FileText className="h-4 w-4 shrink-0 text-primary-700" aria-hidden />
                            <span className="min-w-0 truncate">
                              Version {v.number} · {v.fileName}
                            </span>
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatBytes(v.sizeBytes)} · déposée le {formatDate(v.depositedAt)}
                            {v.note ? ` · « ${v.note} »` : ""}
                          </p>
                        </div>
                        <a href={v.href} download className={linkCls} aria-label={`Télécharger la version ${v.number} de ${d.title}`}>
                          <Download className="h-3.5 w-3.5" aria-hidden /> Télécharger
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {(d.opinions.length > 0 || d.missingOpinions.length > 0) && (
                <section className="mt-3">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <MessageSquareText className="h-3.5 w-3.5" aria-hidden /> Avis des évaluateurs
                  </h4>
                  {d.missingOpinions.length > 0 && (
                    <p className="mt-1 text-xs text-warning" data-testid={`missing-opinions-${d.order}`}>
                      Avis attendu{d.missingOpinions.length > 1 ? "s" : ""} : {d.missingOpinions.map((r) => OPINION_ROLE_LABELS[r]).join(", ")}
                    </p>
                  )}
                  {d.opinions.length > 0 && (
                    <ul className="mt-2 space-y-2">
                      {d.opinions.map((o) => (
                        <OpinionCard key={o.id} opinion={o} criteria={followUp.grid.criteria} />
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {d.decisions.length > 0 && (
                <section className="mt-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Décisions du Programme</h4>
                  <ul className="mt-1 space-y-1.5">
                    {d.decisions.map((dec) => (
                      <li key={dec.id} className="text-sm text-foreground" data-testid={`decision-${d.order}`}>
                        <Badge tone={dec.outcome === "VALIDE" ? "success" : dec.outcome === "A_CORRIGER" ? "warning" : "danger"}>
                          {dec.outcomeLabel}
                        </Badge>{" "}
                        <span className="text-xs text-muted-foreground">
                          version {dec.versionNumber} · {formatDate(dec.decidedAt)}
                          {dec.newDueDate ? ` · nouvelle échéance : ${formatDate(dec.newDueDate)}` : ""}
                        </span>
                        <p className="mt-0.5 whitespace-pre-wrap [overflow-wrap:anywhere]">{dec.motivation}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {amounts && d.payments && d.payments.length > 0 && (
                <section className="mt-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Versements</h4>
                  <ul className="mt-1 divide-y divide-border text-sm">
                    {d.payments.map((p) => (
                      <li key={p.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between" data-testid="payment">
                        <div className="min-w-0">
                          <p className={cn("font-medium tabular-nums", p.kind === "CONTREPASSATION" ? "text-danger" : "text-foreground", p.isReversed && "line-through")}>
                            {formatMoney(p.amount, p.currency)}{" "}
                            <span className="font-normal text-muted-foreground">
                              {p.kind === "CONTREPASSATION" ? "contre-passation" : p.meansLabel.toLowerCase()} · {formatDate(p.paidOn)}
                              {p.reference ? ` · réf. ${p.reference}` : ""}
                            </span>
                          </p>
                          {p.reason && <p className="text-xs text-muted-foreground">Motif : {p.reason}</p>}
                        </div>
                        {p.proofHref && (
                          <a href={p.proofHref} download className={linkCls}>
                            <Download className="h-3.5 w-3.5" aria-hidden /> Preuve
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {renderActions && <div className="mt-3 empty:hidden">{renderActions(d)}</div>}
            </article>
          </li>
        );
      })}
    </ol>
  );
}
