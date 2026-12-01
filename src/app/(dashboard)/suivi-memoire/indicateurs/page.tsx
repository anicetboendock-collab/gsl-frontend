"use client";

import { Award, CheckCircle2, GraduationCap, Wallet } from "lucide-react";
import { formatMoney } from "@/lib/followup";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { StatTile, useOfficerIndicators } from "@/components/followup/officer-overview";

function Bars({ rows, label }: { rows: { key: string; label: string; count: number }[]; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="space-y-2" aria-label={label}>
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,10rem)_1fr_2.5rem] items-center gap-3 text-sm">
          <span className="truncate text-muted-foreground" title={r.label}>
            {r.label}
          </span>
          <span className="h-2.5 rounded-full bg-muted" aria-hidden>
            <span className="block h-2.5 rounded-full bg-primary" style={{ width: `${(r.count / max) * 100}%` }} />
          </span>
          <span className="text-right font-medium tabular-nums text-foreground">{r.count}</span>
        </li>
      ))}
    </ul>
  );
}

/** Indicateurs du Mémoire-projet : étapes, guichets, retards, livrables validés, bourses versées / prévues, issues. */
export default function SuiviMemoireIndicatorsPage() {
  const { data: k, isLoading, isError } = useOfficerIndicators();
  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError || !k) {
    return <EmptyState title="Indicateurs indisponibles" description="Les indicateurs n'ont pas pu être chargés. Actualisez la page ou réessayez plus tard." />;
  }
  const outcomes = k.outcomes.reduce((sum, o) => sum + o.count, 0);
  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Indicateurs du Mémoire-projet</h1>
        <p className="mt-1 text-sm text-muted-foreground">Données agrégées, sans information personnelle.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile icon={GraduationCap} label="Projets suivis" value={k.projectsTotal} hint={`${k.eligibleApplications} candidature(s) en attente`} />
        <StatTile
          icon={CheckCircle2}
          label="Livrables validés"
          value={`${k.validatedDeliverables} / ${k.deliverablesTotal}`}
          tone="success"
        />
        <StatTile icon={Wallet} label="Demandes de paiement" value={k.paymentRequests} tone="accent" />
        <StatTile icon={Award} label="Issues obtenues" value={outcomes} tone="warning" hint={`Taux de retard : ${Math.round(k.lateRate * 100)} %`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Projets par étape</CardTitle>
          </CardHeader>
          <CardContent>
            <Bars label="Projets par étape" rows={k.byStep.map((s) => ({ key: s.step, label: s.label, count: s.count }))} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Projets par guichet</CardTitle>
          </CardHeader>
          <CardContent>
            {k.byGuichet.length ? (
              <Bars label="Projets par guichet" rows={k.byGuichet.map((g) => ({ key: g.guichetId, label: `${g.code} · ${g.name}`, count: g.count }))} />
            ) : (
              <p className="text-sm text-muted-foreground">Aucun projet.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Bourses versées et prévues</CardTitle>
            <CardDescription>Conventions signées ; versements exécutés par le circuit de la dépense.</CardDescription>
          </CardHeader>
          <CardContent>
            {k.bourses.length ? (
              <ul className="space-y-3">
                {k.bourses.map((b) => (
                  <li key={b.currency} className="text-sm">
                    <p className="flex flex-wrap justify-between gap-2">
                      <span className="text-muted-foreground">{b.currency}</span>
                      <span className="tabular-nums text-foreground">
                        {formatMoney(b.paid, b.currency)} / {formatMoney(b.planned, b.currency)} ({Math.round(b.rate * 100)} %)
                      </span>
                    </p>
                    <span
                      className="mt-1 block h-2.5 rounded-full bg-muted"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(b.rate * 100)}
                      aria-label={`Bourses versées en ${b.currency}`}
                    >
                      <span className="block h-2.5 rounded-full bg-success" style={{ width: `${Math.min(100, b.rate * 100)}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Aucune bourse engagée.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Issues obtenues</CardTitle>
            <CardDescription>Décisions publiées par le Jury Spécial.</CardDescription>
          </CardHeader>
          <CardContent>
            {k.outcomes.length ? (
              <Bars label="Issues obtenues" rows={k.outcomes.map((o) => ({ key: o.outcome, label: o.label, count: o.count }))} />
            ) : (
              <p className="text-sm text-muted-foreground">Aucune issue publiée pour le moment.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
