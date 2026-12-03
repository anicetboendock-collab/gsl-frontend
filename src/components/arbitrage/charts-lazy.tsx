"use client";

import { lazy, Suspense, type ComponentProps } from "react";

/**
 * Graphiques du moteur d'arbitrage charges a la demande : recharts n'est telecharge qu'au moment ou un
 * graphique s'affiche. L'attente reserve la hauteur du graphique (pas de saut de mise en page).
 */
export { IAC_COLOR, PCL_COLOR, ScoreGauge } from "./score-gauge";

const LazyBiAxialChart = lazy(() => import("./charts").then((m) => ({ default: m.BiAxialChart })));
const LazyClassDistributionChart = lazy(() => import("./charts").then((m) => ({ default: m.ClassDistributionChart })));

export function BiAxialChart(props: ComponentProps<typeof LazyBiAxialChart>) {
  return (
    <Suspense fallback={<div className="h-72 w-full" aria-busy="true" />}>
      <LazyBiAxialChart {...props} />
    </Suspense>
  );
}

export function ClassDistributionChart(props: ComponentProps<typeof LazyClassDistributionChart>) {
  return (
    <Suspense fallback={<div className="h-64 w-full" aria-busy="true" />}>
      <LazyClassDistributionChart {...props} />
    </Suspense>
  );
}
