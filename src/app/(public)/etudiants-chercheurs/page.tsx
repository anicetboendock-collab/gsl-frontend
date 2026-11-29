import type { Metadata } from "next";
import type React from "react";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { AudienceEntry } from "@/components/fiches/audience-entry";
import { DOWNLOADS, contactHref, inscriptionHref } from "@/lib/public-links";
import { BulletList, CtaLink, DataTable, PageHero, Prose, Section } from "@/components/public/ui";
import { InfographicSection } from "@/components/public/infographic";
import { VousNetesPasSeul } from "@/components/public/ecoute-blocks";
import { SideIllustration } from "@/components/public/visuels";

/** Fiche B5 « Étudiants et chercheurs » du dossier développeur v7.5 (parcours de 24 mois, guides, écoute). */
export const metadata: Metadata = pageMetadata({
  title: "Étudiants et chercheurs",
  description:
    "De l'université à chef d'entreprise : votre mémoire peut devenir une entreprise. Sujets issus de besoins réels, encadrement et bourse d'amorçage ; inscription gratuite.",
  path: "/etudiants-chercheurs",
});

export default function EtudiantsChercheursPage() {
  return (
    <>
      <PageHero
        title="Étudiants et chercheurs"
        lead="De l'université à chef d'entreprise : fini le « J'ai l'honneur de solliciter un emploi »."
      />
      {/* Analyse du 9 novembre 2026 (§6) : appel a l'action principal et recherche des besoins filtree. */}
      <AudienceEntry audience="etudiant" />

      <Section title="Votre mémoire peut devenir une entreprise">
        <Prose>
          <p>
            Chaque année, des milliers de mémoires sont soutenus puis rangés. Pendant ce temps, les entreprises installées
            en RDC importent des pièces, des réactifs et des services que des chercheurs congolais pourraient concevoir
            ici.
          </p>
          <p>
            Le mémoire-projet d&apos;entreprise change cela. Votre sujet de recherche part d&apos;un besoin réel : un « verrou »
            technique. Vous menez vos travaux avec votre directeur de mémoire et un tuteur de l&apos;entreprise. Votre
            mémoire garde toute sa valeur académique et débouche sur une solution que l&apos;entreprise peut utiliser, acheter
            ou produire.
          </p>
          <p>
            Ce volet s&apos;appuie sur la Loi n° 26/031 du 6 août 2026 relative à la recherche scientifique, technologique et
            à l&apos;innovation, et sur la Loi n° 26/018 du 30 juin 2026 relative au contenu local, qui demande aux
            entreprises d&apos;investir dans la recherche avec les universités et centres de recherche congolais.
          </p>
        </Prose>
      </Section>

      {/* Fiche B22 : « Le parcours de l'étudiant-chercheur », juste après « Votre mémoire peut devenir une entreprise ». */}
      <InfographicSection name="etudiant" priority />

      <Section title="D'où viennent les sujets ?" muted>
        <BulletList
          items={[
            <>
              <strong>Les sujets parrainés par les entreprises</strong> : la grande majorité. Une entreprise dépose sur la
              plateforme un besoin technique qu&apos;elle veut résoudre et finance le projet de recherche correspondant.
            </>,
            <>
              <strong>Les sujets financés par l&apos;Incubateur</strong> : l&apos;Incubateur Génération Contenu Local finance
              aussi, sur les fonds propres du Programme, des sujets qu&apos;il juge stratégiques pour le pays. Ils font
              l&apos;objet d&apos;une sélection spéciale.
            </>,
          ]}
        />
        <Prose className="mt-4">
          <p>Dans les deux cas, l&apos;encadrement, le Jury Spécial et l&apos;engagement de résultat sont les mêmes.</p>
        </Prose>
      </Section>

      <Section title="Ce que la loi vous réserve">
        <BulletList
          items={[
            <>
              <strong>Des marchés réservés aux jeunes</strong> : la Loi n° 26/017 du 30 juin 2026 relative à la
              sous-traitance réserve au moins 40 % des marchés sous-traités aux MPME détenues par de jeunes Congolais de 18 à
              35 ans, sous réserve de leurs capacités.
            </>,
            <>
              <strong>Une priorité à l&apos;emploi qualifié congolais</strong> : la Loi n° 26/018 impose aux entreprises de
              recruter en priorité des compétences congolaises.
            </>,
          ]}
        />
      </Section>

      <Section title="Qui peut participer ?" muted illustration={<SideIllustration name="triade" />}>
        <DataTable
          caption="Qui peut participer ?"
          headers={["Profil", "Condition"]}
          rows={[
            [
              "Étudiant inscrit en RDC",
              "Inscrit dans une université ou un institut supérieur congolais, au niveau d'études précisé par chaque sujet",
            ],
            ["Étudiant congolais à l'étranger", "Un directeur de mémoire et un laboratoire de rattachement dans le pays d'études"],
            ["Chercheur affilié", "Rattaché à un centre de recherche, un laboratoire ou une faculté, avec son accord"],
            ["Chercheur indépendant", "Formation ou expérience pertinente, et référent scientifique désigné par l'Incubateur"],
          ]}
        />
        <Prose className="mt-4">
          <p>
            Le parcours s&apos;adresse d&apos;abord aux étudiants de niveau master ; les doctorants et post-doctorants sont
            éligibles. Des sujets de niveau licence seront ouverts progressivement. Chaque sujet précise le profil attendu
            (disciplines, niveau d&apos;études). Condition commune : être âgé de moins de 40 ans à la date du dépôt de la
            candidature.
          </p>
          <p>Toutes les filières sont concernées : les sujets sont organisés autour des 12 guichets sectoriels.</p>
        </Prose>
      </Section>

      <Section title="Les étapes de votre parcours" layout="stack">
        <DataTable
          caption="Les étapes de votre parcours"
          headers={["Étape", "Ce qui se passe"]}
          rows={[
            ["1. Campus Tour", "Le Programme vient dans votre université présenter les sujets disponibles."],
            ["2. Candidature", "Vous déposez votre dossier sur la plateforme, à tout moment de l'année universitaire."],
            [
              "3. Mise en relation",
              "L'Incubateur vous relie à une entreprise dont le besoin correspond à votre discipline, ou vous êtes retenu pour un sujet qu'il finance.",
            ],
            ["4. Convention", "Vous, votre directeur de mémoire et le tuteur de l'entreprise fixez l'objectif technique et signez la convention."],
            [
              "5. Recherche",
              "Douze mois de travaux (année 1), en deux périodes de six mois : la seconde est accordée si le rapport à mi-parcours est validé. Objectif : le niveau de maturité fixé par le TDR du sujet et, pour les sujets industriels, un Dossier technique d'industrialisation (DTI) provisoire.",
            ],
            [
              "6. Jury Spécial",
              "Au début de l'année 2, vous présentez votre solution au Jury Spécial, dont la composition est précisée ci-dessous.",
            ],
            [
              "7. Après le Jury",
              "Création de votre entreprise de sous-traitance, embauche par l'entreprise, ou Bootcamp de renforcement des capacités. L'année 2 se poursuit par les lots pilotes et la transition : un produit rejoint le Hub NMVF puis une zone économique spéciale, un service part sur le marché.",
            ],
            ["8. Local Content Share Award (Trophées du Contenu Local)", "Les meilleurs parcours sont distingués."],
          ]}
        />
        <Prose className="mt-4">
          <p>
            Le parcours dure 24 mois : une année de recherche, puis une année de soutenance, de renforcement et de
            transition. L&apos;Incubateur vous accompagne jusqu&apos;à votre premier contrat de sous-traitance de 36 mois ou
            jusqu&apos;à votre embauche.
          </p>
          <p>
            Le Jury Spécial est composé d&apos;un représentant de l&apos;Incubateur, qui le préside ; d&apos;un représentant de
            l&apos;entreprise ou de l&apos;institution qui a validé le sujet ; d&apos;un universitaire indépendant de la
            discipline, extérieur à l&apos;université du candidat ; d&apos;un expert sectoriel du guichet concerné ; et, pour le
            jury de sortie, d&apos;un expert financier. L&apos;encadreur assiste au jury sans voix délibérative. Les membres
            déclarent tout conflit d&apos;intérêts et se retirent des délibérations concernées.
          </p>
        </Prose>
      </Section>

      {/* Note GCL-SITE-2026-11-COR, section 3.1 : maturité (grille GCL-TRL-2026-01) et DTI. */}
      <Section title="La maturité de votre solution" muted>
        <Prose>
          <p>
            La maturité de votre solution est suivie sur l&apos;échelle TRL de 1 à 9, selon la grille d&apos;évaluation et
            d&apos;attestation du niveau de maturité du Programme (GCL-TRL-2026-01). Le niveau visé à la fin de la première
            année est fixé par le TDR de chaque sujet ; à titre de repère : TRL 5 à 6 pour un sujet léger, 4 à 5 pour un
            sujet moyen, 4 pour un sujet lourd. Chaque niveau est démontré par des preuves enregistrées sur la plateforme et
            attesté par l&apos;Incubateur.
          </p>
          <p>
            Pour les sujets industriels, vous établissez un Dossier technique d&apos;industrialisation (DTI) : nomenclature
            chiffrée, gamme de fabrication, AMDEC, plan de contrôle et coût de revient. Il est provisoire à la fin de la
            première année et complet au TRL 7, pour la fabrication du lot pilote. Le modèle et son classeur sont
            disponibles dans votre tableau de bord.
          </p>
        </Prose>
      </Section>

      <Section title="Ce que vous recevez">
        <BulletList
          items={[
            "Chaque sujet est doté d'une bourse fixée selon son niveau d'investissement : 20 000 USD (sujet léger), 30 000 USD (sujet moyen) ou 50 000 USD (sujet lourd). Elle est versée en cinq tranches de 20 %, sur validation des livrables de chaque jalon. Les sujets sont financés et ouverts dès leur validation par une entreprise ou une institution.",
            "Vos frais d'expérimentation et d'analyses de laboratoire, selon le projet.",
            "L'accès aux installations de l'entreprise et, si le projet l'exige, le transport, l'hébergement sur site et les équipements de sécurité.",
            "Un double encadrement : scientifique par votre directeur de mémoire, pratique par le tuteur industriel.",
          ]}
        />
      </Section>

      <Section title="Vos droits" muted>
        <BulletList
          items={[
            "Vous restez l'auteur de votre mémoire ou de votre thèse et pouvez le publier à des fins académiques.",
            "L'exploitation du résultat technique est réglée par votre convention : en général, un droit d'usage pour l'entreprise qui a financé le projet, et un intéressement négociable en cas d'exploitation commerciale.",
            "Vos données sont protégées et ne servent qu'au fonctionnement du Programme.",
          ]}
        />
      </Section>

      <Section title="Ce que l'on attend de vous">
        <Prose>
          <p>
            Votre projet est financé par une entreprise ou par le Programme. En contrepartie, vous vous engagez sur un
            objectif technique mesurable et sur des livrables : un rapport à mi-parcours, votre mémoire, et un livrable
            pour l&apos;entreprise (prototype, protocole, modèle). Vous respectez la confidentialité des informations qui
            vous sont confiées.
          </p>
        </Prose>
      </Section>

      <Section title="Gratuit, à toutes les étapes" tone="malachite">
        <Prose>
          <p>
            L&apos;inscription, le dépôt du dossier et la mise en relation sont entièrement gratuits. Personne n&apos;est
            autorisé à vous demander de l&apos;argent au nom de Génération Contenu Local. Si cela vous arrive,{" "}
            <Link href={contactHref("abus")} className="font-semibold text-malachite underline decoration-2 underline-offset-4">
              signalez-le-nous
            </Link>
            .
          </p>
        </Prose>
      </Section>

      <Section title="Vos guides" tone="ink">
        <BulletList
          items={[
            <>
              <GuideLink href={GUIDES.marches}>Les marchés qui vous attendent</GuideLink> : les 12 guichets, les sujets et
              les marchés.
            </>,
            <>
              <GuideLink href={GUIDES.guide}>Le Guide de l&apos;étudiant-chercheur</GuideLink> : la convention, la bourse, la
              propriété intellectuelle et les règles de conduite.
            </>,
            <>
              <GuideLink href={GUIDES.obstacles}>Les obstacles qui vous attendent</GuideLink> : les difficultés du parcours,
              leurs signes avant-coureurs et les moyens de les franchir.
            </>,
          ]}
        />
      </Section>

      {/* Note GCL-SITE-2026-11-SM : rubrique « Vous n'êtes pas seul » commune aux parcours (cellule d'écoute). */}
      <VousNetesPasSeul>
        {DOWNLOADS.guidesEtudiants && (
          <CtaLink href={DOWNLOADS.guidesEtudiants} variant="outline">
            Télécharger les guides
          </CtaLink>
        )}
        <CtaLink href="/guichets" variant="outline">
          Voir les guichets sectoriels
        </CtaLink>
        {/* Note B5 : « Candidater » ouvre la fiche FE-GCL-ETUDIANT-2026 (inscription au profil étudiant, puis la fiche). */}
        <CtaLink href={inscriptionHref("etudiant")} arrow>
          Candidater
        </CtaLink>
      </VousNetesPasSeul>
    </>
  );
}

/** Guides de l'etudiant-chercheur valides (dossier des documents valides, rubrique 01). */
const GUIDES = {
  marches: "/telechargements/Les_Marches_qui_vous_attendent_Guide_Etudiant-Chercheur_GCL.pdf",
  guide: "/telechargements/Guide_Etudiant-Chercheur_GCL_Regles_de_participation.pdf",
  obstacles: "/telechargements/Les_Obstacles_qui_vous_attendent_Guide_Etudiant-Chercheur_GCL.pdf",
};

function GuideLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="font-semibold underline decoration-2 underline-offset-4" download>
      {children}
      <span className="sr-only"> (PDF)</span>
    </a>
  );
}
