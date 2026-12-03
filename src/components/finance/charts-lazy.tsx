"use client";

import { lazy, Suspense, type ComponentProps } from "react";

/**
 * Graphiques financiers charges a la demande : recharts n'est telecharge qu'au moment ou un graphique
 * s'affiche. L'attente reserve la hauteur du graphique (pas de saut de mise en page).
 */
const LazyMonthlyChart = lazy(() => import("./charts").then((m) => ({ default: m.MonthlyChart })));
const LazyBudgetChart = lazy(() => import("./charts").then((m) => ({ default: m.BudgetChart })));

export function MonthlyChart(props: ComponentProps<typeof LazyMonthlyChart>) {
  return (
    <Suspense fallback={<div className="h-64 w-full" aria-busy="true" />}>
      <LazyMonthlyChart {...props} />
    </Suspense>
  );
}

export function BudgetChart(props: ComponentProps<typeof LazyBudgetChart>) {
  return (
    <Suspense fallback={<div style={{ height: Math.max(200, props.rows.length * 56) }} className="w-full" aria-busy="true" />}>
      <LazyBudgetChart {...props} />
    </Suspense>
  );
}
