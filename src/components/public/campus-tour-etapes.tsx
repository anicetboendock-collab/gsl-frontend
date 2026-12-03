import Link from "next/link";
import { EventList } from "@/components/public/event-list";
import { InvitationForm } from "@/components/public-forms/invitation-form";
import { DataTable, Note } from "@/components/public/ui";
import { campusTotals, type CampusStat } from "@/lib/campus-tour";
import { formatEventDate } from "@/lib/events";
import type { PublicEvent } from "@/lib/server-api";

/** Calendrier des étapes à venir ; la demande d'invitation (inscription) s'ouvre en modale sous chaque étape. */
export function CampusEtapes({ steps }: { steps: PublicEvent[] }) {
  if (steps.length === 0) return <EventList events={[]} emptyText="Les prochaines dates seront annoncées ici." />;
  return (
    <ul className="max-w-4xl space-y-8">
      {steps.map((step) => (
        <li key={step.id} className="space-y-3">
          <EventList events={[step]} emptyText="" />
          <InvitationForm
            eventId={step.id}
            eventName={step.name}
            label="Demander une invitation"
            hint={null}
            testId={`invitation-open-${step.id}`}
          />
        </li>
      ))}
    </ul>
  );
}

const LINK = "focus-ring rounded font-semibold text-primary underline-offset-4 hover:underline";

/** Étapes publiées regroupées par campus. Aucun chiffre d'inscription ou de participation (non fourni par l'API). */
export function CampusStatistiques({ stats }: { stats: CampusStat[] }) {
  if (stats.length === 0) {
    return <p className="max-w-3xl text-base text-foreground/90">Aucune étape du Campus Tour n&apos;est publiée pour le moment.</p>;
  }
  const totals = campusTotals(stats);
  const figures = [
    { label: "Campus", value: totals.campuses },
    { label: "Villes", value: totals.cities },
    { label: "Étapes à venir", value: totals.upcoming },
    { label: "Étapes passées", value: totals.past },
  ];
  return (
    <div className="space-y-6" data-testid="campus-statistiques">
      <dl className="grid max-w-4xl grid-cols-2 gap-4 sm:grid-cols-4">
        {figures.map((figure) => (
          <div key={figure.label} className="flex flex-col-reverse rounded-lg border border-border bg-surface p-4">
            <dt className="mt-1 text-sm text-muted-foreground">{figure.label}</dt>
            <dd className="font-display text-display-sm font-bold text-heading">{figure.value}</dd>
          </div>
        ))}
      </dl>
      <DataTable
        caption="Étapes du Campus Tour par campus"
        headers={["Campus", "Ville", "À venir", "Passées", "Prochaine ou dernière étape"]}
        rows={stats.map((stat) => {
          const event = stat.next ?? stat.last;
          return [
            stat.campus,
            stat.city || "Non précisée",
            stat.upcoming,
            stat.past,
            event ? (
              <Link href={`/agenda/${event.id}`} className={LINK}>
                {formatEventDate(event)}
              </Link>
            ) : (
              ""
            ),
          ];
        })}
      />
      <Note>
        Calculé à partir des étapes publiées dans l&apos;agenda. Le nombre de demandes d&apos;invitation et de participants par
        campus n&apos;est pas communiqué sur le site.
      </Note>
    </div>
  );
}
