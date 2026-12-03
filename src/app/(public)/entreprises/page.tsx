import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { AudienceEntry } from "@/components/fiches/audience-entry";
import { FORMS, contactHref } from "@/lib/public-links";
import { BulletList, CtaLink, CtaRow, DataTable, Faq, PageHero, Prose, PullQuote, Section, Steps } from "@/components/public/ui";
import { DeposerVerrouLink } from "@/components/public/deposer-verrou-link";
import { Infographic } from "@/components/public/infographic";
import { PartnersContact } from "@/components/public/contact-blocks";
import { CourrielNote } from "@/components/public/service-notices";
import { SideIllustration } from "@/components/public/visuels";

/** Fiche B7 « Entreprises donneuses d'ordre » du dossier développeur v7.5 (infographie B22, contact partenaires). */
export const metadata: Metadata = pageMetadata({
  title: "Entreprises donneuses d'ordre",
  description:
    "De la responsabilité à la performance : transformer vos importations en sujets de recherche, trouver des fournisseurs congolais fiables et comparer les offres sur leur coût réel.",
  path: "/entreprises",
});

export default function EntreprisesPage() {
  return (
    <>
      <PageHero title="Entreprises donneuses d'ordre" lead="De la responsabilité à la performance." />
      {/* Analyse du 9 novembre 2026 (§6) : appel a l'action principal et recherche des besoins filtree. */}
      <AudienceEntry audience="entreprise" />

      <Section title="La loi change vos achats">
        <Prose>
          <p>
            La Loi n° 26/017 du 30 juin 2026 relative à la sous-traitance et la Loi n° 26/018 du 30 juin 2026 relative au
            contenu local imposent aux grandes entreprises de confier une part croissante de leurs commandes, de leurs
            emplois et de leurs services à des entreprises et à des compétences congolaises. Leur application est
            contrôlée par l&apos;Autorité de Régulation de la Sous-traitance dans le Secteur Privé (ARSP).
          </p>
        </Prose>
        <PullQuote className="mt-10">
          La question n&apos;est donc plus de savoir s&apos;il faut acheter local, mais comment le faire sans perdre en
          qualité, en délai ni en coût.
        </PullQuote>
      </Section>

      <Section title="Ce que Génération Contenu Local vous apporte" muted layout="stack">
        <Prose>
          <p>
            Génération Contenu Local met en œuvre ces lois sur le terrain. Le Programme relie vos besoins d&apos;achat à la
            recherche universitaire congolaise et aux MPME capables de produire.
          </p>
        </Prose>
        <div className="mt-8">
          <Steps
            columns={3}
            steps={[
              {
                title: "Transformer vos importations en sujets de recherche",
                text: "Vous déposez un « verrou » : une pièce, un réactif, un service ou un procédé que vous importez aujourd'hui et que vous achèteriez localement s'il existait. Le verrou devient un sujet de mémoire-projet confié à un étudiant-chercheur, encadré par un enseignant et un laboratoire universitaire.",
              },
              {
                title: "Trouver des fournisseurs congolais fiables",
                text: "Le Programme vous présente des MPME préparées à vos exigences de qualité, de sécurité, de conformité et de capacité de livraison, et les accompagne pour qu'elles intègrent vos circuits de référencement fournisseurs.",
              },
            ]}
          />
          {/* Fiche B22 : infographie « Le Parcours MPME » dans la section « Trouver des fournisseurs congolais fiables ». */}
          <Infographic name="pme" className="my-12" />
          <Steps
            columns={3}
            start={3}
            steps={[              {
                title: "Comparer les offres sur leur coût réel",
                text: "Les calculateurs du coût complet de possession (TCO) du Programme comparent une offre locale et une offre importée au-delà du seul prix : transport, droits, délais, stocks, pannes, change, risques. Ils sont actuellement utilisés à titre indicatif, en attendant leur revue indépendante.",
              },
              {
                title: "Mesurer et démontrer votre contribution",
                text: "L'Indice de Valeur Partagée (IVP) et le Score GCL mesurent la valeur créée au pays par vos achats, vos emplois et vos investissements. Vous disposez ainsi d'éléments chiffrés pour votre rapport de contenu local.",
              },
              {
                title: "Sécuriser vos approvisionnements par la commande ferme",
                text: "Lorsqu'une solution locale est validée, vous pouvez vous engager sur un contrat de sous-traitance de 36 mois. Cette commande ferme donne à la MPME la visibilité nécessaire pour investir et produire.",
              },
              {
                title: "Accéder aux technologies étrangères",
                text: "Lorsqu'aucune solution n'existe localement, le Guichet international met en relation votre besoin avec un détenteur de technologie étranger et une MPME congolaise qui produira sous licence.",
              },
            ]}
          />
        </div>
      </Section>

      <Section title="La co-incubation : suivre, se conformer, valoriser" illustration={<SideIllustration name="chaine" />}>
        <Prose>
          <p>
            La co-incubation est au cœur de notre action auprès des entreprises. Votre entreprise co-finance et
            co-supervise le projet de recherche qui répond à son propre besoin technique, mené par un étudiant-chercheur,
            son encadreur et un laboratoire universitaire, dans le cadre de la Loi n° 26/031 du 6 août 2026 relative à la
            recherche scientifique, technologique et à l&apos;innovation.
          </p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            <>
              <strong>Suivre</strong> : vous désignez un tuteur industriel, vous suivez les travaux à chaque étape et vous
              siégez au Jury Spécial avec voix délibérative.
            </>,
            <>
              <strong>Vous conformer</strong> : la co-incubation est une action concrète et documentée de développement de
              fournisseurs et de compétences congolaises, au sens des lois sur la sous-traitance et le contenu local.
            </>,
            <>
              <strong>Valoriser votre RSE</strong> : votre engagement dans la recherche et la formation des jeunes
              Congolais devient une contribution visible et mesurable de votre politique de responsabilité sociétale.
            </>,
            <>
              <strong>Garder l&apos;avantage</strong> : la solution est développée sur votre besoin, et vous êtes le premier à
              pouvoir l&apos;acheter ou recruter le chercheur qui l&apos;a conçue.
            </>,
          ]}
        />
      </Section>

      <Section title="Comment ça marche" muted>
        <DataTable
          caption="Comment ça marche"
          headers={["Étape", "Ce qui se passe"]}
          rows={[
            ["1. Diagnostic", "Nous identifions avec vos équipes achats les produits et services importés qui peuvent être localisés."],
            ["2. Dépôt des verrous", "Vos besoins sont publiés comme sujets de recherche ou comme opportunités pour les MPME."],
            [
              "3. Solutions",
              "Étudiants-chercheurs, MPME et partenaires technologiques développent ou proposent des solutions, en co-incubation si vous le souhaitez.",
            ],
            ["4. Validation", "Votre entreprise évalue les solutions au sein du Jury Spécial et lors d'essais en conditions réelles."],
            ["5. Contrat", "La solution retenue débouche sur une commande ferme, une embauche ou un transfert de technologie."],
          ]}
        />
      </Section>

      <Section title="Déposer un verrou en toute confidentialité" tone="ink">
        <Prose>
          <p>
            Vous pouvez publier votre besoin de manière anonyme : il apparaît sur la plateforme sans le nom de votre
            entreprise. L&apos;identité de l&apos;entreprise doit toutefois être déclarée au Programme lors du dépôt. Elle
            reste confidentielle et n&apos;est communiquée qu&apos;aux personnes qui en ont besoin pour traiter le verrou,
            sous engagement de confidentialité.
          </p>
        </Prose>
        <CtaRow className="mt-8">
          <DeposerVerrouLink />
        </CtaRow>
      </Section>

      <Section title="Ce que vous y gagnez" muted>
        <BulletList
          items={[
            <>
              <strong>Conformité</strong> : des actions concrètes et mesurables au regard des lois sur la sous-traitance et
              le contenu local.
            </>,
            <>
              <strong>Réduction des coûts</strong> : moins de délais d&apos;importation, de stocks de sécurité et
              d&apos;exposition au change.
            </>,
            <>
              <strong>Sécurité d&apos;approvisionnement</strong> : des fournisseurs proches, joignables et accompagnés.
            </>,
            <>
              <strong>Recherche appliquée</strong> : vos problèmes techniques traités par des chercheurs congolais, sous
              votre supervision.
            </>,
            <>
              <strong>Talents</strong> : des diplômés formés sur vos propres besoins, que vous pouvez recruter.
            </>,
            <>
              <strong>Image et RSE</strong> : une contribution visible à l&apos;industrialisation du pays.
            </>,
          ]}
        />
      </Section>

      <Section title="À quoi servent les documents GCL ?">
        <DataTable
          caption="À quoi servent les documents GCL ?"
          headers={["Document", "Ce qu'il vous rapporte"]}
          rows={[
            [
              "Label Génération Contenu Local",
              "Une preuve externe, issue d'un audit indépendant, de votre engagement en matière de contenu local, à faire valoir auprès des autorités de régulation, de vos actionnaires, de vos financeurs et des communautés. L'audit vous aide à préparer votre plan triennal et vos rapports annuels (Loi n° 26/018, Art. 10 à 12). Il est exigé pour Cash-Flow Direct.",
            ],
            [
              "Adhésion à Cash-Flow Direct",
              "Vos sous-traitants disposent de la trésorerie pour livrer à temps : moins de chantiers arrêtés, moins de fournisseurs défaillants en cours de marché.",
            ],
            [
              "Vérification des Attestations GCL de vos fournisseurs",
              "En quelques secondes, vous savez si un fournisseur est réel, conforme et non prête-nom, et vous limitez votre propre risque : une entreprise principale qui sous-traite à une société non éligible s'expose à une pénalité de 25 % du montant du marché (Loi n° 26/017, Art. 30 quinquies).",
            ],
          ]}
        />
        <Prose className="mt-6">
          <p>
            Des obligations légales rendues utiles : plan triennal, seuils de capital, recours à des sous-traitants éligibles :
            la loi les impose déjà. Les documents GCL vous aident à les remplir et à le démontrer.
          </p>
          <p>
            Auprès de vos financeurs internationaux : le Label et les rapports d&apos;audit fournissent des éléments
            vérifiables sur votre chaîne d&apos;approvisionnement locale, utiles dans vos rapports de durabilité et vos
            échanges avec les institutions de financement du développement. Ils complètent, sans les remplacer, leurs
            propres exigences.
          </p>
        </Prose>
      </Section>

      <Section title="Questions fréquentes" muted>
        <Faq
          items={[
            {
              q: "Le Label est-il délivré par l'État ?",
              a: "Non. C'est une évaluation privée du Programme, conduite par des auditeurs indépendants selon une méthode publiée. Il ne remplace ni vos obligations envers l'Autorité de régulation, ni les contrôles de l'ARSP.",
            },
            {
              q: "Pourquoi le Label est-il exigé pour Cash-Flow Direct ?",
              a: "Pour que seuls des grands clients engagés dans le contenu local bénéficient du service, et pour responsabiliser le donneur d'ordre, qui reste seul débiteur des factures préfinancées.",
            },
            {
              q: "Comment vérifier l'Attestation d'un fournisseur ?",
              a: (
                <>
                  Scannez son QR code ou saisissez son numéro sur la{" "}
                  <Link href="/verifier" className="font-semibold text-primary underline underline-offset-4">
                    page de vérification
                  </Link>{" "}
                  du site : le statut affiché en temps réel fait foi.
                </>
              ),
            },
          ]}
        />
      </Section>

      <Section title="Pack Maturité 2027">
        <Prose>
          <p>
            Pour les entreprises qui veulent structurer leur démarche sur l&apos;année 2027, le Programme propose le Pack
            Maturité 2027, une offre complète en cinq piliers :
          </p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            <>
              Diagnostic préventif de vos sous-traitants avec l&apos;
              <a href="/telechargements/Note_Methodologique_ISF_GCL-ISF-2026-01.pdf" className="font-semibold text-primary underline underline-offset-4">
                Indice de Solidité et de Fiabilité (ISF)
              </a>{" "}
              ;
            </>,
            <>
              Plans triennaux construits avec la{" "}
              <a href="/telechargements/Note_Methodologique_IIAC_GCL-IIAC-2026-01.pdf" className="font-semibold text-primary underline underline-offset-4">
                Matrice IIAC
              </a>
              , qui cartographie vos achats à localiser ;
            </>,
            "Analyse du coût complet (TCO) de vos principaux achats importés ;",
            "Pacte d'impact : des engagements mesurables, suivis dans le temps ;",
            "Co-incubation de projets de recherche répondant à vos besoins techniques.",
          ]}
        />
        <CtaRow className="mt-8">
          {/* Note B7 : le PDF est remis apres saisie du nom, de l'entreprise et du courriel ; tant qu'il n'est pas
              publie, la demande est enregistree et le Pack est envoye par courriel des sa publication. */}
          <CtaLink href={FORMS.packMaturite} variant="outline">
            Télécharger le Pack Maturité 2027 (PDF)
          </CtaLink>
          <CtaLink href={FORMS.demandePresentation}>Demander une présentation</CtaLink>
        </CtaRow>
        <CourrielNote objet="pack" className="mt-4" />
      </Section>

      <Section title="Ce que nous ne faisons pas" muted>
        <Prose>
          <p>
            Génération Contenu Local est une initiative privée d&apos;intérêt public. Le Programme ne délivre aucun agrément
            et ne se substitue pas à l&apos;ARSP. Il ne garantit pas la conformité d&apos;une entreprise : il l&apos;aide à
            construire et à documenter sa démarche.
          </p>
        </Prose>
      </Section>

      <Section title="Travaillons ensemble" tone="malachite">
        <CtaRow>
          <DeposerVerrouLink />
          <CtaLink href={FORMS.diagnostic} variant="outline">
            Demander un diagnostic
          </CtaLink>
          <CtaLink href={contactHref("donneur-ordre")} variant="outline">
            Nous contacter
          </CtaLink>
        </CtaRow>
        <PartnersContact className="mt-12" />
      </Section>
    </>
  );
}
