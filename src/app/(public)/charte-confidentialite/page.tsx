import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { CONFIDENTIALITY_DURATION } from "@/lib/legal";
import { BulletList } from "@/components/public/ui";
import { LegalPage, LegalSection } from "@/components/public/legal-page";

/** Fiche B11 « Charte de confidentialité des verrous et des technologies ». */
export const metadata: Metadata = pageMetadata({
  title: "Charte de confidentialité des verrous et des technologies",
  description:
    "Les règles qui protègent les besoins techniques et d'achat confiés par les entreprises et les procédés décrits par les détenteurs de technologies.",
  path: "/charte-confidentialite",
});

export default function CharteConfidentialitePage() {
  return (
    <LegalPage
      title="Charte de confidentialité des verrous et des technologies"
      intro={
        <p>
          Les entreprises confient au Programme leurs besoins techniques et d&apos;achat ; les détenteurs de technologies
          confient la description de leurs procédés. Ces informations ont une valeur stratégique. Cette charte fixe les
          règles qui les protègent.
        </p>
      }
    >
      <LegalSection title="1. Informations protégées">
        <p>
          Sont confidentielles toutes les informations non publiques transmises au Programme : identité d&apos;une entreprise
          ayant demandé l&apos;anonymat, besoins d&apos;achat, volumes et prix, spécifications et données techniques,
          procédés, résultats d&apos;essais, descriptions de technologies et de brevets non publiés.
        </p>
      </LegalSection>

      <LegalSection title="2. Dépôt anonyme d'un verrou">
        <p>
          Une entreprise peut publier un verrou sans le nom de l&apos;entreprise. Son identité doit toutefois être déclarée
          au Programme lors du dépôt. Elle n&apos;est communiquée qu&apos;aux personnes qui en ont strictement besoin pour
          traiter le verrou, après signature d&apos;un engagement de confidentialité. Le texte publié est validé par
          l&apos;entreprise avant mise en ligne.
        </p>
      </LegalSection>

      <LegalSection title="3. Accès limité au besoin d'en connaître">
        <p>
          Seules ont accès aux informations confidentielles les personnes qui en ont besoin pour le projet concerné :
          l&apos;étudiant-chercheur et son référent scientifique, la MPME ou le partenaire technologique pressenti, les
          membres du Jury Spécial, et les membres de l&apos;équipe du Programme chargés du dossier. Les accès sont nominatifs
          et enregistrés.
        </p>
      </LegalSection>

      <LegalSection title="4. Engagements de confidentialité">
        <BulletList
          items={[
            "Chaque étudiant-chercheur, référent, membre du jury et MPME ayant accès à des informations confidentielles signe un engagement de confidentialité avant tout accès.",
            "Au Guichet international, un accord de confidentialité est signé avec le détenteur de technologie avant tout échange détaillé.",
            "Les travaux académiques tirés d'un projet sont publiés dans le respect de la confidentialité convenue : l'entreprise peut demander le retrait de données sensibles ou un report de publication raisonnable, sans priver l'étudiant de sa soutenance.",
          ]}
        />
      </LegalSection>

      <LegalSection title="5. Conflits d'intérêts">
        <p>
          Toute personne ayant un intérêt dans une entreprise concernée par un dossier le déclare et ne participe pas à son
          évaluation. Lorsque le Programme détient une participation dans une entreprise issue de ses guichets, cette
          participation est déclarée au donneur d&apos;ordre et le dossier est évalué par une équipe distincte.
        </p>
      </LegalSection>

      <LegalSection title="6. Exceptions">
        <p>
          L&apos;obligation de confidentialité ne s&apos;applique pas aux informations déjà publiques, à celles que le
          destinataire détenait légitimement auparavant, ni à celles dont la communication est exigée par la loi ou par une
          autorité judiciaire ou administrative compétente ; dans ce dernier cas, l&apos;entreprise concernée en est
          informée, sauf interdiction légale.
        </p>
      </LegalSection>

      <LegalSection title="7. Durée">
        <p>
          Les engagements de confidentialité s&apos;appliquent pendant toute la durée du projet et pendant{" "}
          {CONFIDENTIALITY_DURATION} après sa fin, sauf durée différente prévue par la convention.
        </p>
      </LegalSection>

      <LegalSection title="8. Manquement">
        <p>
          Tout manquement à cette charte entraîne l&apos;exclusion immédiate du Programme de la personne concernée, sans
          préjudice des actions que l&apos;entreprise ou le détenteur de technologie lésé peut engager. Tout incident est
          signalé à{" "}
          <a href="mailto:protection.donnees@generationcontenulocal.cd" className="text-primary underline underline-offset-2 [overflow-wrap:anywhere]">
            protection.donnees@generationcontenulocal.cd
          </a>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
