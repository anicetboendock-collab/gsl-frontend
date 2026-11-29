"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatCompact, formatKpi, formatNumber, type ColorToken, type ReportBlock, type Tone } from "@/lib/tco";

/**
 * Rendu generique des blocs du rapport renvoyes par le moteur (`report`), le meme que celui
 * du PDF : aucun calcul, uniquement de la mise en forme. Graphiques en SVG en ligne (aucune
 * bibliotheque a telecharger), chacun avec `role="img"` et une description textuelle.
 */

export const colorVar = (token: ColorToken | string) => `var(--tco-${token}, var(--tco-slate))`;

function toneClasses(tone?: Tone) {
  if (tone === "ok") return "bg-success/5 text-foreground";
  if (tone === "ko") return "bg-danger/5 text-foreground";
  return "border-border bg-surface-muted/60 text-foreground";
}

function ToneIcon({ tone }: { tone?: Tone }) {
  if (tone === "ok") return <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />;
  if (tone === "ko") return <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden />;
  return <Info className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />;
}

/** Largeur reelle du conteneur : les graphiques gardent des textes lisibles a toute taille d'ecran. */
function useWidth<T extends HTMLElement>(fallback = 640) {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(Math.max(240, Math.round(el.getBoundingClientRect().width)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
      {items.map((item) => (
        <li key={item.label} className="flex min-w-0 items-center gap-1.5">
          {item.dashed ? (
            <svg width="18" height="6" aria-hidden className="shrink-0">
              <line x1="0" y1="3" x2="18" y2="3" stroke={item.color} strokeWidth="2" strokeDasharray="4 3" />
            </svg>
          ) : (
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: item.color }} aria-hidden />
          )}
          <span className="min-w-0">{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

// --- Barres empilees -----------------------------------------------------------------------

function StackedBars({ block }: { block: Extract<ReportBlock, { type: "stacked-bars" }> }) {
  const totals = block.series.map((s) => s.total ?? 0);
  const max = Math.max(1, ...totals);
  const description =
    (block.title ? `${block.title}. ` : "") +
    block.series.map((s) => `${s.label} : ${formatKpi(s.total, "USD")}`).join(" ; ") +
    ".";
  return (
    <figure className="tco-print-break">
      {block.title && <figcaption className="mb-3 text-sm font-semibold text-foreground">{block.title}</figcaption>}
      <div role="img" aria-label={description} className="space-y-3">
        {block.series.map((serie) => {
          let offset = 0;
          return (
            <div key={serie.label}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <span className={cn("font-medium text-foreground", serie.highlight && "font-semibold")}>{serie.label}</span>
                  {serie.sublabel && <span className="ml-2 text-xs text-muted-foreground">{serie.sublabel}</span>}
                </div>
                <div className="shrink-0 text-right">
                  <span className={cn("font-semibold tabular-nums", serie.highlight ? "text-success" : "text-foreground")}>
                    {formatKpi(serie.total, "USD")}
                  </span>
                </div>
              </div>
              <svg width="100%" height="18" className="mt-1 block overflow-visible" aria-hidden>
                <rect x="0" y="0" width="100%" height="18" rx="3" fill="hsl(var(--surface-muted))" />
                {block.categories.map((cat) => {
                  const value = serie.values[cat.key] ?? 0;
                  if (!(value > 0)) return null;
                  const width = (value / max) * 100;
                  const x = offset;
                  offset += width;
                  return (
                    <rect key={cat.key} x={`${x}%`} y="0" width={`${width}%`} height="18" style={{ fill: colorVar(cat.color) }}>
                      <title>{`${cat.label} : ${formatKpi(value, "USD")}`}</title>
                    </rect>
                  );
                })}
                {serie.highlight && <rect x="0" y="0" width={`${offset}%`} height="18" rx="3" fill="none" stroke="hsl(var(--foreground))" strokeWidth="1.5" />}
              </svg>
              {serie.note && <p className="mt-0.5 text-xs text-muted-foreground">{serie.note}</p>}
            </div>
          );
        })}
      </div>
      <Legend items={block.categories.map((c) => ({ label: c.label, color: colorVar(c.color) }))} />
    </figure>
  );
}

// --- Courbes ---------------------------------------------------------------------------------

function niceTicks(min: number, max: number, count = 5): number[] {
  if (!(max > min)) return [min];
  const raw = (max - min) / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) ticks.push(Math.round(v / step) * step);
  return ticks;
}

function LineChart({ block }: { block: Extract<ReportBlock, { type: "line-chart" }> }) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const height = width < 480 ? 220 : 280;
  const pad = { top: 16, right: 16, bottom: 40, left: width < 480 ? 48 : 64 };
  const xs: number[] = [];
  const ys: number[] = [0];
  for (const line of block.lines)
    for (const [x, y] of line.points) {
      xs.push(x);
      if (y !== null && Number.isFinite(y)) ys.push(y);
    }
  for (const m of block.markers) xs.push(m.x);
  for (const b of block.bands) xs.push(b.from, b.to);
  if (xs.length === 0) return null;
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs) > xMin ? Math.max(...xs) : xMin + 1;
  const yMin = Math.min(...ys);
  const yTop = Math.max(...ys) > yMin ? Math.max(...ys) : yMin + 1;
  // Axe arrondi a la graduation superieure : la courbe la plus haute reste sous un trait de grille.
  const yTicks = niceTicks(yMin, yTop, width < 480 ? 4 : 5);
  if (yTicks.length > 1 && yTicks[yTicks.length - 1]! < yTop) yTicks.push(yTicks[yTicks.length - 1]! + (yTicks[1]! - yTicks[0]!));
  const yMax = Math.max(yTicks[yTicks.length - 1] ?? yTop, yTop);
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const sx = (x: number) => pad.left + ((x - xMin) / (xMax - xMin)) * plotW;
  const sy = (y: number) => pad.top + plotH - ((y - yMin) / (yMax - yMin)) * plotH;
  const xTicks = niceTicks(xMin, xMax, width < 480 ? 4 : 7);

  const paths = block.lines.map((line) => {
    let d = "";
    let pen = false;
    for (const [x, y] of line.points) {
      if (y === null || !Number.isFinite(y)) {
        pen = false;
        continue;
      }
      d += `${pen ? "L" : "M"}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`;
      pen = true;
    }
    return { line, d };
  });

  const description =
    `Graphique : ${block.yLabel} en fonction de ${block.xLabel}. ` +
    block.lines
      .map((l) => {
        const valid = l.points.filter((p) => p[1] !== null);
        const last = valid[valid.length - 1];
        return last ? `${l.label} : ${formatNumber(last[1])} pour ${formatNumber(last[0])}` : l.label;
      })
      .join(" ; ") +
    (block.markers.length ? `. Repères : ${block.markers.map((m) => m.label).join(", ")}` : "") +
    ".";

  return (
    <figure className="tco-print-break">
      <div ref={ref} className="w-full">
        <svg width={width} height={height} role="img" aria-label={description} className="block max-w-full text-muted-foreground">
          {block.bands.map((band) => (
            <g key={`${band.from}-${band.to}`}>
              <rect
                x={sx(band.from)}
                y={pad.top}
                width={Math.max(0, sx(band.to) - sx(band.from))}
                height={plotH}
                fill="hsl(var(--primary) / 0.07)"
              />
              <text x={sx(band.from) + 4} y={pad.top + 12} fontSize="10" fill="currentColor">
                {band.label}
              </text>
            </g>
          ))}
          {yTicks.map((t) => (
            <g key={`y${t}`}>
              <line x1={pad.left} x2={width - pad.right} y1={sy(t)} y2={sy(t)} stroke="hsl(var(--border))" />
              <text x={pad.left - 6} y={sy(t) + 3} fontSize="10" textAnchor="end" fill="currentColor">
                {formatCompact(t)}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={`x${t}`} x={sx(t)} y={pad.top + plotH + 14} fontSize="10" textAnchor="middle" fill="currentColor">
              {formatCompact(t)}
            </text>
          ))}
          <line x1={pad.left} x2={width - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} stroke="hsl(var(--muted-foreground) / 0.6)" />
          {block.markers.map((m) => (
            <g key={`m${m.x}`}>
              <line x1={sx(m.x)} x2={sx(m.x)} y1={pad.top} y2={pad.top + plotH} stroke="hsl(var(--foreground) / 0.5)" strokeDasharray="3 3" />
              <text
                x={Math.min(sx(m.x) + 4, width - pad.right - 4)}
                y={pad.top + 26}
                fontSize="10"
                textAnchor={sx(m.x) > width - 80 ? "end" : "start"}
                fill="hsl(var(--foreground))"
              >
                {m.label}
              </text>
            </g>
          ))}
          {paths.map(({ line, d }) => (
            <path
              key={line.label}
              d={d}
              fill="none"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeDasharray={line.style === "dashed" ? "6 4" : undefined}
              style={{ stroke: colorVar(line.color) }}
            />
          ))}
          <text x={pad.left + plotW / 2} y={height - 6} fontSize="11" textAnchor="middle" fill="currentColor">
            {block.xLabel}
          </text>
        </svg>
      </div>
      <figcaption className="mt-1 text-xs text-muted-foreground">Ordonnée : {block.yLabel}</figcaption>
      <Legend items={block.lines.map((l) => ({ label: l.label, color: colorVar(l.color), dashed: l.style === "dashed" }))} />
    </figure>
  );
}

const GAUGE_NF = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
const formatGauge = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? "-" : GAUGE_NF.format(v));

// --- Jauge -------------------------------------------------------------------------------------

function Gauge({ block }: { block: Extract<ReportBlock, { type: "gauge" }> }) {
  const value = block.value ?? 0;
  const max = Math.max(block.max ?? 0, value, block.threshold) * (block.max ? 1 : 1.15) || 1;
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  const reached = value >= block.threshold;
  let offset = 0;
  const description = `${block.label}. Valeur ${formatGauge(block.value)}, seuil ${formatGauge(block.threshold)} : ${reached ? "seuil atteint" : "seuil non atteint"}.`;
  return (
    <figure className="tco-print-break">
      <figcaption className="text-sm text-foreground">{block.label}</figcaption>
      <div className="mt-2 flex items-center gap-3">
        <svg width="100%" height="34" role="img" aria-label={description} className="block min-w-0 flex-1 overflow-visible">
          <rect x="0" y="6" width="100%" height="16" rx="4" fill="hsl(var(--surface-muted))" />
          {block.segments.map((seg) => {
            const v = seg.value ?? 0;
            if (!(v > 0)) return null;
            const x = offset;
            offset += v;
            return (
              <rect key={seg.label} x={pct(x)} y="6" width={pct(v)} height="16" style={{ fill: colorVar(seg.color) }}>
                <title>{`${seg.label} : ${formatNumber(v)}`}</title>
              </rect>
            );
          })}
          <line x1={pct(block.threshold)} x2={pct(block.threshold)} y1="1" y2="27" stroke="hsl(var(--foreground))" strokeWidth="2" />
          <text x={pct(block.threshold)} y="34" fontSize="10" textAnchor="middle" fill="hsl(var(--muted-foreground))">
            seuil {formatGauge(block.threshold)}
          </text>
        </svg>
        <span className={cn("shrink-0 text-sm font-semibold tabular-nums", reached ? "text-success" : "text-danger")}>
          {formatGauge(block.value)}
        </span>
      </div>
      {block.segments.length > 1 && (
        <Legend items={block.segments.map((s) => ({ label: `${s.label} : ${formatGauge(s.value)}`, color: colorVar(s.color) }))} />
      )}
    </figure>
  );
}

// --- Rapport ----------------------------------------------------------------------------------

function Kpis({ block }: { block: Extract<ReportBlock, { type: "kpis" }> }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {block.items.map((item, i) => (
        <div key={`${item.label}-${i}`} className="min-w-0 rounded-xl border border-border bg-surface p-4">
          <dd
            className={cn(
              "font-display text-xl font-bold tabular-nums",
              item.tone === "ok" ? "text-success" : item.tone === "ko" ? "text-danger" : "text-foreground",
            )}
          >
            {formatKpi(item.value, item.unit)}
          </dd>
          <dt className="mt-1 text-xs text-muted-foreground">{item.label}</dt>
        </div>
      ))}
    </dl>
  );
}

function Table({ block }: { block: Extract<ReportBlock, { type: "table" }> }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="table-stack w-full text-sm">
        <thead className="bg-surface-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            {block.columns.map((c, i) => (
              <th key={`${c}-${i}`} className={cn("px-3 py-2 font-medium", i > 0 && "text-right")}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, r) => (
            <tr key={r} className="border-t border-border">
              {row.map((cell, i) =>
                i === 0 ? (
                  <td key={i} data-primary className="px-3 py-2 font-medium text-foreground">
                    {cell}
                  </td>
                ) : (
                  <td key={i} data-label={block.columns[i]} className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ReportBlockView({ block }: { block: ReportBlock }): ReactNode {
  switch (block.type) {
    case "heading":
      return <h3 className="pt-2 font-display text-base font-semibold text-foreground">{block.text}</h3>;
    case "verdict":
      return (
        <div className={cn("flex gap-3 rounded-xl border p-4", toneClasses(block.tone))} data-testid="tco-verdict">
          <ToneIcon tone={block.tone} />
          <p className="font-display text-base font-semibold leading-snug">{block.text}</p>
        </div>
      );
    case "paragraph":
      return block.tone ? (
        <div className={cn("flex gap-3 rounded-xl border p-3 text-sm", toneClasses(block.tone))}>
          <ToneIcon tone={block.tone} />
          <p>{block.text}</p>
        </div>
      ) : (
        <p className="text-sm leading-relaxed text-foreground">{block.text}</p>
      );
    case "formula":
      return (
        <p className="overflow-x-auto rounded-lg bg-surface-muted px-3 py-2 font-mono text-[13px] text-foreground [overflow-wrap:anywhere]">
          {block.text}
        </p>
      );
    case "kpis":
      return <Kpis block={block} />;
    case "table":
      return <Table block={block} />;
    case "list":
      return (
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-foreground">
          {block.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      );
    case "stacked-bars":
      return <StackedBars block={block} />;
    case "line-chart":
      return <LineChart block={block} />;
    case "gauge":
      return <Gauge block={block} />;
    case "note":
      return <p className="rounded-lg bg-accent-50 px-3 py-2 text-xs text-accent-foreground">{block.text}</p>;
    default:
      return null;
  }
}

export function TcoReport({ blocks }: { blocks: ReportBlock[] }) {
  return (
    <div className="space-y-4" data-testid="tco-report">
      {blocks.map((block, i) => (
        <ReportBlockView key={i} block={block} />
      ))}
    </div>
  );
}
