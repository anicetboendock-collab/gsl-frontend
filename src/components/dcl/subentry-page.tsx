import { BulletList, CtaLink, CtaRow, Note, PageHero, Prose, Section, Steps } from "@/components/public/ui";
import { PartnerCommunities, TraditionCalendar } from "@/components/dcl/public-widgets";
import { DCL_BASE, DCL_DATA_EMAIL, DCL_PHONE, PORTAGE, codeNotice, subEntryHref, type Tradition } from "@/lib/dcl";

/**
 * Page de sous-entrée (05_Contenus_page_site_DCL.md) : modèle « Dimanche du Contenu Local » repris mot pour
 * mot ; les pages Vendredi et Sabbat remplacent le jour, « Église » par « mosquée » ou « Église adventiste »,
 * « pasteur » par « imam » ou « pasteur / ancien », « culte » par « prière du vendredi » ou « culte du sabbat ».
 * Vendredi : la contribution est présentée comme une aumône volontaire (sadaqa), sans intérêt.
 */
interface Texts {
  titre: string;
  devise: string;
  jour: string;
  /** « une Église », « une mosquée »... */
  uneEglise: string;
  lesEglises: string;
  monEglise: string;
  sonEglise: string;
  lEglise: string;
  pasteur: string;
  /** « le pasteur », « l'imam »... */
  leResponsable: string;
  culte: string;
  cultesThematique: string;
  kit: string;
  inscrire: string;
  pourLes: string;
  contribuent: string;
}

const TEXTS: Record<Tradition, Texts> = {
  CHRETIEN_DIMANCHE: {
    titre: "Dimanche du Contenu Local",
    devise: "La foi le dimanche, le travail toute la semaine",
    jour: "dimanche",
    uneEglise: "une Église",
    lesEglises: "les Églises",
    monEglise: "mon Église",
    sonEglise: "son Église",
    lEglise: "l'Église",
    pasteur: "pasteur",
    leResponsable: "le pasteur",
    culte: "culte",
    cultesThematique: "Un culte thématique et une Session après le culte",
    kit: "le Kit Pasteur",
    inscrire: "Inscrire mon Église",
    pourLes: "Pour les Églises",
    contribuent: "les fidèles contribuent",
  },
  MUSULMAN_VENDREDI: {
    titre: "Vendredi du Contenu Local",
    devise: "La foi le vendredi, le travail toute la semaine",
    jour: "vendredi",
    uneEglise: "une mosquée",
    lesEglises: "les mosquées",
    monEglise: "ma mosquée",
    sonEglise: "sa mosquée",
    lEglise: "la mosquée",
    pasteur: "imam",
    leResponsable: "l'imam",
    culte: "prière du vendredi",
    cultesThematique: "Une prière du vendredi thématique et une Session après la prière du vendredi",
    kit: "le Kit de l'Imam",
    inscrire: "Inscrire ma mosquée",
    pourLes: "Pour les mosquées",
    contribuent: "les fidèles contribuent par une aumône volontaire (sadaqa), sans intérêt",
  },
  ADVENTISTE_SABBAT: {
    titre: "Sabbat du Contenu Local",
    devise: "La foi le samedi, le travail toute la semaine",
    jour: "samedi",
    uneEglise: "une Église adventiste",
    lesEglises: "les Églises adventistes",
    monEglise: "mon Église adventiste",
    sonEglise: "son Église adventiste",
    lEglise: "l'Église adventiste",
    pasteur: "pasteur / ancien",
    leResponsable: "le pasteur ou l'ancien",
    culte: "culte du sabbat",
    cultesThematique: "Un culte du sabbat thématique et une Session après le culte du sabbat",
    kit: "le Kit Pasteur adventiste",
    inscrire: "Inscrire mon Église adventiste",
    pourLes: "Pour les Églises adventistes",
    contribuent: "les fidèles contribuent",
  },
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function SubEntryPage({ tradition }: { tradition: Tradition }) {
  const t = TEXTS[tradition];
  const base = subEntryHref(tradition);
  const dimanche = cap(t.jour);
  return (
    <>
      <PageHero
        eyebrow="Foi et Prospérité"
        title={t.titre}
        lead={<em>{t.devise}</em>}
        intro={
          <p>
            Chaque mois, dans {t.uneEglise} partenaire, les fidèles découvrent ce que la loi sur le contenu local change pour eux. Chaque
            trimestre, toutes {t.lesEglises} partenaires financent le même {t.jour} les projets d&apos;entreprise de leurs propres fidèles.
          </p>
        }
      >
        <CtaRow>
          <CtaLink href={`${base}/inscrire-ma-communaute`} arrow>
            Je représente une communauté
          </CtaLink>
          <CtaLink href={`${base}/inscription`} variant="outline">
            Je suis fidèle, je m&apos;inscris
          </CtaLink>
        </CtaRow>
        <Note className="mt-4">{codeNotice(tradition)}</Note>
      </PageHero>

      <Section title="Informer ne suffit pas">
        <Prose>
          <p>
            La loi n° 26/018 du 30 juin 2026 sur le contenu local et la loi n° 26/017 du 30 juin 2026 sur la sous-traitance ouvrent aux
            Congolais l&apos;accès à la richesse produite sur leur sol. Mais un fidèle bien informé reste bloqué s&apos;il n&apos;a pas de
            quoi créer son entreprise.
          </p>
          <p>
            Le {t.titre} réunit l&apos;enseignement, l&apos;accompagnement et le financement communautaire : {t.lEglise} finance les premiers
            pas de ses fidèles, et GCL les accompagne jusqu&apos;à ce que leur entreprise tienne debout.
          </p>
        </Prose>
      </Section>

      <Section title="Comment ça marche" muted>
        <Steps
          columns={3}
          steps={[
            { title: "Je m'inscris", text: "librement sur la plateforme GCL et j'indique ma communauté." },
            {
              title: "Je dépose mon projet",
              text: `avec le code de ${t.monEglise}, que je demande à mon ${t.pasteur} ; il ou l'Ambassadeur GCL confirme sous 5 jours que je suis membre.`,
            },
            { title: "GCL étudie, structure et valide", text: "mon projet avec moi, gratuitement." },
            { title: "GCL envoie la fiche de mon projet", text: `à mon ${t.pasteur}.` },
            {
              title: `Le dernier ${t.jour} du trimestre`,
              text: `${t.monEglise} présente mon projet et ${t.contribuent}.`,
            },
            { title: "GCL m'accompagne pendant 24 mois", text: "jusqu'à la maturité de mon entreprise." },
          ]}
        />
      </Section>

      <Section title="Les deux rendez-vous">
        <Prose>
          <p>
            <strong>Chaque mois, le dernier {t.jour}</strong>
            <br />
            {t.cultesThematique}, dans {t.uneEglise} hôte qui change chaque mois : la loi expliquée simplement, les opportunités du
            moment, l&apos;orientation et l&apos;inscription. La Session est réservée aux fidèles inscrits sur la plateforme ;
            l&apos;inscription peut se faire sur place.
          </p>
          <p>
            <strong>Chaque trimestre, le dernier {t.jour} de mars, juin, septembre et décembre</strong>
            <br />
            Le {dimanche} de la levée de fonds, le même jour dans toutes {t.lesEglises} partenaires. Chaque {t.uneEglise.replace(/^une /, "")}{" "}
            présente les projets validés de ses fidèles et collecte pour eux.
          </p>
          <p>
            Les projets doivent être soumis au plus tard trois semaines avant la fin du trimestre pour être présentés à la levée de fonds
            de ce trimestre.
          </p>
        </Prose>
        <div className="mt-10">
          <TraditionCalendar tradition={tradition} />
        </div>
      </Section>

      <Section title="Où va l'argent ?" muted>
        <BulletList
          items={[
            <>
              L&apos;argent collecté va <strong>au projet du fidèle</strong>, sur le compte « Fonds des Bâtisseurs » de {t.sonEglise}.
            </>,
            <>
              <strong>GCL ne reçoit pas cet argent</strong> et ne le gère pas.
            </>,
            <>Chaque collecte est comptée par trois personnes au moins, dont une extérieure à {t.lEglise} et à GCL.</>,
            <>Les montants sont publiés une semaine après chaque levée de fonds.</>,
            <>
              L&apos;argent est versé <strong>par tranches</strong>, après vérification par GCL de l&apos;avancement du projet.
            </>,
            <>Chaque donateur peut suivre en ligne le projet qu&apos;il soutient.</>,
          ]}
        />
        <CtaRow className="mt-8">
          <CtaLink href={`${DCL_BASE}/projets`} variant="outline" arrow>
            Projets présentés aux levées de fonds
          </CtaLink>
        </CtaRow>
      </Section>

      <Section title={t.pourLes}>
        <Prose>
          <p>
            Inscrivez {t.monEglise.replace(/^(mon|ma) /, "votre ")} sur la plateforme en ouvrant un compte
            « {t.titre} ». Après vérification par l&apos;Incubateur, vous recevez :
          </p>
        </Prose>
        <BulletList
          className="mt-5"
          items={[
            "les projets validés de vos fidèles ;",
            `${t.kit} et les guides de prédication de chaque mois ;`,
            "un tableau de bord pour suivre vos fidèles, vos collectes et les projets financés.",
          ]}
        />
        <CtaRow className="mt-8">
          <CtaLink href={`${base}/inscrire-ma-communaute`} arrow>
            {t.inscrire}
          </CtaLink>
        </CtaRow>
        <div className="mt-12">
          <PartnerCommunities tradition={tradition} />
        </div>
      </Section>

      <Section title="Le Prix du Bon Berger du Contenu Local" muted>
        <Prose>
          <p>
            Chaque année, lors de la Conférence « Foi et Prospérité », le Prix du Bon Berger récompense {t.leResponsable} dont {t.lEglise} a
            conduit le plus de fidèles de la pauvreté jusqu&apos;à une entreprise solide. Il est ouvert aux pasteurs, prêtres, imams et
            anciens des trois sous-entrées. Il honore le berger qui enseigne à conquérir le ciel et montre aussi, par les faits, que la
            volonté de Dieu s&apos;accomplit « sur la terre comme au ciel ».
          </p>
          <p>Premier Prix : conférence 2027.</p>
        </Prose>
      </Section>

      <Section title="Nos engagements">
        <BulletList
          items={[
            <>
              <strong>Gratuité</strong> : l&apos;étude du projet, le Parcours MPME et l&apos;inscription sont gratuits. Personne ne peut vous
              demander d&apos;argent pour y accéder.
            </>,
            <>
              <strong>Solidarité, pas semence</strong> : donner au projet d&apos;un frère ou d&apos;une sœur n&apos;est jamais présenté comme
              une promesse de retour.
            </>,
            <>
              <strong>Liberté</strong> : aucun montant minimum, aucune pression.
            </>,
            <>
              <strong>Ouverture</strong> : toute communauté de foi (église, mosquée, église adventiste) peut devenir partenaire.
            </>,
            <>
              <strong>Respect des convictions</strong> : aucun intérêt ; aucune collecte pendant les heures du sabbat sans l&apos;accord des
              responsables adventistes.
            </>,
          ]}
        />
      </Section>

      <Section title="Contacts" muted>
        <BulletList
          items={[
            <>Programme GCL : {DCL_PHONE}</>,
            <>
              Données personnelles :{" "}
              <a href={`mailto:${DCL_DATA_EMAIL}`} className="text-primary underline-offset-4 hover:underline">
                {DCL_DATA_EMAIL}
              </a>
            </>,
            <>Signaler un abus : bouton « Signaler » sur chaque page de projet, ou {DCL_PHONE}</>,
          ]}
        />
        <Note className="mt-8">{PORTAGE}</Note>
      </Section>
    </>
  );
}
