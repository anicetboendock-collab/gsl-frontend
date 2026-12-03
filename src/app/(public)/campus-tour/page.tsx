import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { inscriptionHref } from "@/lib/public-links";
import { loadEvents } from "@/lib/events";
import { BulletList, CtaLink, CtaRow, Faq, H3, PageHero, Prose, Section } from "@/components/public/ui";
import { CampusEtapes, CampusStatistiques } from "@/components/public/campus-tour-etapes";
import { ConfiguredForm } from "@/components/public-forms/configured-form";
import { campusStats, campusTourSteps } from "@/lib/campus-tour";
import { InfographicSection } from "@/components/public/infographic";
import { SideIllustration } from "@/components/public/visuels";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";

/** Fiche B9 « Campus Tour » du dossier développeur v7.5 (inchangée). */
export const metadata: Metadata = pageMetadata({
  title: "Campus Tour Génération Contenu Local",
  description:
    "De l'université à chef d'entreprise : le Campus Tour part à la rencontre des étudiants dans les universités et instituts supérieurs de toutes les provinces. Il est gratuit.",
  path: "/campus-tour",
});

export default async function CampusTourPage() {
  // Calendrier des etapes : evenements « Campus Tour » publies et dates de l'agenda (aucune date en dur).
  const [upcoming, past] = await Promise.all([loadEvents({ periode: "a-venir" }), loadEvents({ periode: "passes" })]);
  const { events, indisponible } = upcoming;
  const steps = campusTourSteps(events);
  const stats = campusStats(events, past.events);

  return (
    <>
      <PageHero
        title="Campus Tour Génération Contenu Local"
        lead="De l'université à chef d'entreprise : fini le « J'ai l'honneur de solliciter un emploi »."
        intro={
          <p>
            Le Campus Tour est gratuit, pour les étudiants comme pour toutes les universités et tous les instituts
            supérieurs qui l&apos;accueillent.
          </p>
        }
      />

      <Section title="Le Programme vient à vous">
        <Prose>
          <p>
            Chaque année, des milliers de diplômés congolais quittent l&apos;auditoire avec un diplôme en poche et la même
            question : où trouver un emploi ? Pendant ce temps, les grandes entreprises du pays importent des produits et
            des services que ces mêmes diplômés pourraient concevoir, produire et vendre.
          </p>
          <p>
            Le Campus Tour part à la rencontre des étudiants, dans les universités et les instituts supérieurs de toutes
            les provinces. Son message est simple : votre mémoire peut devenir votre entreprise.
          </p>
        </Prose>
      </Section>

      {/* Fiche B22 : « Le parcours de l'étudiant-chercheur », après la présentation du Campus Tour. */}
      <InfographicSection name="etudiant" />

      <Section title="Ce qui se passe lors d'une étape du Campus Tour" muted illustration={<SideIllustration name="triade" />}>
        <BulletList
          items={[
            <>
              <strong>La conférence d&apos;ouverture.</strong> Les opportunités ouvertes par la loi sur le contenu local, et
              pourquoi les entreprises congolaises vont avoir besoin de vous.
            </>,
            <>
              <strong>« Les marchés qui vous attendent ».</strong> Une présentation des marchés de votre province et de
              votre filière : ce que les entreprises importent aujourd&apos;hui et que vous pourriez produire demain.
            </>,
            <>
              <strong>L&apos;atelier « Trouver mon sujet ».</strong> Comment transformer un besoin réel d&apos;entreprise en
              sujet de mémoire-projet d&apos;entreprise.
            </>,
            <>
              <strong>La rencontre avec les entreprises.</strong> Des donneurs d&apos;ordre présentent leurs besoins et
              répondent à vos questions.
            </>,
            <>
              <strong>L&apos;atelier « Mon projet tient-il la route ? ».</strong> Une prise en main du calculateur de
              viabilité : prix, coût de production, valeur créée.
            </>,
            <>
              <strong>La session des encadreurs et des laboratoires.</strong> Le rôle du professeur et du laboratoire dans
              la Triade d&apos;Innovation.
            </>,
            <>
              <strong>Les inscriptions sur place.</strong> Pour rejoindre le Programme dès la fin de la journée.
            </>,
          ]}
        />
      </Section>

      <Section title="Pour qui ?">
        <Prose>
          <p>
            Pour tous les étudiants, quelle que soit leur filière. Les sciences de l&apos;ingénieur, la chimie,
            l&apos;agronomie et la médecine ont leur place, mais aussi l&apos;économie, le droit, la gestion,
            l&apos;informatique, la communication et les sciences sociales et humaines. Une entreprise a besoin
            d&apos;ingénieurs, mais aussi de juristes, de gestionnaires, de commerciaux et de spécialistes de
            l&apos;accompagnement social.
          </p>
          <p>Le Campus Tour s&apos;adresse en particulier :</p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            "aux finalistes, qui choisissent leur sujet de mémoire ;",
            "aux jeunes diplômés et aux chercheurs indépendants qui ont un projet ;",
            "aux professeurs, encadreurs et responsables de laboratoire.",
          ]}
        />
      </Section>

      <Section title="Ce que vous emportez" muted>
        <BulletList
          items={[
            <>
              Le guide{" "}
              <a
                href="/telechargements/Les_Marches_qui_vous_attendent_Guide_Etudiant-Chercheur_GCL.pdf"
                className="font-semibold text-primary underline underline-offset-4"
              >
                « Les marchés qui vous attendent »
              </a>{" "}
              et le{" "}
              <a
                href="/telechargements/Guide_Etudiant-Chercheur_GCL_Regles_de_participation.pdf"
                className="font-semibold text-primary underline underline-offset-4"
              >
                Guide de l&apos;étudiant-chercheur
              </a>
              .
            </>,
            "Des idées de sujets issues des besoins réels des entreprises.",
            "Des contacts : entreprises, encadreurs, laboratoires, autres étudiants.",
            "Une méthode pour passer du mémoire au prototype, puis à l'entreprise.",
            "La compréhension des bourses de recherche, dont le montant varie selon la rentabilité et la faisabilité de chaque projet.",
          ]}
        />
      </Section>

      <Section title="Un parcours exigeant">
        <Prose>
          <p>
            Le Programme ne promet pas la facilité. Créer une entreprise à partir de sa recherche demande de
            l&apos;engagement, de l&apos;abnégation et de la persévérance. Les obstacles sont nombreux : les doutes, le
            manque de moyens, la méfiance des autres et parfois la sienne. Le Campus Tour est là pour vous montrer que le
            chemin existe, que d&apos;autres l&apos;empruntent avec vous, et que vous ne serez pas seul.
          </p>
        </Prose>
      </Section>

      <Section title="Le Campus Tour dans votre université" muted>
        <Prose>
          <p>
            Vous êtes recteur, doyen ou chef de département ? Invitez le Campus Tour dans votre établissement. Son accueil
            est gratuit : le Programme prend en charge l&apos;animation, les intervenants et les supports. Nous demandons
            seulement une salle et la mobilisation de vos étudiants et de vos enseignants.
          </p>
          <p>
            Vous êtes étudiant ? Devenez ambassadeur du Campus Tour : faites connaître le Programme dans votre faculté,
            mobilisez vos camarades et aidez à organiser l&apos;étape dans votre université.
          </p>
        </Prose>
      </Section>

      <Section title="Questions fréquentes">
        <Faq
          items={[
            {
              q: "Le Campus Tour est-il payant ?",
              a: "Non. Il est gratuit pour les étudiants, les enseignants et toutes les universités qui l'accueillent.",
            },
            {
              q: "Faut-il être inscrit au Programme pour participer ?",
              a: "Non. Le Campus Tour est ouvert à tous les étudiants de l'établissement d'accueil. L'inscription au Programme peut se faire sur place.",
            },
            {
              q: "Mon domaine n'est pas technique. Ai-je ma place ?",
              a: "Oui. Toutes les filières ont leur place, et les guides présentent des sujets pour chacune.",
            },
            {
              q: "Vais-je recevoir une bourse ?",
              a: "Les bourses sont attribuées après sélection, selon la rentabilité et la faisabilité de chaque projet. Le Campus Tour vous explique comment préparer un projet solide.",
            },
            {
              q: "Mon université est en province. Le Campus Tour peut-il venir ?",
              a: "Oui. Le Campus Tour s'adresse à toutes les universités et à tous les instituts supérieurs du pays, quelle que soit leur province.",
            },
          ]}
        />
      </Section>

      <Section id="prochaines-etapes" title="Prochaines étapes" muted>
        <Prose>
          <p>Le calendrier des étapes est publié sur cette page et sur nos réseaux.</p>
        </Prose>
        <div className="mt-6">
          <H3 className="sr-only">Calendrier des étapes</H3>
          {indisponible ? (
            <ServiceUnavailable>Le calendrier des étapes est momentanément indisponible.</ServiceUnavailable>
          ) : (
            <CampusEtapes steps={steps} />
          )}
        </div>
        <CtaRow className="mt-8">
          <CtaLink href="/agenda?public=ETUDIANTS" variant="outline">
            Voir les prochaines étapes
          </CtaLink>
          <CtaLink href={inscriptionHref("etudiant")}>M&apos;inscrire au Programme</CtaLink>
        </CtaRow>
        <div className="mt-3 flex flex-col items-start gap-3 sm:flex-row">
          <ConfiguredForm slug="campus-tour" label="Inviter le Campus Tour dans mon université" hint={null} variant="outline" />
          <ConfiguredForm slug="ambassadeur" label="Devenir ambassadeur" hint={null} variant="outline" />
        </div>
      </Section>

      <Section id="campus" title="Les étapes par campus">
        {indisponible || past.indisponible ? (
          <ServiceUnavailable>Les chiffres par campus sont momentanément indisponibles.</ServiceUnavailable>
        ) : (
          <CampusStatistiques stats={stats} />
        )}
      </Section>
    </>
  );
}
