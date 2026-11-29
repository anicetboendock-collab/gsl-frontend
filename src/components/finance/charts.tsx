"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { compactMoney, formatMoney, formatMonth, type MonthRow, type Row } from "@/lib/finance";

/**
 * Graphiques simples de l'espace partenaire et des tableaux de bord (E6) : memes conventions que
 * `components/arbitrage/charts.tsx` — deux series au plus, bleu de la charte (prevu / recu) contre
 * rouge-orange fonce (realise / decaisse), paire distinguee par les daltoniens, grille horizontale
 * discrete, valeurs exactes dans l'infobulle. Chaque graphique double un tableau de donnees.
 */
export const PLANNED_COLOR = "#0050b8";
export const ACTUAL_COLOR = "#b80000";

function MoneyTooltip({ active, payload, label, currency }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string; currency: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="font-medium text-foreground">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="mt-0.5 text-muted-foreground">
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: p.color }} aria-hidden="true" />
          {p.name} : <span className="font-medium text-foreground">{formatMoney(String(p.value), currency)}</span>
        </p>
      ))}
    </div>
  );
}

const axis = { fill: "hsl(var(--muted-foreground))", fontSize: 11 };

export function MonthlyChart({ rows, currency, withReceipts = true }: { rows: MonthRow[]; currency: string; withReceipts?: boolean }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Aucune opération sur la période.</p>;
  const data = rows.map((r) => ({ month: formatMonth(r.month), received: Number(r.received), disbursed: Number(r.disbursed) }));
  return (
    <div className="h-64 w-full" role="img" aria-label={`Évolution mensuelle ${withReceipts ? "des fonds reçus et " : ""}des décaissements, en ${currency}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="24%">
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="month" tick={axis} axisLine={{ stroke: "hsl(var(--border))" }} tickLine={false} />
          <YAxis tick={axis} axisLine={false} tickLine={false} width={48} tickFormatter={compactMoney} />
          <Tooltip cursor={{ fill: "hsl(var(--surface-muted))" }} content={<MoneyTooltip currency={currency} />} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {withReceipts && <Bar dataKey="received" name="Reçu" fill={PLANNED_COLOR} radius={[3, 3, 0, 0]} maxBarSize={22} />}
          <Bar dataKey="disbursed" name="Décaissé" fill={ACTUAL_COLOR} radius={[3, 3, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BudgetChart({ rows, currency }: { rows: Row[]; currency: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Aucun budget en vigueur.</p>;
  const data = rows.map((r) => ({ label: r.label, planned: Number(r.planned), disbursed: Number(r.disbursed) }));
  return (
    <div style={{ height: Math.max(200, data.length * 56) }} className="w-full" role="img" aria-label={`Budget prévu et réalisé par rubrique, en ${currency}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }} barGap={2} barCategoryGap={12}>
          <CartesianGrid horizontal={false} stroke="hsl(var(--border))" />
          <XAxis type="number" tick={axis} axisLine={{ stroke: "hsl(var(--border))" }} tickLine={false} tickFormatter={compactMoney} />
          <YAxis type="category" dataKey="label" width={120} tick={axis} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: "hsl(var(--surface-muted))" }} content={<MoneyTooltip currency={currency} />} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="planned" name="Prévu" fill={PLANNED_COLOR} radius={[0, 3, 3, 0]} maxBarSize={16} />
          <Bar dataKey="disbursed" name="Réalisé" fill={ACTUAL_COLOR} radius={[0, 3, 3, 0]} maxBarSize={16} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
