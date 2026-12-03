import type { Resultats } from "@/lib/fiches";
import { CtaLink, CtaRow, Note, Prose } from "@/components/public/ui";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";

/**
 * Indicateurs clés de la page d'accueil (cahier des charges §4.1). Mêmes données que la page /resultats
 * (GET /fiches/resultats) : aucun chiffre en dur ; sans valeur, le message de l'indicateur est affiché tel quel.
 * La méthode et les limites de chaque indicateur sont sur /resultats.
 */
export function HomeIndicateurs({ resultats }: { resultats: Resultats | null }) {
  return (
    <>
      {!resultats ? (
        <ServiceUnavailable>Les indicateurs sont momentanément indisponibles.</ServiceUnavailable>
      ) : resultats.indicateurs.length === 0 ? (
        <Prose>
          <p>Les premiers indicateurs du Programme seront publiés ici.</p>
        </Prose>
      ) : (
        <>
          <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="accueil-indicateurs">
            {resultats.indicateurs.map((indicateur) => (
              <div key={indicateur.cle} className="flex min-w-0 flex-col-reverse justify-end gap-2 rounded-lg border border-border bg-surface p-6">
                <dt className="text-[0.9375rem] text-foreground/85">{indicateur.titre}</dt>
                <dd>
                  {indicateur.valeur !== null ? (
                    <span className="font-display text-3xl font-bold text-kicker">
                      {indicateur.valeur.toLocaleString("fr-FR")}{" "}
                      <span className="text-base font-semibold text-foreground">{indicateur.unite}</span>
                    </span>
                  ) : (
                    <span className="text-base font-semibold text-foreground">{indicateur.message}</span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <Note className="mt-4">Période : {resultats.periode}</Note>
        </>
      )}
      <CtaRow className="mt-8">
        <CtaLink href="/resultats" variant="outline">
          Méthode et limites des indicateurs
        </CtaLink>
      </CtaRow>
    </>
  );
}
