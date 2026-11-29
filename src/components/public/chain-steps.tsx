import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { StepPictogram } from "@/components/public/illustrations";
import { STEP_ITEM, STEP_LIST, StepNumber } from "@/components/public/ui";

/**
 * « Comment ca marche » (fiche B1) : besoin → solution → validation → marche. Quatre
 * pictogrammes de la meme famille geometrique, relies par un trait qui se dessine a
 * l'entree dans la vue (CSS seul ; statique si le mouvement est reduit).
 */
const TILE = [
  "bg-primary-500 text-white",
  "bg-accent text-accent-foreground",
  "bg-flame text-white",
  "border-2 border-primary-500 bg-surface text-primary-500 dark:border-primary dark:text-primary",
] as const;

export function ChainSteps({ steps }: { steps: { title: ReactNode; text: ReactNode }[] }) {
  return (
    <div className="relative">
      {/* Trait horizontal (grand ecran) et vertical (telephone, tablette) */}
      <div aria-hidden className="absolute left-8 right-[12%] top-8 hidden h-[2px] lg:block">
        <div className="draw-x h-full w-full bg-[repeating-linear-gradient(90deg,hsl(var(--line))_0_10px,transparent_10px_16px)]" />
      </div>
      <div aria-hidden className="absolute bottom-10 left-8 top-8 w-[2px] lg:hidden">
        <div className="draw-y h-full w-full bg-[repeating-linear-gradient(180deg,hsl(var(--line))_0_10px,transparent_10px_16px)]" />
      </div>
      <ol className={cn("relative grid gap-10 lg:grid-cols-4 lg:gap-8", STEP_LIST)}>
        {steps.map((step, index) => (
          <li key={index} className={cn("flex min-w-0 gap-5 lg:block", STEP_ITEM)}>
            <span
              aria-hidden
              className={cn(
                "relative z-10 flex h-16 w-16 shrink-0 items-center justify-center rounded-md shadow-[0_0_0_6px_hsl(var(--background))]",
                TILE[index % 4],
              )}
            >
              <StepPictogram kind={(index % 4) as 0 | 1 | 2 | 3} className="h-9 w-9" />
            </span>
            <div className="min-w-0 lg:mt-7">
              <StepNumber className="font-sans text-sm font-semibold tabular-nums tracking-[0.12em] text-kicker" />
              <h3 className="mt-1.5 font-display text-xl font-bold leading-snug text-foreground">{step.title}</h3>
              <p className="mt-2.5 max-w-xs text-base leading-relaxed text-muted-foreground">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
