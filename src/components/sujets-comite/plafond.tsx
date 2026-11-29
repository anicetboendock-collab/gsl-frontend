"use client";

import { AlertTriangle, ShieldCheck } from "lucide-react";
import { type Plafond, pct } from "./api";

/** Jauge du plafond de 20 % (doc 2 §7.4, décision Q5 : calculé sur les sujets financés). */
export function PlafondCard({ plafond }: { plafond: Plafond }) {
  const part = plafond.partProjetee;
  const alerte = part >= plafond.alerte;
  const width = Math.min(100, (part / plafond.plafond) * 100);
  return (
    <section
      aria-label="Plafond des sujets validés par le Programme"
      className="min-w-0 rounded-lg border border-border bg-surface p-4"
      data-testid="plafond-programme"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">Part « validés par le Programme » parmi les sujets financés</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-foreground">
            {pct(part)} <span className="text-sm font-normal text-muted-foreground">sur un plafond de {pct(plafond.plafond)}</span>
          </p>
        </div>
        {plafond.peutValider ? (
          <span className="inline-flex items-center gap-1 text-sm text-success">
            <ShieldCheck className="h-4 w-4" aria-hidden /> {plafond.marge} décision(s) possible(s)
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-sm text-danger">
            <AlertTriangle className="h-4 w-4" aria-hidden /> Plafond atteint
          </span>
        )}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-muted" role="presentation">
        <div className={`h-full ${alerte ? "bg-warning" : "bg-primary"}`} style={{ width: `${width}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {plafond.sujetsFinances} sujet(s) financé(s), dont {plafond.programmeFinances} validé(s) par le Programme ;{" "}
        {plafond.programmeEnAttente} validé(s) par le Programme en attente de financement, comptés comme financés. Alerte à la
        Coordination Générale à {pct(plafond.alerte)}.
      </p>
    </section>
  );
}
