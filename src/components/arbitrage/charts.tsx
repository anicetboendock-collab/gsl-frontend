"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatScore, toNumber, type Decision, type DecisionAxis } from "@/lib/arbitrage";

/**
 * Couleurs de series : bleu contre rouge-orange (paire distinguee par les daltoniens,
 * contraste >= 3:1 sur la surface claire : 5.2:1 et 4.5:1) :
 * PCL = bleu du logo officiel (#0050B8, deja utilise par le tableau de
 * bord admin), IAC = rouge-orange fonce, derive du second accent de la charte.
 */
export const PCL_COLOR = "#0050b8";
export const IAC_COLOR = "#b80000";

function axesOf(decision: Decision): DecisionAxis[] {
  if (decision.axes && decision.axes.length > 0) return decision.axes;
  if (decision.iacScore === null) return [];
  const gap = (toNumber(decision.pclScoreEffective) ?? 0) - (toNumber(decision.iacScore) ?? 0);
  return [
    {
      label: "Ensemble",
      pclPercent: decision.pclScoreEffective,
      iacPercent: decision.iacScore,
      gap: String(Math.round(gap * 100) / 100),
      status: "",
      discordant: false,
    },
  ];
}

/** Libelle d'axe sur plusieurs lignes : les noms d'axes sont trop longs pour une seule ligne. */
function WrappedTick({ x = 0, y = 0, payload }: { x?: number; y?: number; payload?: { value: string } }) {
  const lines: string[] = [];
  for (const word of (payload?.value ?? "").split(" ")) {
    const last = lines[lines.length - 1];
    if (last && (last + " " + word).length <= 18) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return (
    <text x={x} y={y + 12} textAnchor="middle" fill="currentColor" fontSize={11}>
      {lines.slice(0, 3).map((line, i) => (
        <tspan key={i} x={x} dy={i === 0 ? 0 : 13}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

/**
 * Histogramme bi-axial (Cahier V3.6 §3.2) : pour chaque axe, part declaree par
 * le donneur d'ordre (PCL) face a la part constatee par les communautes (IAC),
 * sur une seule echelle 0-100 %. La ligne de reference marque le seuil de veto.
 */
export function BiAxialChart({ decision, vetoBelow = 35 }: { decision: Decision; vetoBelow?: number }) {
  const rows = axesOf(decision).map((a) => ({
    label: a.label,
    pcl: toNumber(a.pclPercent) ?? 0,
    iac: toNumber(a.iacPercent) ?? 0,
    gap: a.gap,
  }));
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">Pas de baromètre IAC pour cette décision : comparaison indisponible.</p>;
  }
  return (
    <div>
      <div className="h-72 w-full" role="img" aria-label="Comparaison des engagements déclarés (PCL) et du constat communautaire (IAC)">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 16, bottom: 4, left: 0 }} barGap={2} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={<WrappedTick />}
              className="text-muted-foreground"
              interval={0}
              height={52}
            />
            <YAxis
              domain={[0, 100]}
              tickLine={false}
              axisLine={false}
              width={52}
              tickFormatter={(v: number) => `${v} %`}
              tick={{ fill: "currentColor", fontSize: 12 }}
              className="text-muted-foreground"
            />
            <ReferenceLine y={vetoBelow} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
            <Tooltip
              cursor={{ fill: "hsl(var(--surface-muted))" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0]?.payload as (typeof rows)[number] | undefined;
                if (!row) return null;
                return (
                  <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
                    <p className="font-medium text-foreground">{row.label}</p>
                    <p className="mt-1 text-muted-foreground">Déclaré (PCL) : {formatScore(row.pcl)} %</p>
                    <p className="text-muted-foreground">Constaté (IAC) : {formatScore(row.iac)} %</p>
                    <p className="text-muted-foreground">Écart : {formatScore(row.gap)} points</p>
                  </div>
                );
              }}
            />
            <Legend
              formatter={(value: string) => (
                <span className="text-xs text-foreground">{value === "pcl" ? "Déclaré (PCL)" : "Constaté (IAC)"}</span>
              )}
            />
            <Bar dataKey="pcl" fill={PCL_COLOR} radius={[4, 4, 0, 0]} maxBarSize={36} />
            <Bar dataKey="iac" fill={IAC_COLOR} radius={[4, 4, 0, 0]} maxBarSize={36} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Ligne pointillée : seuil de veto communautaire ({vetoBelow} %). Un écart PCL − IAC ≥ 30 points déclenche la
        discordance.
      </p>
    </div>
  );
}

/** Repartition des derniers verdicts par classe A-D (une seule serie : la couleur ne code rien d'autre que la mesure). */
export function ClassDistributionChart({ byClass }: { byClass: Record<string, number> }) {
  const data = ["A", "B", "C", "D"].map((c) => ({ classe: `Classe ${c}`, total: byClass[c] ?? 0 }));
  return (
    <div className="h-64 w-full" role="img" aria-label="Répartition des entités par classe LSO">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="classe" tickLine={false} axisLine={false} tick={{ fill: "currentColor", fontSize: 12 }} className="text-muted-foreground" />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} tick={{ fill: "currentColor", fontSize: 12 }} className="text-muted-foreground" />
          <Tooltip
            cursor={{ fill: "hsl(var(--surface-muted))" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0]?.payload as (typeof data)[number] | undefined;
              if (!row) return null;
              return (
                <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
                  <p className="font-medium text-foreground">{row.classe}</p>
                  <p className="mt-0.5 text-muted-foreground">{row.total} entité(s)</p>
                </div>
              );
            }}
          />
          <Bar dataKey="total" fill={PCL_COLOR} radius={[4, 4, 0, 0]} maxBarSize={48} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Jauge horizontale 0-100 avec reperes des seuils 35 / 60 / 85 (tableau d'ecarts du regulateur). */
export function ScoreGauge({ value, color = PCL_COLOR, label }: { value: string | null; color?: string; label: string }) {
  const n = toNumber(value);
  return (
    <div className="min-w-[120px]" aria-label={`${label} : ${n === null ? "non disponible" : formatScore(n)}`}>
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium text-foreground">{formatScore(n)}</span>
      </div>
      <div className="relative mt-1 h-2 rounded-full bg-surface-muted">
        {n !== null && (
          <div className="h-2 rounded-full" style={{ width: `${Math.max(0, Math.min(100, n))}%`, backgroundColor: color }} />
        )}
        {[35, 60, 85].map((t) => (
          <span key={t} className="absolute top-[-2px] h-3 w-px bg-muted-foreground/50" style={{ left: `${t}%` }} />
        ))}
      </div>
    </div>
  );
}
