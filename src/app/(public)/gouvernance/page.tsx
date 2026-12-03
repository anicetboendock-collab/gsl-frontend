import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { contactHref } from "@/lib/public-links";
import { serverApi } from "@/lib/server-api";
import { EQUIPE_CONTACT, type EquipePage } from "@/lib/equipe";
import { BulletList, CtaLink, CtaRow, DataTable, PageHero, Prose, Section } from "@/components/public/ui";
import { EquipeContact, EquipeGroupes } from "@/components/public/equipe-fiches";
import { SideIllustration } from "@/components/public/visuels";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";

/**
 * Fiche B13 « Gouvernance et éthique » du dossier développeur v7.5 : contenu entierement
 * remplace, presentation par fonction, sans aucun nom de personne ni ancienne reference.
 *
 * Demande du client du 19 novembre 2026 : en haut de la page, « Le Conseil d'Administration », puis la Coordination avec
 * « Rencontrer notre équipe », puis les autres volets. Fiches gérées dans Administration > Gouvernance : Conseil et équipe
 * (API /equipe) ; nom, photo et présentation publiés seulement avec l'accord écrit de la personne, sinon l'intitulé de la
 * fonction seul. API indisponible : les deux sections gardent leur texte, sans fiches.
 */
export const metadata: Metadata = pageMetadata({
  title: "Gouvernance et éthique",
  description:
    "Une initiative privée, des règles publiques : qui porte Génération Contenu Local, comment les décisions sont prises et quelles règles garantissent leur indépendance.",
  path: "/gouvernance",
});

async function loadEquipe(): Promise<EquipePage | null> {
  try {
    return await serverApi<EquipePage>("/equipe");
  } catch {
    return null;
  }
}

export default async function GouvernancePage() {
  const equipe = await loadEquipe();
  const contact = equipe?.contact ?? EQUIPE_CONTACT;

  return (
    <>
      <PageHero
        title="Gouvernance et éthique"
        lead="Une initiative privée, des règles publiques."
        intro={
          <p>
            La confiance des étudiants, des entreprises, des universités et des institutions est la première ressource du
            Programme. Cette page explique qui porte Génération Contenu Local, comment les décisions sont prises et
            quelles règles garantissent leur indépendance.
          </p>
        }
      />

      <Section id="conseil-administration" title="Le Conseil d'Administration">
        <Prose>
          <p>
            Organe de l&apos;Incubateur Génération Contenu Local, le Conseil d&apos;Administration fixe les grandes
            orientations du Programme, valide les décisions structurantes et le budget, contrôle la gestion et l&apos;impact.
          </p>
        </Prose>
        {equipe && equipe.conseil.length > 0 && (
          <div className="mt-8">
            <EquipeGroupes groupes={equipe.conseil} testId="equipe-conseil" />
          </div>
        )}
        <EquipeContact contact={contact} />
      </Section>

      <Section id="coordination" title="La Coordination" muted>
        <Prose>
          <p>
            La Coordination Générale pilote le Programme au quotidien, met en œuvre les orientations du Conseil
            d&apos;Administration et coordonne les directions : la Direction administrative et financière (budgets,
            comptabilité, contrats, ressources humaines, conformité juridique) et la Direction technologique et numérique
            (plateforme, cybersécurité, hébergement et protection des données).
          </p>
        </Prose>
      </Section>

      <Section id="rencontrer-notre-equipe" title="Rencontrer notre équipe" muted>
        {!equipe ? (
          <ServiceUnavailable>La présentation de l&apos;équipe est momentanément indisponible.</ServiceUnavailable>
        ) : equipe.equipe.length > 0 ? (
          <EquipeGroupes groupes={equipe.equipe} testId="equipe-equipe" />
        ) : (
          <Prose>
            <p>L&apos;équipe du Programme sera présentée ici.</p>
          </Prose>
        )}
        <EquipeContact contact={contact} />
      </Section>

      <Section title="Qui porte le Programme">
        <Prose>
          <p>
            Génération Contenu Local est une initiative portée par l&apos;Incubateur Génération Contenu Local, association
            sans but lucratif de droit congolais dont le siège est à Kinshasa (Kalamu).
          </p>
          <p>
            Le Programme est une initiative privée d&apos;intérêt public. Ce n&apos;est pas une administration : il ne délivre
            ni agrément ni autorisation, et ne se substitue ni à l&apos;Autorité de Régulation de la Sous-traitance dans le
            Secteur Privé (ARSP) ni à aucune autre autorité publique.
          </p>
        </Prose>
      </Section>

      <Section title="Le cadre légal" muted>
        <Prose>
          <p>Le Programme contribue à la mise en œuvre de trois lois :</p>
        </Prose>
        <div className="mt-4">
          <DataTable
            caption="Le cadre légal"
            headers={["Loi", "Ce qu'elle encadre"]}
            rows={[
              ["Loi n° 26/017 du 30 juin 2026", "La sous-traitance dans le secteur privé"],
              ["Loi n° 26/018 du 30 juin 2026", "Le contenu local"],
              [
                "Loi n° 26/031 du 6 août 2026",
                "La recherche scientifique, technologique et l'innovation : base du volet recherche du Programme",
              ],
            ]}
          />
        </div>
      </Section>

      <Section title="Notre organisation">
        <DataTable
          caption="Notre organisation"
          headers={["Niveau", "Rôle"]}
          rows={[
            [
              "Conseil d'Administration",
              "Organe de l'Incubateur Génération Contenu Local. Fixe les grandes orientations du Programme, valide les décisions structurantes et le budget, contrôle la gestion et l'impact.",
            ],
            [
              "Coordination Générale",
              "Pilote le Programme au quotidien, met en œuvre les orientations du Conseil d'Administration et coordonne les directions.",
            ],
            [
              "Direction administrative et financière",
              "Placée sous l'autorité de la Coordination Générale. Budgets, comptabilité, contrats, ressources humaines, conformité juridique.",
            ],
            [
              "Direction technologique et numérique",
              "Placée sous l'autorité de la Coordination Générale. Plateforme, cybersécurité, hébergement et protection des données.",
            ],
          ]}
        />
      </Section>

      <Section title="Le Collège des Parrains Institutionnels" muted illustration={<SideIllustration name="carte-rdc" />}>
        <Prose>
          <p>
            Des personnalités du monde institutionnel, économique, académique et de la société civile soutiennent,{" "}
            <strong>à titre personnel</strong>, l&apos;action du Programme. Réunies au sein du Collège des Parrains
            Institutionnels, elles :
          </p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            "portent la vision du Programme auprès des institutions et des partenaires nationaux et internationaux ;",
            "facilitent le dialogue avec les grandes entreprises sur les besoins d'achat et les commandes fermes ;",
            "conseillent la direction sur les grandes orientations.",
          ]}
        />
        <Prose className="mt-4">
          <p>
            Le Collège a un <strong>rôle consultatif</strong>. Ses membres ne participent ni à la sélection des projets ni à
            l&apos;évaluation des dossiers.
          </p>
          <p>
            Leur rôle, leurs engagements et leur mandat (trois ans renouvelables, sans présidence, bénévole ou rémunéré
            selon des résultats définis à l&apos;avance et publiés) sont fixés par la Charte du Collège des Parrains
            institutionnels (GCL-CHA-PAR-2026-06), téléchargeable sur la page{" "}
            <Link href="/ressources" className="font-medium text-primary underline underline-offset-2">
              Ressources
            </Link>
            . La liste des parrains est publiée au fil de leurs acceptations écrites.
          </p>
        </Prose>
      </Section>

      <Section id="jury-special" title="Le Jury Spécial : une évaluation indépendante">
        <Prose>
          <p>
            Les projets des étudiants-chercheurs sont évalués par le <strong>Jury Spécial</strong>, sous l&apos;angle des
            affaires.
          </p>
          <p>
            Le Jury Spécial est composé d&apos;un représentant de l&apos;Incubateur, qui le préside ; d&apos;un représentant de
            l&apos;entreprise ou de l&apos;institution qui a validé le sujet ; d&apos;un universitaire indépendant de la
            discipline, extérieur à l&apos;université du candidat ; d&apos;un expert sectoriel du guichet concerné ; et, pour le
            jury de sortie, d&apos;un expert financier. L&apos;encadreur assiste au jury sans voix délibérative. Les membres
            déclarent tout conflit d&apos;intérêts et se retirent des délibérations concernées.
          </p>
          <p>
            La réalité et la qualité des résultats sont vérifiées par le Comité technique de maturité, avec des experts
            indépendants, selon la grille GCL-TRL-2026-01.
          </p>
        </Prose>
      </Section>

      <Section title="Des outils ouverts à la vérification" muted>
        <Prose>
          <p>
            Les méthodes du Programme (Score GCL, Indice de Valeur Partagée, calculateurs du coût complet) sont
            documentées dans des notes méthodologiques. Les calculateurs sont utilisés à titre indicatif jusqu&apos;à leur
            revue indépendante.
          </p>
        </Prose>
      </Section>

      <Section title="Nos principes de transparence">
        <ol className="max-w-3xl list-decimal space-y-3 pl-6 text-base leading-relaxed text-foreground/90 marker:font-semibold marker:text-kicker">
          <li>
            <strong>Journal d&apos;audit.</strong> Les actions importantes (validations, changements de statut, accès aux
            données sensibles) sont enregistrées et horodatées.
          </li>
          <li>
            <strong>Traçabilité des décisions.</strong> Chaque décision de sélection, d&apos;évaluation ou de validation est
            motivée et peut être justifiée.
          </li>
          <li>
            <strong>Séparation des responsabilités.</strong> L&apos;orientation, la gestion, le contrôle financier et
            l&apos;exploitation technique sont confiés à des personnes distinctes.
          </li>
          <li>
            <strong>Gestion des conflits d&apos;intérêts.</strong> Les conflits d&apos;intérêts sont déclarés et traités selon
            des règles écrites à chaque niveau. Lorsque le Programme détient une participation dans une entreprise issue de
            ses guichets, elle est déclarée et le dossier est évalué par une équipe distincte.
          </li>
          <li>
            <strong>Publication.</strong> La liste des partenaires et les documents dont la diffusion est autorisée sont
            rendus publics.
          </li>
        </ol>
      </Section>

      <Section title="Signaler un manquement" muted>
        <Prose>
          <p>
            Vous constatez une pratique contraire à ces règles, un conflit d&apos;intérêts non déclaré ou une demande
            d&apos;argent abusive ? Signalez-le : votre signalement est traité de façon confidentielle.
          </p>
        </Prose>
        <CtaRow className="mt-8">
          <CtaLink href={contactHref("manquement")}>Signaler un manquement</CtaLink>
          <CtaLink href="/charte-confidentialite" variant="outline">
            Charte de confidentialité
          </CtaLink>
          <CtaLink href="/contact" variant="outline">
            Contact
          </CtaLink>
        </CtaRow>
      </Section>
    </>
  );
}
