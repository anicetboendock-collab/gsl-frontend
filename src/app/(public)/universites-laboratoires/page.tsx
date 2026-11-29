import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";
import { AudienceEntry } from "@/components/fiches/audience-entry";
import { contactHref, inscriptionHref } from "@/lib/public-links";
import { BulletList, CtaLink, CtaRow, DataTable, H3, PageHero, Prose, Section } from "@/components/public/ui";
import { SideIllustration } from "@/components/public/visuels";

/**
 * Fiche B20 « Universités, encadreurs et laboratoires » du dossier développeur v7.5 (inchangée depuis la v3.1)
 * (Participer › Universités, encadreurs et laboratoires). « Accueillir le Campus Tour » ouvre le
 * formulaire de contact (objet « Université ou laboratoire ») ; « Devenir encadreur » et « Enregistrer
 * mon laboratoire » ouvrent l'inscription des profils FE-GCL-ENCADREUR-2026 et FE-GCL-LABORATOIRE-2026.
 * Aucune université, aucun laboratoire ni aucun professeur cité ; aucun montant d'indemnité ni de tarif.
 */
export const metadata: Metadata = pageMetadata({
  title: "Universités, encadreurs et laboratoires",
  description:
    "Derrière chaque bâtisseur, un encadreur. Universités, instituts supérieurs, professeurs, chercheurs et laboratoires : vous êtes au cœur du Programme Génération Contenu Local.",
  path: "/universites-laboratoires",
});

/** Documents valides publics (index des documents valides, rubrique 02). */
const MANUEL_MPE_HREF = "/telechargements/Manuel_Methodologie_GCL_Memoire_Projet_Entreprise_v3.1_GCL-MPE-2026-02.pdf";
const ENCADREUR_DOCS = [
  {
    title: "Manuel de la méthodologie GCL : mémoire-projet d'entreprise (version 3.1)",
    reference: "GCL-MPE-2026-02",
    href: MANUEL_MPE_HREF,
  },
  {
    title: "Manuel du référent scientifique et du centre de recherche",
    reference: "GCL-MRS-2026-02",
    href: "/telechargements/Manuel_Referent_Scientifique_GCL_v2_GCL-MRS-2026-02.pdf",
  },
  {
    title: "Charte d'intégrité académique (avec l'engagement de l'encadreur)",
    reference: "GCL-CHA-ACAD-2026-03",
    href: "/telechargements/Charte_Integrite_Academique_GCL-CHA-ACAD-2026-03.pdf",
  },
  {
    title: "Règlement-cadre de la propriété intellectuelle",
    reference: "GCL-PI-2026-01",
    href: "/telechargements/Reglement_Cadre_Propriete_Intellectuelle_GCL-PI-2026-01.pdf",
  },
];

function Block({ title, items }: { title: string; items: ReactNode[] }) {
  return (
    <div>
      <H3 className="text-xl">{title}</H3>
      <BulletList className="mt-4" items={items} />
    </div>
  );
}

export default function UniversitesLaboratoiresPage() {
  return (
    <>
      <PageHero
        title="Universités, encadreurs et laboratoires"
        lead="Derrière chaque bâtisseur, un encadreur."
        intro={
          <>
            <p>
              Aucune solution congolaise ne naît sans la science. Le Programme Génération Contenu Local repose sur la Triade
              d&apos;Innovation : un étudiant-chercheur, son encadreur scientifique et un laboratoire, réunis autour d&apos;un
              besoin réel d&apos;entreprise. Ce volet s&apos;inscrit dans la Loi n° 26/031 du 6 août 2026 relative à la recherche
              scientifique, technologique et à l&apos;innovation.
            </p>
            <p>
              Universités, instituts supérieurs, professeurs, chercheurs et laboratoires : vous êtes au cœur du Programme.
            </p>
          </>
        }
      />
      {/* Analyse du 9 novembre 2026 (§6) : appel a l'action principal et recherche des besoins filtree. */}
      <AudienceEntry audience="laboratoire" />

      <Section title="Universités et instituts supérieurs">
        <div className="grid gap-10">
          <Block
            title="Ce que le Programme vous apporte"
            items={[
              "Des sujets de recherche réels, issus des besoins des entreprises et organisés en 12 guichets sectoriels, pour toutes les filières.",
              "Le financement des projets de vos étudiants : bourses d'amorçage, frais d'expérimentation, encadrement.",
              "Un débouché pour vos diplômés : création d'entreprise, embauche ou poursuite en recherche avancée.",
              "Des liens durables avec les entreprises et la valorisation de la recherche de votre établissement.",
            ]}
          />
          <Block
            title="Comment participer"
            items={[
              "Accueillir le Campus Tour, gratuit pour toutes les universités, pour présenter les sujets à vos étudiants et à vos enseignants.",
              "Désigner un point de contact chargé de faciliter les conventions et le suivi des projets de vos étudiants.",
              "Associer vos laboratoires et vos centres de recherche aux projets du Programme.",
            ]}
          />
        </div>
      </Section>

      <Section title="Encadreurs scientifiques" muted illustration={<SideIllustration name="triade" />}>
        <Prose>
          <p>
            Directeurs de mémoire et de thèse, vous garantissez la rigueur scientifique des projets. Votre mémoire reste soutenu
            devant l&apos;université : le Programme y ajoute un besoin industriel concret et des moyens supplémentaires.
          </p>
        </Prose>
        <div className="mt-10 grid gap-10">
          <Block
            title="Votre rôle"
            items={[
              "Accompagner l'étudiant dans la traduction du verrou de l'entreprise en un plan de recherche rigoureux.",
              "Valider les étapes et les livrables du projet, ce qui conditionne le versement des tranches de bourse de l'étudiant.",
              "Assister au Jury Spécial en tant qu'encadreur de votre étudiant, sans voix délibérative.",
            ]}
          />
          <Block
            title="Ce que vous recevez"
            items={[
              "Une indemnité d'encadrement, prévue par la convention de chaque projet.",
              "Des sujets appliqués et l'accès aux entreprises, à leurs données et à leurs installations, dans le cadre de la convention.",
              <>
                Des outils dans votre tableau de bord : suivi de vos étudiants,{" "}
                <a href={MANUEL_MPE_HREF} className="font-semibold text-primary underline underline-offset-4">
                  Manuel de méthodologie du mémoire-projet
                </a>
                , modèle de plan de recherche, grille d&apos;évaluation du Jury Spécial.
              </>,
              "La reconnaissance de votre engagement, notamment au Local Content Share Award — Trophées du Contenu Local (distinctions académiques, dont l'Academic Mentor of the Year Award).",
            ]}
          />
          <Block
            title="Vos engagements"
            items={[
              "Respecter la confidentialité des informations des entreprises.",
              "Valider les livrables dans les délais prévus par la convention.",
              "Déclarer tout conflit d'intérêts.",
            ]}
          />
        </div>
        {/* Documents valides de la rubrique 02 « Encadreurs, universités et laboratoires » (accès libre). */}
        <ul aria-label="Documents des encadreurs" className="mt-10 grid max-w-4xl gap-3 sm:grid-cols-2">
          {ENCADREUR_DOCS.map((doc) => (
            <li key={doc.href}>
              <a
                href={doc.href}
                className="focus-ring flex h-full flex-col rounded-md border border-border bg-surface px-4 py-3 text-sm font-semibold text-foreground hover:border-primary"
              >
                {doc.title}
                <span className="mt-1 text-xs font-medium text-muted-foreground">
                  {doc.reference} · PDF
                </span>
              </a>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Laboratoires et centres de recherche">
        <Prose>
          <p>
            Les idées ne deviennent des produits qu&apos;en passant par le laboratoire. Vos équipements, vos méthodes et votre
            expérience sont indispensables aux projets du Programme.
          </p>
        </Prose>
        <div className="mt-10 grid gap-10">
          <Block
            title="Ce que le Programme vous apporte"
            items={[
              "Des projets financés dans vos domaines, issus des besoins réels des entreprises.",
              "La prise en charge des analyses et des essais réalisés pour les projets, selon une grille tarifaire convenue.",
              "Un accès privilégié aux verrous qui correspondent à vos domaines de compétence.",
              "L'attestation de laboratoire partenaire du Programme, délivrée par l'Incubateur.",
            ]}
          />
          <Block
            title="Comment travailler avec nous"
            items={[
              "Chaque accueil d'étudiant-chercheur fait l'objet d'une convention d'accueil entre l'Incubateur, votre laboratoire et l'étudiant (modèle disponible sur la plateforme).",
              "Vous présentez vos équipements, vos analyses et vos capacités d'accueil dans votre fiche ; le Programme vous propose les projets correspondants.",
              "Vous suivez les travaux confiés et déposez les rapports d'essais dans votre tableau de bord.",
            ]}
          />
        </div>
      </Section>

      <Section title="Rejoindre le Programme" tone="ink">
        <DataTable
          caption="Rejoindre le Programme"
          headers={["Vous êtes", "Démarche"]}
          rows={[
            ["Université ou institut supérieur", "Contactez-nous pour accueillir le Campus Tour et désigner votre point de contact."],
            ["Encadreur scientifique", "Créez votre compte et complétez la fiche FE-GCL-ENCADREUR-2026."],
            ["Laboratoire ou centre de recherche", "Créez votre compte et complétez la fiche FE-GCL-LABORATOIRE-2026."],
          ]}
        />
        <CtaRow className="mt-8">
          <CtaLink href={`${contactHref("universite")}#ecrivez-nous`}>Accueillir le Campus Tour</CtaLink>
          <CtaLink href={inscriptionHref("professeur")} variant="outline">
            Devenir encadreur
          </CtaLink>
          <CtaLink href={inscriptionHref("laboratoire")} variant="outline">
            Enregistrer mon laboratoire
          </CtaLink>
          <CtaLink href="/guichets" variant="outline">
            Voir les guichets
          </CtaLink>
        </CtaRow>
      </Section>
    </>
  );
}
