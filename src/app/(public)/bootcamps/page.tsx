import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { FORMS } from "@/lib/public-links";
import { VousNetesPasSeul } from "@/components/public/ecoute-blocks";
import { BulletList, CtaLink, CtaRow, DataTable, FigureTable, H2, H3, Note, PageHero, Prose, Section, Steps } from "@/components/public/ui";
import { SideIllustration } from "@/components/public/visuels";

/** Fiche B4 « Bootcamps » du dossier développeur v7.5. */
export const metadata: Metadata = pageMetadata({
  title: "Les Bootcamps Génération Contenu Local",
  description:
    "Deux bootcamps, deux moments du parcours : le Bootcamp de renforcement des capacités et le Bootcamp industriel NMVF. Les deux bootcamps sont gratuits pour les participants.",
  path: "/bootcamps",
});

export default function BootcampsPage() {
  return (
    <>
      <PageHero
        title="Les Bootcamps Génération Contenu Local"
        lead="Deux bootcamps, deux moments du parcours."
        intro={
          <p>
            Le Programme propose deux bootcamps. Ils ne s&apos;adressent pas aux mêmes projets et n&apos;interviennent pas au
            même moment : le premier consolide une solution encore à mûrir, le second transforme une technologie prouvée
            en société industrielle. Les deux bootcamps sont gratuits pour les participants.
          </p>
        }
      />

      <Section>
        <DataTable
          caption="Les deux bootcamps"
          headers={["", "Bootcamp de renforcement des capacités", "Bootcamp industriel NMVF"]}
          rows={[
            ["Pour qui", "Lauréats orientés vers la recherche avancée par le Jury Spécial", "Projets dont la technologie est validée en conditions réelles"],
            ["Moment", "Après l'évaluation par le Jury Spécial", "Après la validation industrielle"],
            ["Durée", "30 jours", "4 mois"],
            ["Objectif", "Rendre la solution industrialisable", "Créer une société industrielle prête à produire et à vendre"],
            ["À la sortie", "Attestation et accompagnement jusqu'à la validation finale", "Plan de production, dossier de référencement, plan de financement"],
            ["Coût", "Gratuit", "Gratuit"],
          ]}
        />
      </Section>

      <Section title="Où se situent les bootcamps dans le parcours" muted illustration={<SideIllustration name="engrenages" />}>
        <Steps
          steps={[
            { title: "Mémoire-projet d'entreprise", text: "La recherche répond à un besoin réel d'entreprise, jusqu'au prototype." },
            {
              title: "Jury Spécial",
              text: "Le projet est évalué sous l'angle des affaires. Il débouche sur la création d'entreprise, l'embauche par l'entreprise partenaire ou une orientation vers la recherche avancée. Dans ce dernier cas, le lauréat entre au Bootcamp de renforcement des capacités.",
            },
            {
              title: "Validation en conditions réelles",
              text: "La technologie est éprouvée sur le terrain, par des lots pilotes, jusqu'à la maturité industrielle.",
            },
            { title: "Bootcamp industriel NMVF", text: "Le projet devient une société industrielle prête à produire et à vendre." },
          ]}
        />
        <Prose className="mt-6">
          <p>
            Les bootcamps ne remplacent pas la recherche ni le prototype : ils interviennent quand le projet en a besoin
            pour franchir l&apos;étape suivante.
          </p>
        </Prose>
      </Section>

      <Section id="renforcement">
        <div className="flex flex-wrap items-center gap-3">
          <H2>1. Bootcamp de renforcement des capacités</H2>
          <span className="rounded-full bg-malachite-tint px-3 py-1 text-sm font-semibold text-malachite">Gratuit</span>
        </div>
        <Prose className="mt-6">
          <p className="text-lg font-medium text-foreground">Une solution prometteuse mérite d&apos;aller au bout.</p>
          <p>
            Le Jury Spécial juge parfois une solution prometteuse, mais encore trop peu mûre pour être industrialisée. Le
            lauréat n&apos;est pas écarté pour autant : il intègre, avec les autres lauréats dans la même situation, un
            bootcamp intensif de 30 jours, gratuit, pris en charge par l&apos;Incubateur Génération Contenu Local et ses
            partenaires.
          </p>
        </Prose>
        <H3 className="mt-8">Ce que vous y renforcez</H3>
        <BulletList
          className="mt-3"
          items={[
            "Vos compétences techniques, pour lever les verrous qui restent.",
            "Vos compétences entrepreneuriales : marché, coûts, présentation à l'entreprise.",
            "Vos compétences pratiques : méthode, organisation du travail, mise à l'épreuve de la solution.",
          ]}
        />
        <H3 className="mt-8">À la sortie</H3>
        <BulletList
          className="mt-3"
          items={[
            "Une attestation de cette formation complémentaire.",
            "Un accompagnement de l'Incubateur jusqu'à la validation finale de votre solution.",
            "Le suivi de votre solution par l'entreprise partenaire.",
          ]}
        />
        <Note className="mt-4">
          Ce bootcamp est une formation complémentaire du Programme. Il est distinct de votre cursus universitaire et
          n&apos;a pas de valeur académique propre. Son contenu, son calendrier et ses intervenants peuvent évoluer d&apos;une
          session à l&apos;autre.
        </Note>
        <CtaRow className="mt-8">
          <CtaLink href="/gouvernance#jury-special" variant="outline">
            Comprendre le Jury Spécial
          </CtaLink>
          <CtaLink href="/campus-tour" variant="outline">
            Voir le Campus Tour
          </CtaLink>
        </CtaRow>
      </Section>

      <Section id="nmvf" muted>
        <div className="flex flex-wrap items-center gap-3">
          <H2>2. Bootcamp industriel : National Manufacturing Venture Fellowship (NMVF)</H2>
          <span className="rounded-full bg-malachite-tint px-3 py-1 text-sm font-semibold text-malachite">Gratuit</span>
        </div>
        <Prose className="mt-6">
          <p className="text-lg font-medium text-foreground">Bâtir les champions industriels de la RDC.</p>
          <p>
            Un prototype qui fonctionne ne fait pas encore une usine. Entre les deux, il faut maîtriser la production en
            série, la qualité, les coûts, la vente aux grands donneurs d&apos;ordre, le financement et la gestion d&apos;une
            équipe. Le NMVF est un programme intensif et gratuit de quatre mois qui transforme des projets
            technologiquement validés en sociétés industrielles prêtes à produire et à vendre.
          </p>
        </Prose>
        <H3 className="mt-8" id="nmvf-pour-qui">
          Pour qui ?
        </H3>
        <BulletList
          className="mt-3"
          items={[
            "Les porteurs de projets issus du Programme, dont la technologie a été validée en conditions réelles.",
            "Les MPME qui produisent sous licence une technologie transférée par le Guichet international.",
            "Les entrepreneurs congolais, y compris de la diaspora, qui portent un projet industriel prouvé dans l'un des pôles stratégiques du Programme.",
          ]}
        />
        <H3 className="mt-8">Le programme en chiffres</H3>
        <div className="mt-3">
          <FigureTable
            caption="Le programme NMVF en chiffres (objectifs pour une promotion)"
            rows={[
              { figure: "100", label: "résidents par promotion" },
              { figure: "40", label: "sociétés industrielles accompagnées" },
              { figure: "9", label: "pôles stratégiques" },
              {
                figure: "5",
                label: "zones régionales : Zone Orientale, Espace Katanga, Kivu, Espace Grand Kasaï, Espace Congo Ouest",
              },
              { figure: "4 mois", label: "de programme intensif" },
            ]}
          />
        </div>
        <Note className="mt-4">Objectifs du Programme pour une promotion.</Note>
        <H3 className="mt-8">Ce que vous y construisez</H3>
        <BulletList
          className="mt-3"
          items={[
            "Industrialiser : production en série, qualité, sécurité.",
            "Maîtriser vos coûts : prix de revient et compétitivité face au coût complet de l'importé.",
            "Vendre aux grands comptes : référencement fournisseur, appels d'offres, commandes fermes.",
            "Structurer votre société : statuts, gouvernance, conformité, ouverture éventuelle du capital à des partenaires, conformément à la réglementation congolaise en vigueur.",
            "Financer votre croissance : investisseurs, financement des commandes, relations bancaires.",
            "Diriger : recruter et conduire une équipe industrielle.",
          ]}
        />
        <H3 className="mt-8">À la sortie, chaque société repart avec</H3>
        <BulletList
          className="mt-3"
          items={[
            "un plan de production chiffré ;",
            "un dossier de référencement prêt pour les donneurs d'ordre ;",
            "un plan de financement présenté aux investisseurs ;",
            "un réseau de mentors, d'industriels et de financeurs.",
          ]}
        />
        <CtaRow className="mt-8">
          <CtaLink href="#nmvf-pour-qui" variant="outline">
            Vérifier mon éligibilité
          </CtaLink>
          <CtaLink href={FORMS.nmvf} arrow>
            Candidater au NMVF
          </CtaLink>
        </CtaRow>
      </Section>

      <Section title="Quel bootcamp pour moi ?">
        <BulletList
          items={[
            "Votre projet sort du Jury Spécial avec une orientation « recherche avancée » ? C'est le Bootcamp de renforcement des capacités. Vous n'avez pas à candidater : l'orientation se fait à l'issue du Jury.",
            "Votre technologie est prouvée et vous voulez produire ? C'est le Bootcamp industriel NMVF.",
          ]}
        />
        <Prose className="mt-4">
          <p>Le calendrier des sessions est publié dans l&apos;Agenda des événements.</p>
        </Prose>
        <CtaRow className="mt-8">
          <CtaLink href="/agenda" arrow>
            Voir l&apos;agenda
          </CtaLink>
        </CtaRow>
      </Section>

      {/* Note GCL-SITE-2026-11-SM : rubrique « Vous n'êtes pas seul » (cellule d'écoute). */}
      <VousNetesPasSeul />
    </>
  );
}
