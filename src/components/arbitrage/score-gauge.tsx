import { formatScore, toNumber } from "@/lib/arbitrage";

/**
 * Couleurs de series : bleu contre rouge-orange (paire distinguee par les daltoniens,
 * contraste >= 3:1 sur la surface claire : 5.2:1 et 4.5:1) :
 * PCL = bleu du logo officiel (#0050B8, deja utilise par le tableau de
 * bord admin), IAC = rouge-orange fonce, derive du second accent de la charte.
 */
export const PCL_COLOR = "#0050b8";
export const IAC_COLOR = "#b80000";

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
