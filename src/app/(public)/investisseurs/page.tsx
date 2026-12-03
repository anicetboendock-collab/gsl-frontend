import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { AudienceEntry } from "@/components/fiches/audience-entry";
import { FORMS } from "@/lib/public-links";
import { PartnersContact } from "@/components/public/contact-blocks";
import { BulletList, Callout, CtaLink, CtaRow, DataTable, FigureTable, H3, Note, PageHero, Prose, Section, Steps } from "@/components/public/ui";
import { InfographicSection } from "@/components/public/infographic";
import { RegistreNote } from "@/components/public/service-notices";
import { SideIllustration } from "@/components/public/visuels";

/**
 * Fiche B8 « Investisseurs » du dossier des contenus v7.5 (fait foi). Aucun taux de rendement publié.
 * « Être informé de l'ouverture aux investisseurs de Cash-Flow Direct » ouvre une simple inscription, sans
 * engagement ni collecte d'argent ; la section `#cash-flow-direct` est la cible du bouton
 * « Investir dans Cash-Flow Direct » de la fiche B17.
 */
export const metadata: Metadata = pageMetadata({
  title: "Investir avec Génération Contenu Local",
  description:
    "Investir dans ce que le Congo produira demain : des entreprises congolaises réelles, adossées à un besoin exprimé par un donneur d'ordre et à un premier marché.",
  path: "/investisseurs",
});

export default function InvestisseursPage() {
  return (
    <>
      <PageHero
        title="Investir avec Génération Contenu Local"
        lead="Investir dans ce que le Congo produira demain."
        intro={
          <>
            <p>
              La Loi n° 26/018 du 30 juin 2026 relative au contenu local prévoit qu&apos;au moins 51 % de la valeur annuelle
              des commandes des entreprises qui y sont soumises revienne à des entreprises répondant aux critères
              congolais. Les grandes entreprises, publiques comme privées, vont devoir acheter congolais. La question
              n&apos;est plus de savoir si cette demande existera, mais qui sera capable d&apos;y répondre.
            </p>
            <p>
              Génération Contenu Local fait émerger ces entreprises. Nous invitons les investisseurs à bâtir avec nous
              l&apos;offre industrielle congolaise de demain.
            </p>
          </>
        }
      />
      {/* Analyse du 9 novembre 2026 (§6) : appel a l'action principal et recherche des besoins filtree. */}
      <AudienceEntry audience="investisseur" />

      <Section title="Un marché capté par des façades">
        <Prose>
          <p>
            Selon l&apos;Autorité de Régulation de la Sous-traitance dans le Secteur Privé (ARSP), les pratiques de
            prête-noms représenteraient un manque à gagner estimé à près de 20 milliards de dollars par an pour la RDC,
            principalement dans le secteur minier*. Des entreprises congolaises de façade décrochent des marchés réservés,
            tandis que la valeur repart ailleurs.
          </p>
          <p>
            La réponse ne peut pas être seulement le contrôle. Il faut des entreprises congolaises réelles, capables de
            produire, de livrer et de tenir leurs engagements. C&apos;est ce que Génération Contenu Local fait émerger, et
            c&apos;est là que se trouve l&apos;opportunité pour les investisseurs.
          </p>
        </Prose>
        <Note className="mt-4">
          * Déclaration du Directeur général de l&apos;ARSP, conférence de presse du 1er octobre 2026, rapportée par Radio
          Okapi le 4 octobre 2026.
        </Note>
      </Section>

      <Section title="Une opportunité d'une ampleur rare" muted>
        <FigureTable
          caption="Une opportunité d'une ampleur rare (estimations et projections)"
          rows={[
            {
              figure: "3,3 à 5,9 milliards USD",
              label:
                "d'importations industrielles par an dans six filières : mines et métallurgie, agro-industrie, pêche, énergie, chimie, électronique**",
            },
            { figure: "1,2 à 3,1 milliards USD", label: "de marché accessible à une production locale sous licence, chaque année**" },
            { figure: "520 à 1 610", label: "MPME créées ou consolidées en cinq ans**" },
            { figure: "8 320 à 25 760", label: "emplois directs en cinq ans**" },
          ]}
        />
        <Note className="mt-4">
          ** Estimations et projections du Programme, établies selon des hypothèses basse et haute à partir de sources
          publiques. Elles ne constituent pas des résultats acquis.
        </Note>
      </Section>

      <Section title="Pourquoi notre modèle réduit le risque" illustration={<SideIllustration name="engrenages" />}>
        <Prose>
          <p>
            Investir dans une jeune entreprise industrielle est risqué. Notre méthode s&apos;attaque aux causes d&apos;échec
            les plus fréquentes :
          </p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            <>
              <strong>Le marché d&apos;abord.</strong> Chaque projet part d&apos;un besoin exprimé par un donneur d&apos;ordre :
              pas de produit en quête de clients.
            </>,
            <>
              <strong>Un prix prouvé.</strong> Nos calculateurs du coût complet démontrent que l&apos;offre locale est
              compétitive face au coût réel de l&apos;importé, et non face à son seul prix.
            </>,
            <>
              <strong>Un premier débouché.</strong> Un projet retenu peut bénéficier d&apos;une commande ferme pluriannuelle
              du donneur d&apos;ordre.
            </>,
            <>
              <strong>Une sélection indépendante.</strong> Les projets passent devant un Jury Spécial qui vérifie
              faisabilité, rentabilité et valeur créée localement.
            </>,
            <>
              <strong>Un accompagnement continu.</strong> Conformité, gouvernance, structuration financière : la MPME
              n&apos;est pas laissée seule après le financement.
            </>,
            <>
              <strong>Une mesure publique de l&apos;impact.</strong> L&apos;Indice de Valeur Partagée (IVP) mesure ce que chaque
              projet laisse au pays : emplois, achats locaux, fiscalité, recherche.
            </>,
          ]}
        />
      </Section>

      {/* Fiche B22 : « L'offre GCL », après la présentation du Programme, avant les opportunités d'investissement. */}
      <InfographicSection name="offre" />

      <Section title="Où investir" muted>
        <Steps
          steps={[
            {
              title: "Dans les MPME issues du Programme",
              text: "Prises de participation, minoritaires ou en co-investissement, dans des entreprises industrielles adossées à un besoin réel et à un premier marché. Les sorties sont envisagées par cession aux associés congolais ou par introduction en bourse.",
            },
            {
              title: "Dans le financement des factures : Cash-Flow Direct",
              text: (
                <>
                  Une MPME qui livre un grand donneur d&apos;ordre doit financer ses stocks et attendre d&apos;être payée.
                  Cash-Flow Direct préfinance ses factures validées ; la créance reste celle du donneur d&apos;ordre, qui paie
                  à l&apos;échéance sur un compte séquestre. Le service ouvre le 31 décembre 2027. Voir la section{" "}
                  <a href="#cash-flow-direct" className="font-medium text-primary underline underline-offset-4">
                    « Faire fructifier son argent dans Cash-Flow Direct »
                  </a>{" "}
                  ci-dessous.
                </>
              ),
            },
            {
              title: "Dans le transfert de technologie",
              text: "Des technologies éprouvées à l'étranger, produites en RDC sous licence par des entreprises congolaises : des projets plus matures, aux procédés déjà validés.",
            },
            {
              title: "Dans les infrastructures de validation industrielle",
              text: "Des plateformes de test et de production pilote où les technologies sont éprouvées avant le passage à l'échelle, notamment en partenariat public-privé.",
            },
            {
              title: "Dans la recherche, par la philanthropie et la RSE",
              text: "Bourses, financement de laboratoires et projets de co-incubation avec les entreprises : le premier maillon de la chaîne, sans lequel aucune entreprise ne naît.",
            },
          ]}
        />
      </Section>

      <Section id="cash-flow-direct" title="Faire fructifier son argent dans Cash-Flow Direct">
        <Prose>
          <p>
            Le 31 décembre 2027 ouvre Cash-Flow
            Direct, le service de préfinancement des factures du Programme, opéré par GCL Group SAS avec un établissement de
            crédit agréé. Pour avancer la trésorerie des MPME, le service a besoin de capitaux. C&apos;est une occasion de
            placer son argent dans l&apos;économie réelle congolaise, au service de la production locale.
          </p>
        </Prose>

        <H3 className="mt-10">D&apos;où vient la rémunération ?</H3>
        <Prose className="mt-4">
          <p>
            Chaque opération rapporte le coût du service payé par la MPME sur la facture préfinancée. Les sommes avancées sont
            remboursées à l&apos;échéance par de grands donneurs d&apos;ordre (entreprises privées ou publiques titulaires du
            Label Génération Contenu Local et signataires de la convention) et non par la MPME. Les fonds tournent plusieurs
            fois par an, au rythme des échéances de 30 à 90 jours.
          </p>
        </Prose>

        <H3 className="mt-10">Qui peut investir, et comment ?</H3>
        <div className="mt-4">
          <DataTable
            caption="Qui peut investir, et comment ?"
            headers={["Investisseur", "Formes envisagées"]}
            rows={[
              ["Banques et institutions financières", "Lignes de refinancement, cofinancement des opérations, garantie de portefeuille."],
              [
                "Fonds de capital-risque, d'impact et de capital-investissement",
                "Participation au capital du véhicule qui portera l'activité de Cash-Flow Direct, ou financement dédié d'un portefeuille de factures.",
              ],
              ["Institutions de financement du développement", "Lignes de crédit, garanties de premières pertes, assistance technique."],
              ["Diaspora congolaise", "Mêmes formes que les particuliers, avec un accompagnement pour les virements depuis l'étranger."],
              [
                "Particuliers",
                "Placements proposés par l'établissement de crédit partenaire, ou parts d'un véhicule de placement collectif, une fois les autorisations obtenues. Aucune somme n'est collectée directement par le Programme auprès des particuliers.",
              ],
            ]}
          />
        </div>

        <div className="mt-10">
          <Callout tone="accent" title="Ce qu'il faut savoir avant d'investir">
            <BulletList
              items={[
                "Aucun rendement n'est garanti. Un retard ou un défaut de paiement d'un donneur d'ordre peut réduire la rémunération, voire entraîner une perte en capital.",
                "Le risque est encadré : factures validées par écrit, donneurs d'ordre labellisés, examinés et engagés par convention, paiement sur compte séquestre, plafond d'encours par donneur d'ordre, MPME vérifiées au Registre de la propriété réelle.",
                "Le cadre légal prime : toute offre ouverte au public, en particulier aux particuliers, respectera la réglementation applicable à l'appel public à l'épargne et sera soumise, le cas échéant, à l'autorisation des autorités compétentes, notamment de la Banque Centrale du Congo. Les conditions précises seront publiées avant l'ouverture.",
                "Transparence : les investisseurs recevront des rapports réguliers sur l'encours, les échéances, les retards et les pertes éventuelles.",
              ]}
            />
          </Callout>
        </div>
        <CtaRow className="mt-8">
          <CtaLink href={FORMS.cashFlowInvestisseurs} arrow>
            Être informé de l&apos;ouverture aux investisseurs de Cash-Flow Direct
          </CtaLink>
        </CtaRow>
      </Section>

      <Section title="Pour les bailleurs de fonds internationaux" muted illustration={<SideIllustration name="carte-rdc" />}>
        <Prose>
          <p>
            Les documents délivrés par le Programme sont conçus pour être utiles aux institutions de financement du
            développement, aux fonds d&apos;impact et aux bailleurs internationaux :
          </p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            <>
              <strong>Propriété réelle vérifiée</strong> : le Registre GCL établit les bénéficiaires effectifs de chaque MPME
              accompagnée, selon des principes alignés sur les standards internationaux de transparence ; ses données peuvent
              être exportées au format international BODS (Beneficial Ownership Data Standard).
            </>,
            <>
              <strong>Conformité locale documentée</strong> : Attestation GCL des MPME, Label des donneurs d&apos;ordre et
              indicateurs de capital au regard des Lois n° 26/017 et n° 26/018.
            </>,
            <>
              <strong>Impact mesuré</strong> : Indice de Valeur Partagée (IVP), emplois, achats locaux, recherche financée :
              données suivies dans le temps, vérifiables en ligne.
            </>,
            <>
              <strong>Un portefeuille de projets préparés</strong> : des MPME diagnostiquées, mises à niveau et adossées à de
              grands clients, prêtes pour l&apos;instruction d&apos;un financement.
            </>,
            <>
              <strong>Moins de coûts de vérification</strong> : avec l&apos;accord de chaque entreprise, un dossier numérique
              signé électroniquement et vérifiable par QR code peut être partagé avec le bailleur.
            </>,
          ]}
        />
        <RegistreNote className="mt-6" />
        <Note className="mt-4">
          Ces documents complètent, sans les remplacer, les diligences propres de chaque bailleur (lutte contre le blanchiment,
          normes environnementales et sociales, analyse financière). Leur valeur auprès des institutions internationales se
          renforcera avec la revue indépendante des méthodes du Programme et l&apos;audit de ses données.
        </Note>
      </Section>

      <Section title="À qui s'adresse cette page">
        <BulletList
          items={[
            "Investisseurs à impact et fonds de capital-investissement",
            "Institutions de financement du développement",
            "Banques et institutions financières, pour le financement des commandes et l'affacturage",
            "Investisseurs de la diaspora congolaise",
            "Particuliers souhaitant placer leur épargne dans Cash-Flow Direct, dans le cadre réglementaire qui sera publié avant l'ouverture",
            "Entreprises et fondations, au titre de leur responsabilité sociétale",
          ]}
        />
      </Section>

      <Section title="Comment nous travaillons avec les investisseurs" muted>
        <BulletList
          items={[
            "Premier échange : vos critères, vos secteurs, vos montants d'investissement.",
            "Accord de confidentialité, puis accès aux dossiers des projets qui vous correspondent.",
            "Vérifications préalables sur les projets et sur la gouvernance du Programme.",
            "Structuration de l'investissement, conformément à la réglementation congolaise en vigueur.",
            "Suivi, avec des rapports réguliers sur la performance financière et l'impact (IVP).",
          ]}
        />
      </Section>

      <Section title="Notre engagement de transparence">
        <Prose>
          <p>
            Nos méthodes d&apos;évaluation sont publiées. Nos comptes et notre gouvernance sont ouverts aux vérifications des
            investisseurs. Toute participation du Programme dans un projet est déclarée, et ce projet est alors évalué par
            une équipe distincte.
          </p>
        </Prose>
      </Section>

      <Section title="Contactez notre équipe investisseurs" muted>
        <CtaRow>
          <CtaLink href={FORMS.rendezVousInvestisseur} arrow>
            Prendre rendez-vous
          </CtaLink>
          <CtaLink href={FORMS.presentationProgramme} variant="outline">
            Recevoir la présentation du Programme
          </CtaLink>
        </CtaRow>
        <Note className="mt-8">
          Avertissement : cette page présente le Programme Génération Contenu Local à titre d&apos;information. Elle ne
          constitue ni une offre de titres, ni une sollicitation d&apos;investissement, ni un conseil en investissement. Tout
          investissement comporte des risques, y compris celui de perte en capital. Les projections présentées ne
          préjugent pas des résultats futurs.
        </Note>
        <PartnersContact className="mt-12" />
      </Section>
    </>
  );
}
