import Link from "next/link";
import { H3, Prose, Section } from "@/components/public/ui";
import type { GuichetDetail } from "@/lib/server-api";

/**
 * Objectifs, sous-guichets et chiffres publics d'un guichet (cahier des charges §4.1). Seuls sont comptés les éléments
 * réellement affichés sur le site : verrous publiés et ressources téléchargeables. Jamais utilisé pour un guichet sensible.
 */
export function GuichetApercu({
  guichet,
  resourceCount,
  showSubGuichets,
}: {
  guichet: GuichetDetail;
  resourceCount: number;
  showSubGuichets: boolean;
}) {
  const subGuichets = showSubGuichets ? (guichet.subGuichets ?? []) : [];
  const figures = [
    { label: "Verrous publiés", value: guichet.problems.length, href: "#verrous" },
    { label: "Ressources téléchargeables", value: resourceCount, href: undefined },
  ];
  return (
    <Section title={guichet.objectives ? "Objectifs du guichet" : "Le guichet en bref"} muted>
      <div className="space-y-8" data-testid="guichet-apercu">
        {guichet.objectives && (
          <Prose>
            <p className="whitespace-pre-line">{guichet.objectives}</p>
          </Prose>
        )}
        <dl className="grid max-w-2xl gap-4 sm:grid-cols-2">
          {figures.map((figure) => (
            <div key={figure.label} className="flex flex-col-reverse rounded-lg border border-border bg-surface p-5">
              <dt className="mt-1 text-sm text-muted-foreground">
                {figure.href ? (
                  <Link href={figure.href} className="focus-ring rounded underline underline-offset-4 hover:text-foreground">
                    {figure.label}
                  </Link>
                ) : (
                  figure.label
                )}
              </dt>
              <dd className="font-display text-display-sm font-bold text-heading">{figure.value}</dd>
            </div>
          ))}
        </dl>
        {subGuichets.length > 0 && (
          <div>
            <H3 className="mb-4">Sous-guichets</H3>
            <ul className="grid gap-4 md:grid-cols-2">
              {subGuichets.map((sub) => (
                <li key={sub.id} className="min-w-0 rounded-lg border border-border bg-surface p-5">
                  <p className="font-semibold text-foreground">{sub.name}</p>
                  {sub.description && <p className="mt-1 text-sm text-muted-foreground">{sub.description}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Section>
  );
}
