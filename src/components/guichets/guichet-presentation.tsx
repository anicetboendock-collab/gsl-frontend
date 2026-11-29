import type { GuichetSummary } from "@/lib/server-api";
import { contactHref, inscriptionHref } from "@/lib/public-links";
import { CtaLink, CtaRow, DataTable } from "@/components/public/ui";

/**
 * Presentation d'un guichet sectoriel (fiche B14 du dossier des contenus v3.1), partagee par la
 * page /guichets (une ancre par guichet) et la page de detail /guichets/[slug].
 *
 * Trois boutons par guichet : « Telecharger le TDR <SIGLE> (PDF) » (TDR officiel du pack, charge par
 * `manage.py load_guichet_tdr` ; masque seulement si aucun TDR n'est encore charge), « Appel a
 * candidatures » (fiche FE-GCL-ETUDIANT-2026, toujours affiche : le statut ouvert / ferme et la periode
 * sont indiques dans le tableau) et « Appel a problematiques » (depot de verrou et verrous publies).
 * - GCL-DSEC (dispositions particulieres) : candidatures et verrous passent par l'Incubateur.
 */
export function guichetShortCode(code: string): string {
  return code.replace(/^GCL-/, "");
}

export function guichetAnchor(code: string): string {
  return guichetShortCode(code).toLowerCase();
}

export function GuichetFacts({ guichet }: { guichet: GuichetSummary }) {
  return (
    <div className="max-w-[65ch] space-y-5 text-[1.0625rem] leading-[1.7] text-foreground/90">
      {guichet.importsText && (
        <p>
          <strong className="mb-1 block text-xs font-semibold uppercase tracking-[0.1em] text-kicker">Ce que les entreprises importent aujourd&apos;hui :</strong> {guichet.importsText}
        </p>
      )}
      {guichet.subjectsText && (
        <p>
          <strong className="mb-1 block text-xs font-semibold uppercase tracking-[0.1em] text-kicker">Exemples de sujets :</strong> {guichet.subjectsText}
        </p>
      )}
      {guichet.disciplinesText && (
        <p>
          <strong className="mb-1 block text-xs font-semibold uppercase tracking-[0.1em] text-kicker">Filières concernées :</strong> {guichet.disciplinesText}
        </p>
      )}
      {guichet.specialProvisions && (
        <p className="rounded-lg bg-accent-50 p-5 dark:bg-accent-950/40">
          <strong className="text-foreground">Dispositions particulières :</strong> {guichet.specialProvisions}
        </p>
      )}
    </div>
  );
}

function CallStatus({ guichet }: { guichet: GuichetSummary }) {
  const open = guichet.callStatus !== "CLOSED";
  return (
    <span className="mt-1 block text-xs font-medium">
      <span
        className={
          open
            ? "rounded-full bg-success/10 px-2 py-0.5 text-success"
            : "rounded-full bg-muted px-2 py-0.5 text-muted-foreground"
        }
      >
        {open ? "Ouvert" : "Fermé"}
      </span>
      {guichet.callPeriod && <span className="ml-2 text-muted-foreground">{guichet.callPeriod}</span>}
    </span>
  );
}

export function GuichetDocuments({ guichet, verrousHref }: { guichet: GuichetSummary; verrousHref: string }) {
  const short = guichetShortCode(guichet.code);
  const restricted = guichet.isSensitive;
  const callOpen = guichet.callStatus !== "CLOSED";
  return (
    <div>
      <p className="font-display text-lg font-bold text-foreground">Dans ce guichet :</p>
      <div className="mt-3">
        <DataTable
          caption={`Documents du guichet ${guichet.code}`}
          headers={["Document", "Pour qui"]}
          rows={[
            ["Termes de référence du guichet (PDF)", "Tous publics"],
            [
              <>
                Appel à candidatures
                <CallStatus guichet={guichet} />
              </>,
              "Étudiants et chercheurs",
            ],
            ["Appel à problématiques (verrous)", "Entreprises"],
          ]}
        />
      </div>
      <CtaRow className="mt-5">
        {guichet.tdrDownloadUrl && (
          <a
            href={guichet.tdrDownloadUrl}
            download
            data-tdr={short}
            className="focus-ring inline-flex min-h-11 items-center justify-center rounded-md border border-foreground/25 px-5 py-2.5 text-[0.9375rem] font-semibold transition-colors duration-200 hover:border-foreground/60 hover:bg-foreground/[0.04]"
          >
            Télécharger le TDR {short} (PDF)
          </a>
        )}
        <CtaLink
          href={restricted ? contactHref("etudiant") : inscriptionHref("etudiant")}
          variant={callOpen || restricted ? "primary" : "outline"}
        >
          Appel à candidatures
        </CtaLink>
        <CtaLink href={restricted ? contactHref("donneur-ordre") : verrousHref} variant="outline">
          Appel à problématiques
        </CtaLink>
      </CtaRow>
    </div>
  );
}
