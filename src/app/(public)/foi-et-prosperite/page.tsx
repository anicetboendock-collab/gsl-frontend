import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { BulletList, CtaLink, CtaRow, DataTable, H3, Note, PageHero, Prose, Section } from "@/components/public/ui";
import { PosterGallery } from "@/components/public/event-page";
import { DCL_BASE, PORTAGE, subEntryHref } from "@/lib/dcl";
import { VousNetesPasSeul } from "@/components/public/ecoute-blocks";
import { SideIllustration } from "@/components/public/visuels";

/**
 * Page d'entrée « Foi et Prospérité » (pack développeur v7.5, 05_Contenus_page_site_DCL.md) : textes repris
 * mot pour mot. Note GCL-SITE-2026-11-COR : choix du volet avant l'inscription (4.1), devise sans la mention
 * « (devise à valider) » (4.2), rubriques financement, levées de fonds 2027, Conférence 2027 et Prix du Bon Berger
 * (4.3, texte exact ; cette rubrique tient lieu de règlement résumé du Prix, les termes de référence ne sont pas publiés).
 */
const APPEL_CONFERENCE_PDF = "/telechargements/Appel_a_candidatures_Conference_Foi_et_Prosperite_2027.pdf";
const DESIGNATION_HREF = `${DCL_BASE}/espace/designation`;

/** Note COR 4.3, tableau « Les levées de fonds 2027 » (mêmes dates que `LEVEES_FIXEES` de backend/dcl/calendar.py). */
const LEVEES_2027: [string, string, string, string][] = [
  ["1er trimestre", "28 mars 2027", "26 mars 2027", "27 mars 2027"],
  ["2e trimestre", "27 juin 2027", "25 juin 2027", "26 juin 2027"],
  ["3e trimestre", "26 septembre 2027", "24 septembre 2027", "25 septembre 2027"],
  ["4e trimestre", "19 décembre 2027", "17 décembre 2027", "18 décembre 2027"],
];
export const metadata: Metadata = pageMetadata({
  title: "Foi et Prospérité",
  description:
    "Que vous priiez le vendredi, le samedi ou le dimanche, votre communauté de foi peut devenir le premier soutien de votre entreprise.",
  path: DCL_BASE,
});

export default function FoiEtProsperitePage() {
  return (
    <>
      <PageHero
        eyebrow="Foi et Prospérité"
        title="Foi et Prospérité"
        lead={
          <>
            <em>Pour tous les croyants : la foi au lieu de culte, le travail toute la semaine</em>
          </>
        }
        intro={
          <p>
            Que vous priiez le vendredi, le samedi ou le dimanche, votre communauté de foi peut devenir le premier soutien de votre
            entreprise. Choisissez votre rendez-vous :
          </p>
        }
      >
        <ol className="space-y-3 text-[1.0625rem] leading-relaxed">
          <li>
            1.{" "}
            <Link href={subEntryHref("CHRETIEN_DIMANCHE")} className="font-semibold text-primary underline-offset-4 hover:underline">
              Dimanche du Contenu Local
            </Link>
            {" : "}
            pour les Églises qui célèbrent le dimanche.
          </li>
          <li>
            2.{" "}
            <Link href={subEntryHref("MUSULMAN_VENDREDI")} className="font-semibold text-primary underline-offset-4 hover:underline">
              Vendredi du Contenu Local
            </Link>
            {" : "}
            pour les mosquées, après la prière du vendredi.
          </li>
          <li>
            3.{" "}
            <Link href={subEntryHref("ADVENTISTE_SABBAT")} className="font-semibold text-primary underline-offset-4 hover:underline">
              Sabbat du Contenu Local
            </Link>
            {" : "}
            pour les Églises adventistes.
          </li>
        </ol>
        <p className="mt-6 max-w-[65ch] text-[1.0625rem] leading-[1.75] text-muted-foreground">
          Le parcours est le même pour tous : inscription, projet étudié et validé gratuitement par GCL, levée de fonds en fin de
          trimestre dans votre communauté, accompagnement de 24 mois.
        </p>
      </PageHero>

      <Section title="Comment entrer dans le parcours ?" muted illustration={<SideIllustration name="communaute" />}>
        <BulletList
          items={[
            <>
              <strong>Vous êtes pasteur, imam ou représentant d&apos;une communauté</strong> : inscrivez votre communauté. Après
              vérification par l&apos;Incubateur, elle reçoit son code. Vous pouvez confier la gestion du compte à un membre de
              confiance, qui devient <strong>Ambassadeur GCL</strong>.
            </>,
            <>
              <strong>Vous êtes fidèle</strong> : inscrivez-vous librement et indiquez votre communauté ; vous avez aussitôt votre propre
              tableau de bord. Quand vous êtes prêt à déposer votre projet, demandez à votre pasteur le{" "}
              <strong>code de votre Église</strong> : il ou l&apos;Ambassadeur GCL confirmera sous 5 jours que vous êtes membre de la
              communauté.
            </>,
          ]}
        />
        <CtaRow className="mt-8">
          {/* Note COR 4.1 : choix du volet (Dimanche, Vendredi, Sabbat) avant l'inscription. */}
          <CtaLink href={`${DCL_BASE}/inscrire-ma-communaute`} arrow>
            Je représente une communauté
          </CtaLink>
          <CtaLink href={`${DCL_BASE}/inscription`} variant="outline">
            Je suis fidèle, je m&apos;inscris
          </CtaLink>
        </CtaRow>
        <Note className="mt-4">Inscription libre et gratuite. Le code de votre Église ne vous sera demandé qu&apos;au dépôt de votre projet.</Note>
        <Prose className="mt-10">
          <p>
            <Link href={`${DCL_BASE}/projets`} className="font-semibold text-primary underline-offset-4 hover:underline">
              Projets présentés aux levées de fonds
            </Link>
          </p>
        </Prose>
      </Section>

      <Section id="financement" title="Comment fonctionne le financement ?">
        <Prose>
          <p>
            Les fidèles d&apos;une communauté financent, par leurs dons, les projets des membres de leur propre communauté. Le
            fidèle bénéficiaire reçoit un don : il ne rembourse rien. Les dons sont versés sur un compte cogéré par le
            bénéficiaire et l&apos;Incubateur, qui rend compte à la communauté. L&apos;Incubateur n&apos;apporte pas d&apos;argent : il
            apporte l&apos;étude du projet et l&apos;accompagnement pendant deux ans.
          </p>
        </Prose>
      </Section>

      <Section id="levees-de-fonds-2027" title="Les levées de fonds 2027" muted>
        <Prose className="mb-6">
          <p>Une fois par trimestre, le même jour dans toutes les communautés partenaires de chaque volet :</p>
        </Prose>
        <DataTable headers={["Trimestre", "Dimanche", "Vendredi", "Sabbat"]} rows={LEVEES_2027} caption="Les levées de fonds 2027" />
      </Section>

      <Section id="conference-2027" title="La Conférence Foi et Prospérité 2027">
        <Prose>
          <p>
            Du 22 au 25 novembre 2027 à Kinshasa, sur le thème « Croire et bâtir : les communautés de foi, moteur du contenu
            local et de la prospérité partagée ». Sur invitation, avec inscription obligatoire sur la plateforme. Candidatures,
            toutes catégories, jusqu&apos;au 30 juillet 2027.
          </p>
        </Prose>
        <CtaRow className="mt-8">
          <CtaLink href={APPEL_CONFERENCE_PDF} arrow>
            Télécharger l&apos;appel à candidatures (PDF)
          </CtaLink>
        </CtaRow>
        <div className="mt-10 max-w-sm">
          <PosterGallery
            posters={[
              {
                id: "conference-foi-et-prosperite-2027",
                title: "Affiche de la Conférence Foi et Prospérité 2027",
                alt: "Affiche « Conférence Foi et Prospérité 2027, 1re édition : Croire et bâtir », du 22 au 25 novembre 2027 à Kinshasa. Porteurs de projets : candidatures ouvertes jusqu'au 30 juillet 2027.",
                png: "/telechargements/affiches/Affiche_Conference_FP2027_A3_v2_Appel_a_candidatures_web.png",
                pdf: "/telechargements/affiches/Affiche_Conference_FP2027_A3_v2_Appel_a_candidatures.pdf",
                width: 1600,
                height: 2263,
              },
            ]}
          />
        </div>
      </Section>

      <Section id="prix-du-bon-berger" title="Le Prix du Bon Berger" muted>
        <Prose>
          <p>
            Il distingue chaque année le responsable de communauté qui a le plus aidé ses fidèles à sortir de la pauvreté par
            le travail et l&apos;entreprise. Il est remis lors de la Conférence. Il ne comporte aucune récompense en argent.
          </p>
          <p>
            En 2027, la note repose sur le nombre de fidèles inscrits et confirmés par leur communauté (80 %) et sur la
            désignation du responsable religieux par ses propres fidèles (20 %).
          </p>
        </Prose>
        <H3 id="designation" className="mt-10">
          Fidèles : désignez votre responsable religieux
        </H3>
        <Prose className="mt-3">
          <p>
            Si vous êtes inscrit sur la plateforme et confirmé par votre communauté, vous pouvez désigner le responsable
            religieux de votre communauté au regard de son implication dans le projet et de l&apos;impact qu&apos;il a eu dans
            votre vie. Vous répondez à trois questions courtes. Chaque fidèle ne désigne qu&apos;une fois. Votre désignation est
            confidentielle : votre responsable ne sait pas qui l&apos;a désigné ni ce que vous avez écrit. Désignations ouvertes
            jusqu&apos;au 30 juillet 2027.
          </p>
        </Prose>
        <CtaRow className="mt-6">
          <CtaLink href={DESIGNATION_HREF} arrow>
            Désigner mon responsable religieux
          </CtaLink>
        </CtaRow>
        <Note className="mt-3">Espace du fidèle sur la plateforme : connexion requise.</Note>
        <H3 className="mt-10">Responsables religieux : pas de campagne</H3>
        <Prose className="mt-3">
          <p>
            Aucune consigne en chaire ou en assemblée, aucun cadeau, aucune pression pour obtenir des désignations. Toute
            campagne entraîne l&apos;exclusion du Prix pour l&apos;édition en cours.
          </p>
        </Prose>
      </Section>

      {/* Note GCL-SITE-2026-11-SM : rubrique « Vous n'êtes pas seul » (cellule d'écoute). */}
      <VousNetesPasSeul muted={false} />

      <Section>
        <Note>{PORTAGE}</Note>
      </Section>
    </>
  );
}
