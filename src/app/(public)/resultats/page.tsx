import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { serverApi } from "@/lib/server-api";
import { formatDateFr, type ResultatIndicateur, type Resultats } from "@/lib/fiches";
import { CtaLink, CtaRow, H3, Note, PageHero, Prose, Section } from "@/components/public/ui";
import { Badge } from "@/components/ui/badge";
import { SideIllustration } from "@/components/public/visuels";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";

/**
 * « Résultats du Programme » (analyse du 9 novembre 2026, §8) : indicateurs calculés à partir des données de la
 * plateforme (GET /fiches/resultats, calcul mis en cache), chacun avec sa période, sa méthode, ses limites et sa source.
 * Aucun chiffre inventé : sans donnée, « Données en cours de constitution » ; aucun montant (note GCL-SITE-2026-11-TRA :
 * le budget du Programme est réservé aux donateurs, partenaires et autorités, dans l'espace partenaire). Emplacement du
 * rapport annuel de résultats (décision de la Coordination Générale du 12 novembre 2026) : publié après l'audit.
 */
export const metadata: Metadata = pageMetadata({
  title: "Résultats du Programme",
  description:
    "Les résultats du Programme mesurés sur la plateforme : besoins d'acheteurs documentés, MPME évaluées et qualifiées, mises en relation, solutions validées, projets obtenus, délais. Avec la méthode et les limites de chaque indicateur.",
  path: "/resultats",
});

const STATUS: Record<ResultatIndicateur["statut"], { label: string; tone: "success" | "accent" | "muted" }> = {
  PUBLIE: { label: "Publié", tone: "success" },
  EN_CONSTITUTION: { label: "Données en cours de constitution", tone: "accent" },
  A_VENIR: { label: "Publication à venir", tone: "muted" },
};

function IndicatorCard({ indicator }: { indicator: ResultatIndicateur }) {
  const status = STATUS[indicator.statut];
  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface p-6" data-indicateur={indicator.cle} aria-labelledby={`ind-${indicator.cle}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <H3 id={`ind-${indicator.cle}`} className="text-xl">
          {indicator.titre}
        </H3>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      {indicator.valeur !== null ? (
        <p className="font-display text-[clamp(1.75rem,2.4vw,2.3rem)] font-bold leading-tight text-kicker">
          {indicator.valeur.toLocaleString("fr-FR")} <span className="text-base font-semibold text-foreground">{indicator.unite}</span>
        </p>
      ) : (
        <p className="text-base font-semibold text-foreground">{indicator.message}</p>
      )}
      {indicator.details.length > 0 && (
        <dl className="grid gap-1.5 text-sm">
          {indicator.details.map((d) => (
            <div key={d.label} className="flex flex-wrap justify-between gap-x-4 border-b border-border/60 pb-1.5">
              <dt className="min-w-0 text-foreground/85">{d.label}</dt>
              <dd className="font-semibold text-foreground">{d.valeur !== null ? d.valeur.toLocaleString("fr-FR") : "En cours de constitution"}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-auto space-y-2 text-sm leading-relaxed">
        <p>
          <strong className="text-foreground">Méthode : </strong>
          <span className="text-foreground/85">{indicator.methode}</span>
        </p>
        <p>
          <strong className="text-foreground">Limites : </strong>
          <span className="text-foreground/85">{indicator.limites}</span>
        </p>
        <p className="text-xs text-muted-foreground">Source : {indicator.source}</p>
      </div>
    </article>
  );
}

export default async function ResultatsPage() {
  const data = await serverApi<Resultats>("/fiches/resultats").catch(() => null);
  return (
    <>
      <PageHero
        title="Résultats du Programme"
        lead="Mesurer les résultats, pas seulement la fréquentation."
        intro={
          <p>
            Ces indicateurs suivent le parcours, du besoin d&apos;un acheteur jusqu&apos;au contrat. Ils sont calculés à partir des
            données enregistrées sur la plateforme et publiés avec leur période, leur méthode et leurs limites. Lorsqu&apos;une
            donnée n&apos;existe pas encore, nous l&apos;indiquons plutôt que d&apos;afficher un chiffre.
          </p>
        }
      />

      <Section title="Période et périmètre" layout="stack">
        {data ? (
          <dl className="grid max-w-4xl gap-3 text-[0.9375rem] sm:grid-cols-2">
            <div>
              <dt className="font-semibold text-foreground">Période</dt>
              <dd className="text-foreground/85">{data.periode}</dd>
            </div>
            <div>
              <dt className="font-semibold text-foreground">Dernier calcul</dt>
              <dd className="text-foreground/85">{formatDateFr(data.calculeLe)}</dd>
            </div>
            <div>
              <dt className="font-semibold text-foreground">Fréquence</dt>
              <dd className="text-foreground/85">{data.frequence}</dd>
            </div>
            <div>
              <dt className="font-semibold text-foreground">Périmètre</dt>
              <dd className="text-foreground/85">{data.perimetre}</dd>
            </div>
          </dl>
        ) : (
          <ServiceUnavailable>Les indicateurs sont momentanément indisponibles.</ServiceUnavailable>
        )}
      </Section>

      {data && (
        <Section title="Indicateurs" muted layout="stack">
          <div className="grid auto-rows-fr gap-6 lg:grid-cols-2">
            {data.indicateurs.map((indicator) => (
              <IndicatorCard key={indicator.cle} indicator={indicator} />
            ))}
          </div>
        </Section>
      )}

      {/* Note GCL-SITE-2026-11-TRA, section 4 : rapport annuel de résultats pour le grand public, publié après l'audit. */}
      <Section id="rapport-annuel" title="Rapport annuel de résultats">
        <div className="max-w-3xl rounded-lg border border-dashed border-foreground/25 bg-surface p-6" data-testid="rapport-annuel">
          <p className="text-base text-foreground/90">
            Chaque année, après l&apos;audit, le Programme publie ici son rapport de résultats : MPME accompagnées,
            étudiants-chercheurs, attestations délivrées, emplois créés. Il présente les résultats, pas les montants.
          </p>
          <p className="mt-3 font-semibold text-foreground">Premier rapport publié après l&apos;audit de l&apos;exercice 2027</p>
        </div>
      </Section>

      <Section title="Pour aller plus loin" illustration={<SideIllustration name="carte-rdc" />}>
        <Prose>
          <p>
            Aucun montant n&apos;est publié sur cette page. Les règles qui encadrent l&apos;utilisation des fonds sont présentées sur
            la page{" "}
            <Link href="/transparence" className="font-medium text-primary underline underline-offset-2">
              Transparence et équité
            </Link>
            .
          </p>
        </Prose>
        <Note className="mt-4">
          Une donnée vous semble inexacte ?{" "}
          <Link href="/signaler-une-fiche?page=/resultats" className="font-medium text-primary underline underline-offset-2">
            Signalez-la
          </Link>
          .
        </Note>
        <CtaRow className="mt-8">
          <CtaLink href="/methode-contenu-local" arrow>
            Méthode du contenu local
          </CtaLink>
          <CtaLink href="/guichets" variant="outline">
            Les 12 guichets sectoriels
          </CtaLink>
        </CtaRow>
      </Section>
    </>
  );
}
