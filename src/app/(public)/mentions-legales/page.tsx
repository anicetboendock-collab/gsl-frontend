import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { HOSTING_PROVIDER } from "@/lib/legal";
import { BulletList } from "@/components/public/ui";
import { LegalPage, LegalSection } from "@/components/public/legal-page";

/** Fiche B11 « Mentions légales » (dossier développeur v7.5). */
export const metadata: Metadata = pageMetadata({
  title: "Mentions légales",
  description:
    "Mentions légales du site generationcontenulocal.cd : éditeur, directeur de la publication, hébergement, nature du Programme, propriété intellectuelle et droit applicable.",
  path: "/mentions-legales",
});

export default function MentionsLegalesPage() {
  return (
    <LegalPage title="Mentions légales">
      <LegalSection title="Éditeur du site">
        <p>
          Le site generationcontenulocal.cd et la plateforme associée sont édités par l&apos;Incubateur Génération Contenu
          Local (IGCL-ASBL), association sans but lucratif de droit congolais, dont le siège est situé Boulevard Sendwe n°
          5058, Kalamu, Kinshasa, République démocratique du Congo. L&apos;Incubateur porte le Programme Génération Contenu
          Local, initiative privée d&apos;intérêt public.
        </p>
        <p>
          Contact : <a href="mailto:contact@generationcontenulocal.cd" className="text-primary underline underline-offset-2 [overflow-wrap:anywhere]">contact@generationcontenulocal.cd</a>{" "}
          · Téléphone : <a href="tel:+243829990005" className="text-primary underline underline-offset-2">+243 82 999 0005</a> ·
          Assistance technique :{" "}
          <a href="mailto:support@generationcontenulocal.cd" className="text-primary underline underline-offset-2 [overflow-wrap:anywhere]">
            support@generationcontenulocal.cd
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Directeur de la publication">
        <p>
          Monsieur Henrys ZAWADI ZAGABE, Président du Conseil d&apos;administration de l&apos;Incubateur Génération Contenu
          Local.
        </p>
      </LegalSection>

      <LegalSection title="Hébergement">
        <p>Le site est hébergé par {HOSTING_PROVIDER}.</p>
      </LegalSection>

      <LegalSection title="Nature du Programme">
        <p>
          Génération Contenu Local est une initiative privée d&apos;intérêt public. Elle contribue à la mise en œuvre de la
          Loi n° 26/017 du 30 juin 2026 relative à la sous-traitance, de la Loi n° 26/018 du 30 juin 2026 relative au
          contenu local et de la Loi n° 26/031 du 6 août 2026 relative à la recherche scientifique, technologique et à
          l&apos;innovation.
        </p>
        <p>
          Le Programme n&apos;est pas un organe de l&apos;État. Il ne délivre aucun agrément, aucune autorisation ni aucune
          certification réglementaire, et ne se substitue pas à l&apos;Autorité de Régulation de la Sous-traitance dans le
          Secteur Privé (ARSP) ni à aucune autre autorité publique.
        </p>
      </LegalSection>

      <LegalSection title="Propriété intellectuelle">
        <p>
          L&apos;ensemble des contenus du site (textes, logos, graphismes, guides, documents téléchargeables) est la
          propriété de Génération Contenu Local, sauf mention contraire. Les méthodes et outils du Programme, notamment le
          Score GCL, l&apos;Indice de Valeur Partagée (IVP), les calculateurs du coût complet de possession (TCO) et la
          grille du Jury Spécial, sont des méthodologies propriétaires du Programme. Toute reproduction ou utilisation
          commerciale sans autorisation écrite est interdite. La citation à des fins d&apos;information, d&apos;enseignement ou
          de recherche est autorisée avec mention de la source.
        </p>
      </LegalSection>

      <LegalSection title="Informations publiées et outils">
        <BulletList
          items={[
            "Les chiffres présentés comme objectifs ou projections sont des prévisions et non des résultats acquis.",
            "Les calculateurs TCO sont fournis à titre indicatif, en attendant leur revue indépendante. Leurs résultats ne constituent ni un avis fiscal, ni un avis juridique, ni une décision d'attribution de marché.",
            "Les résumés de textes de loi présentés sur le site ne remplacent pas les textes officiels publiés au Journal officiel de la République démocratique du Congo.",
          ]}
        />
      </LegalSection>

      <LegalSection title="Liens externes">
        <p>
          Le site peut renvoyer vers des sites tiers. Génération Contenu Local n&apos;exerce aucun contrôle sur leur contenu
          et n&apos;en assume pas la responsabilité.
        </p>
      </LegalSection>

      <LegalSection title="Droit applicable">
        <p>
          Les présentes mentions sont régies par le droit congolais. Tout litige relève des juridictions compétentes de
          Kinshasa.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
