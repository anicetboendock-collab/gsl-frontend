import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { BAROMETRE, ENQUETE_OUVERTE } from "@/lib/barometre";
import { BulletList, Callout, PageHero, Prose, Section } from "@/components/public/ui";
import { BarometreNav, FreeCallout } from "@/components/barometre/barometre-blocks";
import { NewsletterForm } from "@/components/public-forms/newsletter-form";

/**
 * « Donner votre avis » (note GCL-SITE-2026-11-BAR, section 5). Tant que l'enquête n'est pas ouverte (`ENQUETE_OUVERTE`),
 * message d'attente de la note d'intégration et inscription à la lettre d'information existante (double consentement)
 * pour être prévenu de l'ouverture.
 */
export const metadata: Metadata = pageMetadata({
  title: "Donner votre avis",
  description:
    "Baromètre citoyen : répondez en quelques minutes à l'enquête du Baromètre sur les entreprises installées dans votre territoire.",
  path: BAROMETRE.avis,
});

const QUESTIONS = [
  "si l'entreprise recrute des habitants de la zone ;",
  "si elle paie des salaires justes, et à temps ;",
  "si elle achète auprès des entreprises et des producteurs locaux, ou si elle vend leurs produits ;",
  "si elle tient les engagements pris envers la communauté ;",
  "si elle écoute les habitants et répond à leurs préoccupations ;",
  "si sa présence améliore ou dégrade la vie dans votre territoire.",
];

export default function DonnerVotreAvisPage() {
  return (
    <>
      <PageHero
        title="Donner votre avis"
        intro={
          <p>
            Une fois par an au moins, le Programme interroge les habitants des villes et des territoires où opèrent les grandes
            entreprises. Quelques minutes suffisent pour dire, par exemple :
          </p>
        }
      />
      <BarometreNav current={BAROMETRE.avis} />
      <Section id="enquete" title="L'enquête du Baromètre">
        <BulletList items={QUESTIONS} />
        <Prose className="mt-8">
          <p>
            <strong>Pourquoi l&apos;enquête est importante :</strong> beaucoup de gens n&apos;écrivent que lorsqu&apos;ils sont mécontents,
            et d&apos;autres n&apos;osent pas écrire du tout. En interrogeant aussi ceux qui ne se plaignent pas, l&apos;enquête donne une
            image juste et équilibrée de la confiance que les habitants accordent à chaque entreprise.
          </p>
        </Prose>
      </Section>
      {!ENQUETE_OUVERTE && (
        <Section id="etre-prevenu" muted>
          <div className="grid gap-10 lg:grid-cols-2">
            <Callout tone="primary">
              <p className="text-lg font-semibold text-heading" data-testid="enquete-bientot">
                La première enquête du Baromètre sera bientôt ouverte. Inscrivez-vous pour être prévenu.
              </p>
            </Callout>
            <div className="min-w-0">
              <NewsletterForm initialList="actualites" label="Être prévenu de l'ouverture" />
            </div>
          </div>
        </Section>
      )}
      <Section>
        <FreeCallout />
      </Section>
    </>
  );
}
