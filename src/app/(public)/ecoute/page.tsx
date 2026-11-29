import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { CELLULE_ECOUTE, ECOUTE_PAGE_PATH } from "@/lib/ecoute";
import { BulletList, Callout, PageHero, Prose, Section } from "@/components/public/ui";
import { CelluleEcouteBoutons } from "@/components/public/ecoute-blocks";
import { resourceCodeHref } from "@/lib/resource-codes";
import { SideIllustration } from "@/components/public/visuels";

/**
 * Page « Santé mentale et bien-être, Cellule d'écoute » (note GCL-SITE-2026-11-SM, section 1, texte repris mot pour
 * mot, tirets longs remplacés). Adresse : /ecoute, demandée par la note (l'espace connecté de l'équipe d'écoute est à
 * /espace-ecoute ; /sante-mentale redirige ici en 301).
 *
 * Règles de la note : mise en page calme, aucune photo, aucun outil de mesure d'audience (le site n'en charge aucun :
 * voir lib/cookie-consent.ts), aucun appel à l'API (page statique). Publiée en production depuis le 19 novembre 2026 ;
 * les encadrés « Point à valider » de la note ne sont pas repris.
 */
export const metadata: Metadata = pageMetadata({
  title: "Santé mentale et bien-être",
  description:
    "Votre réussite est notre réussite. Le Programme Génération Contenu Local met à votre disposition une cellule d'écoute, gratuite et confidentielle, pour vous accompagner dans les moments difficiles.",
  path: ECOUTE_PAGE_PATH,
});

const LINK = "font-semibold text-primary underline underline-offset-4";

export default function SanteMentalePage() {
  return (
    <>
      <PageHero
        title="Santé mentale et bien-être"
        lead="Votre réussite est notre réussite. Et il n'y a pas de réussite durable sans un esprit en bonne santé. C'est pourquoi le Programme Génération Contenu Local met à votre disposition une cellule d'écoute, gratuite et confidentielle, pour vous accompagner dans les moments difficiles."
      />

      <Section title="Pourquoi ce service est indispensable" illustration={<SideIllustration name="communaute" opacity={0.6} />}>
        <Prose>
          <p>
            Entreprendre, chercher, innover : ce sont des chemins exigeants. Il y a la pression des résultats, les nuits sans
            sommeil, les fins de mois difficiles, les clients qui ne paient pas, les expériences qui échouent, les échéances
            qui approchent. Il y a parfois aussi des difficultés à la maison, le deuil, la maladie d&apos;un proche, la
            solitude de celui qui porte seul les décisions. Ces épreuves pèsent sur le moral, puis sur la santé, puis sur le
            projet.
          </p>
          <p>
            Le Programme investit dans chacun de ses bénéficiaires : du temps, de l&apos;accompagnement, des bourses, des
            financements, la confiance de partenaires et de communautés entières. Cet investissement n&apos;a de sens que si
            vous allez au bout de votre chemin. La réussite de vos projets dépend aussi de votre santé mentale. Un
            entrepreneur épuisé prend de mauvaises décisions ; un chercheur découragé abandonne ; une équipe en conflit se
            défait. Prendre soin de votre esprit, c&apos;est protéger votre projet.
          </p>
        </Prose>
      </Section>

      <Section title="Brisons le tabou" muted>
        <Prose>
          <p>
            Dans notre pays, la santé mentale reste souvent un sujet dont on ne parle pas. On a honte. On craint d&apos;être
            jugé, traité de faible ou de « fou ». On pense qu&apos;il faut tenir seul, se taire et prier en silence. Résultat :
            beaucoup souffrent sans rien dire, jusqu&apos;à ce qu&apos;il soit trop tard.
          </p>
          <p>
            Au Programme Génération Contenu Local, nous refusons ce silence. Souffrir n&apos;est pas une faiblesse. Demander
            de l&apos;aide est un acte de courage et de responsabilité, envers soi-même, envers sa famille et envers ceux qui
            comptent sur nous. Nous prenons la santé mentale au sérieux, au même titre que la qualité d&apos;un produit ou la
            rigueur d&apos;un plan d&apos;affaires. Nous voulons qu&apos;en parler devienne normal.
          </p>
        </Prose>
      </Section>

      <Section title="Une équipe à votre service">
        <Prose>
          <p>
            Le Programme met à votre disposition sa propre équipe de professionnels, dédiée à ses bénéficiaires, pour vous
            écouter et vous accompagner :
          </p>
        </Prose>
        <BulletList
          className="mt-5"
          items={[
            "des psychologues, pour vous écouter, vous aider à comprendre ce que vous vivez et à retrouver votre équilibre ;",
            "des assistants sociaux, pour vous aider à faire face aux difficultés matérielles, familiales ou sociales qui pèsent sur vous ;",
            "des conseillers spirituels formés à la santé mentale (pasteurs, théologiens et imams), pour celles et ceux qui souhaitent un accompagnement qui tient compte de leur foi, dans le respect des convictions de chacun.",
          ]}
        />
        <Prose className="mt-5">
          <p>Si nécessaire, l&apos;équipe vous oriente vers un médecin, un service de santé ou un spécialiste.</p>
        </Prose>
      </Section>

      <Section title="N'attendez pas le pire" muted>
        <Prose>
          <p>
            Vous n&apos;avez pas besoin d&apos;être « au bout du rouleau » pour nous appeler. Si vous dormez mal depuis des
            semaines, si vous ne trouvez plus de goût à ce que vous faites, si vous vous sentez dépassé, seul, en colère ou
            sans espoir, si un échec vous empêche d&apos;avancer, si la situation à la maison vous pèse : parlez-en. Plus tôt
            on en parle, plus vite on va mieux.
          </p>
          <p>Confiez-vous à la cellule d&apos;écoute du Programme. Elle est là pour vous.</p>
        </Prose>
      </Section>

      <Section title="Pour qui ?">
        <Prose>
          <p>La cellule d&apos;écoute est ouverte à tous les bénéficiaires du Programme :</p>
        </Prose>
        <BulletList
          className="mt-5"
          items={[
            "les étudiants-chercheurs, leurs encadreurs et les laboratoires partenaires ;",
            "les dirigeants et le personnel des MPME accompagnées ;",
            "les fidèles porteurs de projets du projet Foi et Prospérité ;",
            "les participants aux bootcamps.",
          ]}
        />
      </Section>

      <Section title="Ce que nous offrons" muted>
        <BulletList
          items={[
            "Une écoute professionnelle, par l'équipe de la cellule.",
            "Un soutien face aux difficultés liées au projet ou à la vie personnelle : stress, épuisement, découragement après un échec, conflits dans l'équipe ou dans la famille, isolement.",
            "Une orientation, si nécessaire, vers un médecin, un service de santé ou un spécialiste.",
          ]}
        />
        {/* Message du client du 13 novembre 2026 : lien vers le guide (page /ressources/<code> du QR code du guide). */}
        <Prose className="mt-6">
          <p>
            À lire aussi :{" "}
            <Link href={resourceCodeHref("GCL-GUIDE-BE-2026-01")} className={LINK}>
              Guide du bien-être de l&apos;entrepreneur et du chercheur
            </Link>
            .
          </p>
        </Prose>
      </Section>

      <Section title="Nos engagements">
        <BulletList
          items={[
            "C'est gratuit pour tous les bénéficiaires.",
            "C'est confidentiel. Ce que vous dites à la cellule d'écoute reste entre vous et le professionnel qui vous écoute. Personne d'autre dans le Programme n'en est informé : ni votre encadreur, ni le jury, ni votre communauté.",
            "C'est sans conséquence sur votre parcours. Faire appel à la cellule d'écoute n'a aucune incidence sur votre sélection, votre évaluation, votre bourse ou votre accompagnement.",
            "C'est sans jugement. Demander de l'aide est un signe de force, pas de faiblesse.",
          ]}
        />
        <Prose className="mt-5">
          <p>
            La confidentialité ne connaît qu&apos;une limite : si votre vie ou celle d&apos;une autre personne est en danger
            immédiat, le professionnel peut prendre les mesures nécessaires pour vous protéger.
          </p>
        </Prose>
      </Section>

      <Section id="comment-nous-joindre" title="Comment nous joindre" muted>
        <BulletList
          items={[
            <>
              WhatsApp, 24 heures sur 24 :{" "}
              <a href={CELLULE_ECOUTE.whatsappHref} target="_blank" rel="noopener noreferrer" className={LINK}>
                {CELLULE_ECOUTE.phone} ({CELLULE_ECOUTE.phoneIntl})
              </a>
              , par message ou par appel WhatsApp
            </>,
            <>
              Téléphone :{" "}
              <a href={CELLULE_ECOUTE.telHref} className={LINK}>
                même numéro
              </a>
            </>,
            <>
              Courriel :{" "}
              <a href={CELLULE_ECOUTE.mailtoHref} className={`${LINK} break-all`}>
                {CELLULE_ECOUTE.email}
              </a>
            </>,
            "Depuis votre tableau de bord : bouton « Parler à quelqu'un », qui affiche ces coordonnées.",
          ]}
        />
        <CelluleEcouteBoutons className="mt-8" />
        <div className="mt-10" role="note" aria-label="En cas d'urgence">
          <Callout title="En cas d'urgence" tone="primary">
            <p>
              Si vous ou une personne proche êtes en danger immédiat, n&apos;attendez pas : rendez-vous au service des
              urgences de l&apos;hôpital le plus proche ou appelez une personne de confiance qui peut vous y conduire. La
              cellule d&apos;écoute ne remplace pas les services d&apos;urgence.
            </p>
          </Callout>
        </div>
      </Section>
    </>
  );
}
