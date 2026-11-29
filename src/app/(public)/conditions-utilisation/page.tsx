import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { BulletList } from "@/components/public/ui";
import { LegalPage, LegalSection } from "@/components/public/legal-page";

/** Fiche B11 « Conditions d'utilisation de la plateforme ». */
export const metadata: Metadata = pageMetadata({
  title: "Conditions d'utilisation de la plateforme",
  description:
    "Conditions d'accès et d'utilisation du site et de la plateforme Génération Contenu Local : accès gratuit, compte, règles de conduite, contenus déposés et responsabilité.",
  path: "/conditions-utilisation",
});

export default function ConditionsUtilisationPage() {
  return (
    <LegalPage title="Conditions d'utilisation de la plateforme">
      <LegalSection title="1. Objet">
        <p>
          Les présentes conditions régissent l&apos;accès et l&apos;utilisation du site et de la plateforme Génération Contenu
          Local. Créer un compte ou utiliser la plateforme vaut acceptation de ces conditions.
        </p>
      </LegalSection>

      <LegalSection title="2. Accès gratuit">
        <p>
          L&apos;inscription, le dépôt d&apos;un dossier et la mise en relation sont gratuits pour les étudiants, les
          chercheurs et les MPME. Personne n&apos;est autorisé à demander un paiement au nom du Programme pour ces services.
          Toute sollicitation de ce type doit être signalée à{" "}
          <a href="mailto:contact@generationcontenulocal.cd" className="text-primary underline underline-offset-2 [overflow-wrap:anywhere]">
            contact@generationcontenulocal.cd
          </a>{" "}
          ou au +243 82 999 0005.
        </p>
      </LegalSection>

      <LegalSection title="3. Votre compte">
        <BulletList
          items={[
            "Vous fournissez des informations exactes, complètes et à jour.",
            "Un compte est personnel. Vous ne créez qu'un seul compte par personne ou par entreprise.",
            "Vous gardez vos identifiants confidentiels et vous êtes responsable de l'usage de votre compte.",
            "Toute fausse déclaration, notamment sur l'identité, les diplômes, l'origine des produits ou la composition du capital d'une entreprise, peut entraîner la suspension du compte.",
          ]}
        />
      </LegalSection>

      <LegalSection title="4. Règles de conduite">
        <p>
          Il est interdit d&apos;utiliser la plateforme pour : usurper une identité ; déposer des contenus illicites,
          trompeurs ou plagiés ; copier ou extraire en masse les données de la plateforme ; contourner les règles de
          confidentialité ; démarcher les autres utilisateurs à des fins étrangères au Programme ; porter atteinte au
          fonctionnement ou à la sécurité de la plateforme.
        </p>
      </LegalSection>

      <LegalSection title="5. Contenus que vous déposez">
        <p>
          Vous restez propriétaire des contenus que vous déposez (dossiers, projets, descriptions techniques). Vous
          autorisez le Programme à les utiliser uniquement pour le traitement de votre dossier, la mise en relation et
          l&apos;évaluation, dans le respect de la{" "}
          <Link href="/charte-confidentialite" className="text-primary underline underline-offset-2">
            Charte de confidentialité
          </Link>
          . Vous garantissez disposer des droits nécessaires sur ces contenus.
        </p>
      </LegalSection>

      <LegalSection title="6. Ce que la plateforme ne garantit pas">
        <BulletList
          items={[
            "La mise en relation avec une entreprise n'est ni automatique ni garantie : elle dépend des besoins réels exprimés.",
            "Le Programme ne garantit ni l'obtention d'un marché, ni un financement, ni une embauche.",
            "Les outils de calcul et d'évaluation sont fournis à titre indicatif.",
            "Le Programme ne délivre aucun agrément et ne se substitue à aucune autorité publique.",
          ]}
        />
      </LegalSection>

      <LegalSection title="7. Suspension et clôture">
        <p>
          Le Programme peut suspendre ou clôturer un compte en cas de manquement aux présentes conditions, après en avoir
          informé l&apos;utilisateur, sauf urgence. Vous pouvez clôturer votre compte à tout moment ; les données sont alors
          traitées comme le prévoit la{" "}
          <Link href="/confidentialite" className="text-primary underline underline-offset-2">
            Politique de confidentialité
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="8. Responsabilité">
        <p>
          Le Programme s&apos;efforce d&apos;assurer la disponibilité et l&apos;exactitude de la plateforme, sans pouvoir garantir
          l&apos;absence d&apos;interruption ou d&apos;erreur. Sa responsabilité ne peut être engagée pour les décisions prises par
          les utilisateurs sur la base des informations ou outils de la plateforme, ni pour les relations contractuelles
          conclues entre utilisateurs.
        </p>
      </LegalSection>

      <LegalSection title="9. Modification et droit applicable">
        <p>
          Ces conditions peuvent être modifiées ; la version en vigueur est celle publiée sur le site, et les utilisateurs
          sont informés de toute modification importante. Elles sont régies par le droit congolais. Tout litige relève des
          juridictions compétentes de Kinshasa, après une tentative de règlement amiable.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
