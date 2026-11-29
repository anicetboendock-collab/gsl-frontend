import type { Metadata } from "next";
import { PartnersContact } from "@/components/public/contact-blocks";
import { pageMetadata } from "@/lib/seo";
import { FORMS, inscriptionHref } from "@/lib/public-links";
import { BulletList, CtaLink, CtaRow, DataTable, Note, PageHero, Prose, Section } from "@/components/public/ui";
import { EventFacts } from "@/components/public/event-page";
import {
  CONFERENCE_SANTE_NOM,
  CONFERENCE_SANTE_PRESENTATION,
  CONFERENCE_SANTE_THEME,
  DISTINCTIONS_NOTE,
} from "@/lib/agenda-programme";
import { SideIllustration } from "@/components/public/visuels";

/**
 * Fiche B18 « IS-Santé GCL ». Tant que les modalités de don ne sont pas confirmées par écrit,
 * aucune coordonnée de paiement n'est publiée : les lignes « Citoyen » et « Membre de la
 * diaspora » du tableau « Comment contribuer » (modalités entre crochets) sont masquées, et
 * « Je contribue » ouvre la Fiche d'enregistrement Contributeur (FE-GCL-CONTRIBUTEUR-SANTE-2026, sans paiement).
 */
export const metadata: Metadata = pageMetadata({
  title: "IS-Santé GCL : Initiative Souveraineté Santé",
  description:
    "Guérir par nous-mêmes : IS-Santé GCL finance la recherche médicale menée par des chercheurs congolais, dans des laboratoires congolais, pour soigner les Congolais.",
  path: "/is-sante",
});

export default function IsSantePage() {
  return (
    <>
      <PageHero title="IS-Santé GCL : Initiative Souveraineté Santé" lead="Guérir par nous-mêmes." />

      <Section title="Financer la recherche congolaise en santé">
        <Prose>
          <p>
            IS-Santé GCL a un but premier : financer la recherche médicale menée par des chercheurs congolais, dans des
            laboratoires congolais, pour soigner les Congolais. Les projets sont conduits selon le modèle de la Triade
            d&apos;Innovation (un étudiant-chercheur, un encadreur et un laboratoire) dans le cadre de la Loi n° 26/031 du 6
            août 2026 relative à la recherche scientifique, technologique et à l&apos;innovation.
          </p>
          <p>
            Trop de médicaments, de tests de diagnostic et de solutions de santé sont importés, alors que nos universités
            et nos laboratoires ont les compétences pour en concevoir une partie. IS-Santé GCL veut mettre fin à cette
            dépendance par l&apos;effort de toute la nation.
          </p>
        </Prose>
      </Section>

      <Section title="Nos priorités" muted illustration={<SideIllustration name="sante" />}>
        <DataTable
          caption="Nos priorités"
          headers={["Priorité", "Ce que nous voulons financer"]}
          rows={[
            ["Paludisme", "Recherche sur la prévention, le diagnostic et le traitement adaptés à nos réalités."],
            [
              "Choléra et maladies liées à l'eau",
              "Solutions de diagnostic rapide, de traitement de l'eau, d'hygiène et d'assainissement.",
            ],
            [
              "Santé psychosociale",
              "Outils d'écoute, d'accompagnement et de prévention accessibles à tous, y compris sans internet.",
            ],
          ]}
        />
        <Prose className="mt-4">
          <p>L&apos;initiative n&apos;a pas de date de fin : elle se poursuit jusqu&apos;à l&apos;élimination des maladies ciblées.</p>
        </Prose>
      </Section>

      <Section title="L'Élan citoyen pour la souveraineté médicale">
        <Prose>
          <p>
            L&apos;Élan citoyen pour la souveraineté médicale (ECSM) est la campagne de financement participatif d&apos;IS-Santé
            GCL. Chaque Congolais, en RDC ou dans la diaspora, peut contribuer, même modestement. Les contributions des
            citoyens sont complétées par celles des entreprises, au titre de leur responsabilité sociétale, et des
            partenaires de l&apos;initiative.
          </p>
        </Prose>
      </Section>

      <Section title="Comment contribuer" muted>
        <DataTable
          caption="Comment contribuer"
          headers={["Vous êtes", "Comment contribuer"]}
          rows={[
            [
              "Entreprise",
              "Une contribution au titre de votre responsabilité sociétale, ou le financement d'un projet de recherche précis en co-incubation.",
            ],
            [
              "Chercheur ou laboratoire",
              "Proposer un projet de recherche en santé dans le guichet HCRC (santé numérique, santé mentale et résilience communautaire) ou BLAS (biotechnologies et laboratoire).",
            ],
          ]}
        />
      </Section>

      <Section title="Transparence">
        <BulletList
          items={[
            "Les fonds de la campagne sont suivis séparément des autres activités du Programme.",
            "Chaque projet financé est présenté publiquement : objectif, équipe de recherche, montant alloué, avancement.",
            "Un rapport financier est publié chaque année ; les comptes sont soumis à une vérification indépendante.",
            "Les contributions d'entreprises et de partenaires sont enregistrées et rendues publiques, dans le respect des règles de transparence et de prévention des conflits d'intérêts.",
          ]}
        />
      </Section>

      <Section title="Les rendez-vous de la campagne" muted>
        <Prose>
          <p>
            La campagne est rythmée par des soirées de gala dans plusieurs villes du pays et par la Conférence Nationale du
            Financement Participatif de la Recherche en Santé, rendez-vous annuel. Les dates sont publiées dans
            l&apos;Agenda des événements ; les événements se tiennent sur invitation.
          </p>
        </Prose>
        <CtaRow className="mt-8">
          <CtaLink href={FORMS.contributionSante}>Je contribue</CtaLink>
          <CtaLink href={inscriptionHref("chercheur")} variant="outline">
            Proposer un projet de recherche
          </CtaLink>
          <CtaLink href="#conference-financement-participatif" variant="outline">
            La Conférence nationale
          </CtaLink>
          <CtaLink href="/agenda" variant="outline">
            Voir l&apos;agenda
          </CtaLink>
        </CtaRow>
        <PartnersContact className="mt-12" />
      </Section>

      {/* Note GCL-SITE-2026-11-TRA, section 6.2 : édition inaugurale ; jours et salle à préciser, aucune inscription ouverte. */}
      <Section id="conference-financement-participatif" title={CONFERENCE_SANTE_NOM}>
        <Prose>
          <p className="font-semibold text-foreground">Édition inaugurale. Thème : « {CONFERENCE_SANTE_THEME} »</p>
          <p>{CONFERENCE_SANTE_PRESENTATION}</p>
        </Prose>
        <EventFacts
          className="mt-8"
          facts={[
            { kind: "date", label: "Date", value: "Février 2028 (jours à préciser)" },
            { kind: "lieu", label: "Lieu", value: "Lubumbashi (salle à préciser)" },
          ]}
        />
        <Prose className="mt-6">
          <p data-inscription="fermee">
            Les inscriptions ouvriront lorsque les jours et la salle seront fixés ; elles seront annoncées sur cette page et
            dans l&apos;Agenda des événements.
          </p>
        </Prose>
        <Note className="mt-6">{DISTINCTIONS_NOTE}</Note>
      </Section>
    </>
  );
}
