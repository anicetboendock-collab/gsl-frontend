import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { SERVERS_LOCATION } from "@/lib/legal";
import { BulletList, DataTable } from "@/components/public/ui";
import { LegalPage, LegalSection } from "@/components/public/legal-page";

/** Fiche B11 « Politique de confidentialité et de protection des données ». */
export const metadata: Metadata = pageMetadata({
  title: "Politique de confidentialité et de protection des données",
  description:
    "Quelles données Génération Contenu Local collecte, pourquoi, avec qui elles sont partagées et quels sont vos droits, conformément à l'Ordonnance-loi n° 23/010 du 13 mars 2023 portant Code du numérique.",
  path: "/confidentialite",
});

const mail = (
  <a href="mailto:protection.donnees@generationcontenulocal.cd" className="text-primary underline underline-offset-2 [overflow-wrap:anywhere]">
    protection.donnees@generationcontenulocal.cd
  </a>
);

export default function ConfidentialitePage() {
  return (
    <LegalPage
      title="Politique de confidentialité et de protection des données"
      intro={
        <p>
          Génération Contenu Local traite des données personnelles et des informations d&apos;entreprises pour faire
          fonctionner son Programme. Cette politique explique quelles données sont collectées, pourquoi, avec qui elles
          sont partagées et quels sont vos droits. Elle est établie conformément à l&apos;Ordonnance-loi n° 23/010 du 13
          mars 2023 portant Code du numérique.
        </p>
      }
    >
      <LegalSection title="1. Responsable du traitement">
        <p>
          Le responsable du traitement est l&apos;Incubateur Génération Contenu Local (IGCL-ASBL), Boulevard Sendwe n°
          5058, Kalamu, Kinshasa, téléphone +243 82 999 0005. Contact pour toute question relative à vos données : {mail}.
        </p>
      </LegalSection>

      <LegalSection title="2. Données collectées">
        <DataTable
          caption="Données collectées selon votre profil"
          headers={["Vous êtes", "Données collectées"]}
          rows={[
            [
              "Étudiant ou chercheur",
              "Identité, date de naissance, coordonnées, université ou laboratoire, niveau d'études, discipline, résumé du projet, accord du référent scientifique, relevés de notes ou CV",
            ],
            ["Encadreur ou laboratoire", "Identité, fonction, institution, domaines de compétence, équipements"],
            [
              "MPME",
              "Identité du dirigeant, coordonnées, données de l'entreprise (statuts, RCCM, effectifs, capacités, chiffre d'affaires déclaré), réponses aux grilles d'évaluation",
            ],
            [
              "Entreprise donneuse d'ordre",
              "Identité et fonction des interlocuteurs, données de l'entreprise, verrous techniques et besoins d'achat",
            ],
            ["Détenteur de technologie", "Identité, coordonnées, description de la technologie, informations sur les brevets"],
            [
              "Tout visiteur",
              "Données de navigation techniques (adresse IP, pages consultées), données saisies dans les formulaires de contact, d'invitation ou de téléchargement",
            ],
          ]}
        />
      </LegalSection>

      <LegalSection title="3. Pourquoi nous les utilisons">
        <BulletList
          items={[
            "examiner votre candidature ou votre enregistrement et gérer votre compte ;",
            "vous mettre en relation avec une entreprise, une MPME, un laboratoire ou un détenteur de technologie ;",
            "préparer et suivre les conventions, les évaluations du Jury Spécial et les bootcamps ;",
            "calculer les indicateurs du Programme (Score GCL, IVP) et produire des statistiques anonymisées ;",
            "vous inviter aux événements et vous informer du Programme, si vous l'avez accepté ;",
            "assurer la sécurité de la plateforme et prévenir la fraude.",
          ]}
        />
        <p>
          Ces traitements reposent sur votre consentement, sur l&apos;exécution de la convention ou de l&apos;inscription que
          vous avez demandée, et sur l&apos;intérêt légitime du Programme à fonctionner de façon sûre.
        </p>
      </LegalSection>

      <LegalSection title="4. Avec qui nous les partageons">
        <p>
          Vos données ne sont communiquées qu&apos;aux personnes qui en ont besoin pour le parcours qui vous concerne :
          l&apos;entreprise partenaire de votre projet, votre référent scientifique, les membres du Jury Spécial, les
          prestataires techniques de la plateforme et, le cas échéant, le cabinet indépendant chargé de certifier les
          résultats. Tous sont tenus à la confidentialité.
        </p>
        <p>
          Génération Contenu Local ne vend ni ne loue aucune donnée personnelle. Les données ne sont communiquées à une
          autorité publique que si la loi l&apos;exige.
        </p>
      </LegalSection>

      <LegalSection title="5. Hébergement et transferts">
        <p>
          Les données sont hébergées sur des serveurs situés {SERVERS_LOCATION}. Lorsque des données sont stockées ou
          consultées hors de la RDC, le Programme veille à ce qu&apos;elles bénéficient de garanties de sécurité et de
          confidentialité appropriées.
        </p>
      </LegalSection>

      <LegalSection title="6. Durée de conservation">
        <DataTable
          caption="Durée de conservation proposée"
          headers={["Données", "Durée de conservation proposée"]}
          rows={[
            ["Compte inactif, sans convention", "3 ans après la dernière connexion"],
            ["Candidature non retenue", "2 ans après la décision"],
            ["Dossier lié à une convention ou à un contrat", "Durée de la convention, puis 10 ans"],
            ["Formulaires de contact, d'invitation ou de téléchargement", "2 ans après le dernier échange"],
            ["Données de navigation", "13 mois au plus"],
          ]}
        />
      </LegalSection>

      <LegalSection title="7. Sécurité">
        <p>
          Le Programme met en œuvre des mesures techniques et organisationnelles adaptées : connexion sécurisée (HTTPS),
          accès restreints selon les profils, journalisation des accès, sauvegardes. Les informations confidentielles des
          entreprises font l&apos;objet de règles renforcées, décrites dans la{" "}
          <Link href="/charte-confidentialite" className="text-primary underline underline-offset-2">
            Charte de confidentialité
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="8. Vos droits">
        <p>
          Vous pouvez à tout moment demander l&apos;accès à vos données, leur rectification, leur effacement, la limitation
          de leur traitement, ou vous opposer à leur utilisation, notamment à des fins d&apos;information. Vous pouvez retirer
          votre consentement à tout moment. Adressez votre demande à {mail}, en justifiant de votre identité. Une réponse
          vous est apportée dans un délai d&apos;un mois. Vous pouvez également saisir l&apos;autorité compétente en matière de
          protection des données à caractère personnel.
        </p>
      </LegalSection>

      <LegalSection id="cookies" title="9. Cookies">
        <p>
          Le site utilise des cookies strictement nécessaires à son fonctionnement (session, sécurité, langue). Les cookies
          de mesure d&apos;audience ne sont déposés qu&apos;avec votre accord, recueilli par un bandeau lors de votre première
          visite.
        </p>
      </LegalSection>

      <LegalSection title="10. Personnes mineures">
        <p>
          La plateforme s&apos;adresse aux personnes majeures. La participation de personnes mineures à un dispositif
          spécifique du Programme se fait uniquement avec l&apos;autorisation écrite de leurs parents ou représentants
          légaux.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
