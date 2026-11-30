"use client";

import { CheckCircle2, Circle, CircleDashed, CircleDot } from "lucide-react";
import { cn } from "@/lib/cn";
import type { FollowUpDetail } from "@/lib/followup";
import { projectJourney, type JourneyState } from "@/lib/followup-logic";
import { Card, CardContent } from "@/components/ui/card";

const ICON: Record<JourneyState, typeof Circle> = {
  done: CheckCircle2,
  current: CircleDot,
  todo: Circle,
  unknown: CircleDashed,
};

const TONE: Record<JourneyState, string> = {
  done: "text-success",
  current: "text-primary-700",
  todo: "text-muted-foreground",
  unknown: "text-muted-foreground",
};

/**
 * Parcours du projet : candidature validée → projet suivi → sPME, et encadrement (mentor) en place.
 * L'affectation du mentor passe par l'accord d'encadrement de la candidature ; aucun écran n'en change après coup
 * (pas d'endpoint). Le passage en sPME n'est pas porté par l'API du suivi : la phase reste indicative.
 */
export function ProjectJourney({ followUp }: { followUp: FollowUpDetail }) {
  const phases = projectJourney(followUp);
  const mentor = followUp.supervisor;
  return (
    <Card data-testid="project-journey">
      <CardContent className="space-y-4 p-5">
        <h2 className="font-display text-base font-semibold text-foreground">
          Parcours du projet
        </h2>
        <ol
          className="grid gap-3 sm:grid-cols-3"
          aria-label="Parcours du projet"
        >
          {phases.map((phase) => {
            const Icon = ICON[phase.state];
            return (
              <li
                key={phase.id}
                className="flex min-w-0 items-start gap-2"
                aria-current={phase.state === "current" ? "step" : undefined}
                data-testid={`journey-${phase.id}`}
              >
                <Icon
                  className={cn("mt-0.5 h-5 w-5 shrink-0", TONE[phase.state])}
                  aria-hidden
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {phase.label}
                  </p>
                  <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                    {phase.detail}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
        <p
          className="border-t border-border pt-3 text-sm text-muted-foreground"
          data-testid="journey-mentor"
        >
          <span className="font-medium text-foreground">
            Mentor (encadreur) :{" "}
          </span>
          {mentor ? mentor.fullName : "aucun encadreur retenu pour ce dossier"}
          {followUp.researchCenter
            ? ` · laboratoire d'accueil : ${followUp.researchCenter.name}`
            : ""}
          {followUp.tutor
            ? ` · tuteur industriel : ${followUp.tutor.fullName}`
            : ""}
          .
        </p>
      </CardContent>
    </Card>
  );
}
