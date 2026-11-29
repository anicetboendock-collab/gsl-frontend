import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import {
  DISTINCTIONS_NOTE,
  LOCAL_CONTENT_SHARE_AWARD_NOM,
  LOCAL_CONTENT_SHARE_AWARD_PRESENTATION,
} from "@/lib/agenda-programme";
import { CtaLink, CtaRow, Note, PageHero, Prose, Section } from "@/components/public/ui";
import { EventFacts } from "@/components/public/event-page";

/**
 * Page du Local Content Share Award — Trophées du Contenu Local 2028 (note GCL-SITE-2026-11-TRA, section 6.3 ;
 * décision du 12 novembre 2026 : un seul et même événement). Salle à préciser : aucune inscription ouverte.
 * Le premier Index public des Licences Sociales d'Opérer est dévoilé pendant la cérémonie (/index-lso).
 */
export const metadata: Metadata = pageMetadata({
  title: `${LOCAL_CONTENT_SHARE_AWARD_NOM} 2028`,
  description:
    "Le 30 juin 2028, à Kinshasa, le Programme Génération Contenu Local remet le Local Content Share Award et dévoile le premier Index public des Licences Sociales d'Opérer.",
  path: "/agenda/local-content-share-award-2028",
});

export default function LocalContentShareAwardPage() {
  return (
    <>
      <PageHero
        eyebrow="Agenda des événements"
        title={`${LOCAL_CONTENT_SHARE_AWARD_NOM} 2028`}
        lead="Avec le dévoilement du premier Index public des Licences Sociales d'Opérer."
        intro={<p>{LOCAL_CONTENT_SHARE_AWARD_PRESENTATION}</p>}
      >
        <EventFacts
          facts={[
            { kind: "date", label: "Date", value: "30 juin 2028" },
            { kind: "lieu", label: "Lieu", value: "Kinshasa (salle à préciser)" },
          ]}
        />
      </PageHero>

      <Section id="participation" title="Participation">
        <Prose>
          <p data-inscription="fermee">
            Les modalités de participation seront publiées sur cette page. Aucune inscription n&apos;est ouverte pour le moment.
          </p>
        </Prose>
        <Note className="mt-6">{DISTINCTIONS_NOTE}</Note>
        <CtaRow className="mt-8">
          <CtaLink href="/index-lso" variant="outline">
            Index public des Licences Sociales d&apos;Opérer
          </CtaLink>
          <CtaLink href="/agenda" variant="outline">
            Agenda des événements
          </CtaLink>
        </CtaRow>
      </Section>
    </>
  );
}
