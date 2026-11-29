import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { BAROMETRE, RESULTATS_PUBLIES } from "@/lib/barometre";
import { BulletList, Callout, CtaLink, CtaRow, PageHero, Prose, Section } from "@/components/public/ui";
import { BarometreNav } from "@/components/barometre/barometre-blocks";

/**
 * « Les résultats » (note GCL-SITE-2026-11-BAR, section 6). Tant qu'aucun résultat n'est disponible (`RESULTATS_PUBLIES`),
 * message d'attente de la note d'intégration. Seuls des résultats d'ensemble sont publiés, jamais un signalement
 * individuel ni une identité.
 */
export const metadata: Metadata = pageMetadata({
  title: "Les résultats du Baromètre citoyen",
  description:
    "Indicateurs du Baromètre citoyen par entreprise et par province, puis l'Index public des Licences Sociales d'Opérer, dévoilé le 30 juin 2028.",
  path: BAROMETRE.resultats,
});

const PUBLISHED = [
  <>
    <strong>Les indicateurs du Baromètre</strong>, par entreprise et par province : nombre de signalements et catégories, délai
    moyen de réponse des entreprises, part des dossiers résolus, résultats de l&apos;enquête.
  </>,
  <>
    <strong>L&apos;Index public des Licences Sociales d&apos;Opérer</strong>, dont la première édition sera dévoilée le 30 juin 2028,
    lors du Local Content Share Award — Trophées du Contenu Local.
  </>,
];

export default function ResultatsBarometrePage() {
  return (
    <>
      <PageHero title="Les résultats" />
      <BarometreNav current={BAROMETRE.resultats} />
      <Section id="ce-qui-est-publie" title="Ce qui est publié">
        <BulletList items={PUBLISHED} />
        <Prose className="mt-8">
          <p>
            Les signalements individuels et l&apos;identité des personnes ne sont jamais publiés. Seuls des résultats d&apos;ensemble
            le sont.
          </p>
        </Prose>
      </Section>
      {!RESULTATS_PUBLIES && (
        <Section id="premiers-resultats" muted>
          <Callout tone="primary">
            <p className="text-lg font-semibold text-heading" data-testid="resultats-bientot">
              Les premiers résultats du Baromètre seront publiés ici. La première édition de l&apos;Index des Licences Sociales
              d&apos;Opérer sera dévoilée le 30 juin 2028.
            </p>
          </Callout>
          <CtaRow className="mt-8">
            <CtaLink href="/index-lso" variant="outline">
              Index public des Licences Sociales d&apos;Opérer
            </CtaLink>
          </CtaRow>
        </Section>
      )}
    </>
  );
}
