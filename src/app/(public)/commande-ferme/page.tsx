import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { FORMS, TCO_DONNEUR_ORDRE } from "@/lib/public-links";
import { BulletList, CtaLink, CtaRow, DataTable, Note, PageHero, Prose, Section } from "@/components/public/ui";
import { DeposerVerrouLink } from "@/components/public/deposer-verrou-link";
import { SideIllustration } from "@/components/public/visuels";

/** Fiche B16 « La commande ferme » du dossier développeur v7.5 (parcours de 24 mois ; maturité selon la grille GCL-TRL-2026-01, note COR 3.1). */
export const metadata: Metadata = pageMetadata({
  title: "La commande ferme",
  description:
    "La commande ne supprime pas l'écart de coût initial : elle finance le chemin qui y met fin. Commande ferme R&D puis contrat de sous-traitance de 36 mois.",
  path: "/commande-ferme",
});

export default function CommandeFermePage() {
  return (
    <>
      <PageHero
        title="La commande ferme"
        lead="La commande ne supprime pas l'écart de coût initial : elle finance le chemin qui y met fin."
      />

      <Section title="Pourquoi une commande ferme ?">
        <Prose>
          <p>
            Une MPME congolaise qui démarre une production coûte souvent plus cher que l&apos;importé : ses volumes sont
            faibles et ses équipes apprennent. Ses coûts baissent à mesure que sa production cumulée augmente. Sans
            visibilité sur ses ventes, elle n&apos;investit pas ; sans investissement, elle ne devient jamais compétitive.
          </p>
          <p>
            La commande ferme rompt ce cercle : un donneur d&apos;ordre s&apos;engage à l&apos;avance sur un besoin précis, ce qui
            donne au chercheur les moyens de trouver la solution et à la MPME le volume nécessaire pour devenir compétitive.
          </p>
        </Prose>
      </Section>

      <Section title="Deux étapes, un même engagement" muted>
        <DataTable
          caption="Deux étapes, un même engagement"
          headers={["Étape", "Ce que finance l'entreprise", "Résultat"]}
          rows={[
            [
              "1. Commande ferme R&D",
              "Un projet de recherche sur son propre verrou, mené par un étudiant-chercheur, son encadreur et un laboratoire, via l'Incubateur Génération Contenu Local.",
              "Une solution validée devant le Jury Spécial et en conditions réelles.",
            ],
            [
              "2. Commande ferme de 36 mois",
              "L'achat de la solution validée, par un contrat de sous-traitance portant sur un volume défini pendant 36 mois.",
              "Une MPME congolaise qui produit, emploie et devient compétitive.",
            ],
          ]}
        />
      </Section>

      <Section title="Le cadre légal">
        <Prose>
          <p>
            La commande ferme R&amp;D est un moyen privé de mettre en œuvre l&apos;article 18 de la Loi n° 26/018 du 30 juin
            2026 relative au contenu local, qui demande aux entreprises de consacrer une part de leurs dépenses
            d&apos;investissement à la recherche et à l&apos;innovation avec les universités et centres de recherche congolais,
            et d&apos;élaborer un programme de développement des fournisseurs locaux. Le volet recherche s&apos;inscrit dans la
            Loi n° 26/031 du 6 août 2026 relative à la recherche scientifique, technologique et à l&apos;innovation.
          </p>
        </Prose>
        <Note className="mt-4">
          Le financement d&apos;une commande ferme est distinct du Fonds national de promotion du contenu local prévu par la
          Loi n° 26/018 : une entreprise peut mobiliser les deux, sans les confondre.
        </Note>
      </Section>

      <Section title="Comment ça marche" muted>
        <DataTable
          caption="Comment ça marche"
          headers={["Étape", "Ce qui se passe"]}
          rows={[
            ["1. Dépôt du verrou", "L'entreprise décrit son besoin sur la plateforme et indique le budget qu'elle consacre à la recherche."],
            ["2. Mise en relation", "L'Incubateur identifie l'étudiant-chercheur, l'encadreur et le laboratoire compétents."],
            [
              "3. Recherche",
              "Douze mois de travaux en deux périodes de six mois, suivis par un tuteur désigné par l'entreprise, jusqu'au niveau de maturité fixé par le TDR du sujet (échelle TRL, grille GCL-TRL-2026-01).",
            ],
            ["4. Jury Spécial", "L'entreprise qui a validé le sujet siège au Jury Spécial, présidé par un représentant de l'Incubateur, et évalue la solution avec voix délibérative."],
            [
              "5. Contrat de 36 mois",
              "Pendant la seconde année, la solution retenue est portée jusqu'au lot pilote, puis débouche sur un contrat de sous-traitance avec une MPME existante ou créée par le chercheur.",
            ],
          ]}
        />
      </Section>

      <Section title="Une valeur qui reste au pays : l'IVP opérationnel" illustration={<SideIllustration name="carte-rdc" />}>
        <Prose>
          <p>
            Pour accéder à une commande ferme de 36 mois, la MPME démontre qu&apos;une part suffisante du contrat restera dans
            l&apos;économie congolaise, à l&apos;aide de l&apos;Indice de Valeur Partagée (IVP) opérationnel :
          </p>
        </Prose>
        <p
          className="my-6 max-w-3xl overflow-x-auto rounded-lg bg-primary-50 px-6 py-5 text-center font-mono text-lg font-semibold text-primary-700 sm:text-xl dark:bg-primary-700/20 dark:text-primary-100"
          aria-label="IVP égale S plus F plus R plus E, divisé par CF, supérieur ou égal à 0,65"
        >
          IVP = (S + F + R + E) / CF ≥ 0,65
        </p>
        <BulletList
          items={[
            <>
              <strong>S</strong> : salaires versés aux jeunes diplômés et techniciens locaux recrutés ;
            </>,
            <>
              <strong>F</strong> : impôts et cotisations versés à l&apos;État et aux organismes sociaux ;
            </>,
            <>
              <strong>R</strong> : part réinvestie dans la recherche et le développement ;
            </>,
            <>
              <strong>E</strong> : achats auprès d&apos;autres MPME congolaises ;
            </>,
            <>
              <strong>CF</strong> : montant total du contrat de 36 mois.
            </>,
          ]}
        />
        <Prose className="mt-4">
          <p>Le seuil de 0,65 est un seuil de recevabilité ; l&apos;indice n&apos;est pas plafonné.</p>
        </Prose>
      </Section>

      <Section title="Ce que chacun y gagne" muted>
        <DataTable
          caption="Ce que chacun y gagne"
          headers={["Pour…", "Bénéfices"]}
          rows={[
            [
              "L'entreprise donneuse d'ordre",
              "Une solution conçue pour son besoin ; un fournisseur proche ; des actions concrètes et documentées au regard des lois sur la sous-traitance et le contenu local ; une contribution visible à sa politique RSE.",
            ],
            ["Le chercheur", "Un sujet utile, financé et encadré ; une perspective de création d'entreprise ou d'embauche."],
            [
              "La MPME",
              "Un volume garanti pendant 36 mois pour investir, former et devenir compétitive ; un contrat qui facilite l'accès au financement.",
            ],
            ["Le pays", "Des importations remplacées, des emplois qualifiés, des recettes fiscales et une recherche utile."],
          ]}
        />
        <CtaRow className="mt-8">
          <DeposerVerrouLink />
          <CtaLink href={FORMS.demandePresentation} variant="outline">
            Demander une présentation
          </CtaLink>
          <CtaLink href={TCO_DONNEUR_ORDRE} variant="outline">
            Calculer le coût complet (TCO)
            <span className="rounded-full bg-accent-100 px-2 py-0.5 text-xs font-semibold text-accent-foreground">outil indicatif</span>
          </CtaLink>
        </CtaRow>
      </Section>
    </>
  );
}
