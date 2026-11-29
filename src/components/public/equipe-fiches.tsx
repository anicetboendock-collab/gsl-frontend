import { Mail } from "lucide-react";
import { H3 } from "@/components/public/ui";
import { equipeRuns, type EquipeGroupe } from "@/lib/equipe";

/**
 * Fiches de la page Gouvernance (« Le Conseil d'Administration », « Rencontrer notre équipe ») : photo, nom, fonction et
 * courte présentation pour les personnes dont l'accord écrit est enregistré ; sinon l'intitulé de la fonction seul (ni
 * silhouette, ni « nom à venir »). Aucun numéro ni courriel personnel : le seul contact est celui du Programme.
 */
export function EquipeGroupes({ groupes, testId }: { groupes: EquipeGroupe[]; testId: string }) {
  if (groupes.length === 0) return null;
  return (
    <div className="space-y-10" data-testid={testId}>
      {groupes.map((groupe, index) => (
        <div key={`${groupe.titre}-${index}`}>
          {groupe.titre && <H3 className="text-xl">{groupe.titre}</H3>}
          <div className={groupe.titre ? "mt-4 space-y-5" : "space-y-5"}>
            {equipeRuns(groupe).map((run, i) =>
              run.kind === "cartes" ? (
                <ul key={i} className="grid gap-5 sm:grid-cols-2">
                  {run.fiches.map((fiche) => (
                    <li
                      key={fiche.id}
                      className="flex min-w-0 gap-4 rounded-lg border border-border bg-surface p-5"
                      data-testid="equipe-fiche"
                    >
                      {fiche.personne?.photoUrl && (
                        // eslint-disable-next-line @next/next/no-img-element -- photo servie par l'API (accord écrit vérifié)
                        <img
                          src={fiche.personne.photoUrl}
                          alt={fiche.personne.nom}
                          width={96}
                          height={96}
                          loading="lazy"
                          className="h-24 w-24 shrink-0 rounded-md object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-display text-lg font-bold leading-snug text-heading">{fiche.personne?.nom}</p>
                        <p className="mt-1 text-sm font-semibold text-kicker">{fiche.fonction}</p>
                        {fiche.personne?.presentation && (
                          <p className="mt-3 whitespace-pre-line text-[0.9375rem] leading-relaxed text-foreground/85">
                            {fiche.personne.presentation}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <ul
                  key={i}
                  className="max-w-3xl list-disc space-y-1.5 pl-6 text-base leading-relaxed text-foreground/90 marker:text-kicker"
                  data-testid="equipe-intitules"
                >
                  {run.fonctions.map((fonction) => (
                    <li key={fonction}>{fonction}</li>
                  ))}
                </ul>
              ),
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Seul contact publié sur les deux sections (règle du client). */
export function EquipeContact({ contact }: { contact: string }) {
  return (
    <p className="mt-8 flex items-center gap-2 text-[0.9375rem] text-muted-foreground" data-testid="equipe-contact">
      <Mail aria-hidden className="h-4 w-4 shrink-0 text-kicker" />
      <span>
        Contact :{" "}
        <a href={`mailto:${contact}`} className="font-semibold text-primary underline underline-offset-4">
          {contact}
        </a>
      </span>
    </p>
  );
}
