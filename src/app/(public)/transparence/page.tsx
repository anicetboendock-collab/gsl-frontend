import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { FORMS } from "@/lib/public-links";
import { BulletList, CtaLink, CtaRow, Prose, PageHero, Section } from "@/components/public/ui";
import { PartnersContact } from "@/components/public/contact-blocks";
import { PaiementNote } from "@/components/public/service-notices";
import { SideIllustration } from "@/components/public/visuels";

/**
 * Page « Transparence et équité » : texte de la note GCL-SITE-2026-11-TRA du 12 novembre 2026 (section 2), mot pour
 * mot et dans l'ordre de la note (« Le Programme ne distribue pas d'argent sur demande » juste après le chapeau,
 * « Attention aux escroqueries » mise en évidence). Aucun montant du budget du Programme : le budget prévisionnel, sa
 * répartition et le chiffre de 70 % sont dans l'espace partenaire (GET /documents-du-programme/budget, comptes validés
 * par la Coordination Générale), comme le Protocole de transparence financière (bibliothèque protégée).
 */
export const metadata: Metadata = pageMetadata({
  title: "Transparence et équité",
  description:
    "Chaque dollar confié au Programme Génération Contenu Local doit pouvoir être suivi : règles publiées, suivi par les partenaires, audit indépendant annuel, opportunités gratuites sur critères publics.",
  path: "/transparence",
});

/** Formulaire public « Signaler une sollicitation suspecte » (note GCL-SITE-2026-11-TRA, section 3). */
const SIGNALEMENT_HREF = "/transparence/signaler";
/** Espace partenaire, après connexion : rubrique « Documents du Programme » (budget, protocole). */
const PARTNER_SPACE_HREF = `/connexion?next=${encodeURIComponent("/partenaire/documents-programme")}`;

const FUNDED: string[] = [
  "l'accompagnement des MPME congolaises : diagnostic, plan de mise à niveau, formations, Attestation GCL et son suivi annuel, préparation au référencement fournisseur, rencontres avec les donneurs d'ordres, outils numériques ;",
  "les Mémoires-projets d'entreprise des étudiants-chercheurs : tournée des campus, bourses de recherche, frais d'expérimentation et de prototypage, encadrement scientifique et industriel, Jury Spécial, douze guichets sectoriels ;",
  "les bootcamps : le bootcamp industriel NMVF et les sessions de renforcement de 30 jours pour les lauréats ;",
  "IS-Santé GCL : la campagne citoyenne pour la souveraineté médicale et les premières recherches congolaises en santé ;",
  "les événements et la communication : lancement, ateliers, Local Content Share Award — Trophées du Contenu Local, site et plateforme, rencontres dans les universités et avec les MPME ;",
  "la gestion du Programme : coordination, contrôle financier, audit indépendant, plateforme numérique, évaluation.",
];

const CONTROLS = [
  <>
    <strong>Trois personnes, trois rôles.</strong> Chaque dépense est engagée, approuvée et payée par trois personnes
    différentes, sur pièces justificatives.
  </>,
  <>
    <strong>Des fonds affectés.</strong> Un don destiné à une activité ne peut pas servir à une autre sans l&apos;accord écrit du
    donateur.
  </>,
  <>
    <strong>Un suivi par les partenaires.</strong> Les donateurs et les partenaires suivent sur la plateforme, dans leur espace,
    l&apos;utilisation des fonds qu&apos;ils ont confiés, selon le protocole de transparence financière.
  </>,
  "Un comité de suivi trimestriel réunit les partenaires pour examiner l'exécution des activités et des dépenses.",
  "Un audit annuel indépendant contrôle les comptes du Programme.",
  "Une réserve pour imprévus n'est utilisée que sur justification présentée au comité de suivi des partenaires.",
];

const EQUITY = [
  <>
    <strong>La gratuité.</strong> L&apos;inscription, le parcours MPME, la tournée des campus et les bootcamps sont gratuits pour
    les bénéficiaires.
  </>,
  <>
    <strong>Des critères publics.</strong> Les bénéficiaires sont choisis sur des critères publiés à l&apos;avance, par le Jury
    Spécial, dont les membres déclarent leurs conflits d&apos;intérêts.
  </>,
  <>
    <strong>L&apos;égalité d&apos;accès.</strong> Toutes les universités et toutes les filières ont accès aux douze guichets
    sectoriels ; toutes les provinces et toutes les MPME peuvent candidater.
  </>,
  <>
    <strong>Personne ne parle au nom du Programme pour demander de l&apos;argent.</strong> Ni le personnel, ni les
    Ambassadeurs, ni les partenaires.
  </>,
];

const PARTNER_ACCESS = [
  "au budget du Programme et à son exécution ;",
  "au suivi détaillé de l'utilisation de leurs fonds ;",
  "aux rapports d'activité et aux rapports d'audit ;",
  "au protocole de transparence financière.",
];

const SUPPORT = [
  <>
    <strong>Faire un don.</strong> Votre don finance une activité de votre choix : bourses de recherche, accompagnement des MPME,
    bootcamps ou recherche en santé. Vous suivez son utilisation dans votre espace partenaire. Vous pouvez rester anonyme.
  </>,
  <>
    <strong>Investir dans une MPME accompagnée.</strong> L&apos;entrée au capital d&apos;une MPME congolaise accompagnée est
    étudiée au cas par cas, avec l&apos;accord de la MPME et dans le respect de la réglementation congolaise. Tout investissement
    comporte un risque ; cette page ne constitue pas une offre de titres.
  </>,
  <>
    <strong>Devenir partenaire.</strong> Entreprises, institutions et organisations peuvent soutenir une activité ou un guichet
    sectoriel.
  </>,
];

export default function TransparencePage() {
  return (
    <>
      <PageHero
        title="Transparence et équité"
        lead="Chaque dollar confié au Programme Génération Contenu Local doit pouvoir être suivi."
        intro={
          <p>
            Nos fonds obéissent à des règles publiées, sont suivis par ceux qui nous les confient et sont contrôlés chaque année par un
            auditeur indépendant. Nos opportunités sont gratuites et ouvertes à tous, sur des critères publics.
          </p>
        }
      />

      <Section id="pas-d-argent-sur-demande" title="Le Programme ne distribue pas d'argent sur demande" illustration={<SideIllustration name="attestation" />}>
        <Prose>
          <p>
            Le Programme n&apos;accorde ni don, ni prêt, ni aide individuelle sur simple demande, par courrier, par téléphone ou en
            personne. Les ressources du Programme ne sont pas une réserve disponible : elles sont réunies auprès des partenaires pour
            des activités précises, décidées à l&apos;avance, et chaque dollar est affecté à l&apos;activité pour laquelle il a été
            donné.
          </p>
          <p>
            Le seul moyen de bénéficier du Programme est de participer à ses appels publics : parcours MPME, Mémoires-projets des
            étudiants-chercheurs, bootcamps, Foi et Prospérité. Les candidatures se déposent uniquement sur la plateforme, et sont
            examinées selon des critères publiés.
          </p>
        </Prose>
        <CtaRow className="mt-8">
          <CtaLink href="/agenda" arrow>
            Voir les appels ouverts
          </CtaLink>
        </CtaRow>
      </Section>

      <Section title="À quoi servent les fonds confiés au Programme" muted>
        <Prose>
          <p>
            Les fonds réunis auprès des partenaires financent des activités, jamais des personnes choisies hors des appels publics :
          </p>
        </Prose>
        <BulletList className="mt-5" items={FUNDED} />
        <Prose className="mt-6">
          <p>
            <strong>Notre engagement :</strong> la plus grande part des ressources va directement aux bénéficiaires des activités.
            Les frais de gestion sont limités, justifiés et audités chaque année.
          </p>
        </Prose>
      </Section>

      <Section title="Comment l'argent est contrôlé">
        <BulletList items={CONTROLS} />
      </Section>

      <Section title="Les garanties d'équité" muted>
        <BulletList items={EQUITY} />
      </Section>

      {/* Note GCL-SITE-2026-11-TRA, section 3 : rubrique mise en évidence (fond de couleur du logo). */}
      <Section id="escroqueries" title="Attention aux escroqueries" tone="ink">
        <div data-testid="escroqueries" className="max-w-[65ch] space-y-5 text-[1.0625rem] leading-[1.75]">
          <p>
            Le Programme ne vous demandera jamais d&apos;argent pour vous inscrire, pour être sélectionné, pour recevoir une bourse
            ou un accompagnement, ou pour obtenir une attestation. Il ne vous demandera jamais de verser de l&apos;argent sur un
            compte personnel ou par un transfert mobile à un particulier.
          </p>
          <p>
            Si quelqu&apos;un vous promet une aide du Programme contre de l&apos;argent, ou se présente comme son représentant pour
            vous en demander, ne payez pas et signalez-le.
          </p>
        </div>
        <CtaRow className="mt-8">
          <CtaLink href={SIGNALEMENT_HREF} arrow>
            Signaler une sollicitation suspecte
          </CtaLink>
        </CtaRow>
      </Section>

      <Section title="Ce que les donateurs et partenaires peuvent consulter">
        <Prose>
          <p>
            Les donateurs, les partenaires et les autorités de tutelle ont accès, dans leur espace sur la plateforme ou sur demande
            écrite :
          </p>
        </Prose>
        <BulletList className="mt-5" items={PARTNER_ACCESS} />
        <CtaRow className="mt-8">
          <CtaLink href={PARTNER_SPACE_HREF} variant="outline">
            Accéder à l&apos;espace partenaire
          </CtaLink>
        </CtaRow>
      </Section>

      <Section title="Soutenir le Programme" muted>
        <BulletList items={SUPPORT} />
        <Prose className="mt-6">
          <p>Nous remercions nos premiers donateurs, qui ont souhaité rester anonymes.</p>
        </Prose>
        <CtaRow className="mt-8">
          <CtaLink href={FORMS.contributionSante}>Faire un don</CtaLink>
          <CtaLink href="/investisseurs" variant="outline">
            Investir dans une MPME
          </CtaLink>
          <CtaLink href={FORMS.partenaireSponsor} variant="outline">
            Devenir partenaire
          </CtaLink>
        </CtaRow>
        <PaiementNote className="mt-4" />
      </Section>

      <Section title="Contacts">
        <PartnersContact />
        <Prose className="mt-6">
          <p>Contacts généraux, adresse à Kinshasa et ligne joignable 24 heures sur 24 : page Contact.</p>
        </Prose>
        <CtaRow className="mt-4">
          <CtaLink href="/contact" variant="ghost">
            Nous contacter
          </CtaLink>
        </CtaRow>
      </Section>
    </>
  );
}
