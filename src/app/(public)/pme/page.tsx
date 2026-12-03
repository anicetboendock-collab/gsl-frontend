import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";
import { AudienceEntry } from "@/components/fiches/audience-entry";
import { DOWNLOADS, TCO_PME, inscriptionHref } from "@/lib/public-links";
import { BulletList, CtaLink, CtaRow, DataTable, Faq, H3, Note, PageHero, Prose, Section, STEP_LIST, StepNumber } from "@/components/public/ui";
import { InfographicSection } from "@/components/public/infographic";
import { VousNetesPasSeul } from "@/components/public/ecoute-blocks";
import { RegistreNote } from "@/components/public/service-notices";
import { SideIllustration } from "@/components/public/visuels";

/** Fiche B6 « Parcours MPME » du dossier développeur v7.5. */
export const metadata: Metadata = pageMetadata({
  title: "Parcours MPME",
  description:
    "Devenez le fournisseur que les grandes entreprises cherchent. Le Parcours MPME est gratuit : du diagnostic jusqu'à l'entrée dans les circuits fournisseurs des grands donneurs d'ordre.",
  path: "/pme",
});

const STEPS: { title: string; body: ReactNode }[] = [
  {
    title: "Enregistrez votre entreprise",
    body: (
      <p>
        Remplissez la fiche d&apos;enregistrement MPME sur la plateforme. Vous y décrivez votre activité, vos capacités,
        vos références et vos documents légaux.
      </p>
    ),
  },
  {
    title: "Faites votre diagnostic IVP-MPME",
    body: (
      <>
        <p>
          Notre grille d&apos;évaluation mesure, sur 100 points, votre conformité, votre organisation et la valeur que vous
          créez en RDC : emplois, achats locaux, fiscalité, formation. Vous connaissez ainsi votre classe :
        </p>
        <div className="mt-4">
          <DataTable
            caption="Classes du diagnostic IVP-MPME"
            headers={["Classe", "Score", "Signification"]}
            rows={[
              ["A : Exemplaire", "85 et plus", "Prête pour les grands donneurs d'ordre"],
              ["B : Conformité conditionnelle", "60 à 84", "Quelques points à corriger"],
              ["C : Risque élevé", "35 à 59", "Mise à niveau nécessaire"],
              ["D : Non conforme", "moins de 35", "Accompagnement de fond à prévoir"],
            ]}
          />
        </div>
      </>
    ),
  },
  {
    title: "Suivez votre plan de mise à niveau",
    body: (
      <p>
        À partir du diagnostic, nous établissons avec vous un plan concret : documents légaux, obligations fiscales et
        sociales, gouvernance, qualité, sécurité, tenue des comptes. Chaque point corrigé vous rapproche des marchés.
      </p>
    ),
  },
  {
    title: "Obtenez l'Attestation GCL",
    body: (
      <>
        <p>
          Une fois le niveau requis atteint, vous recevez l&apos;Attestation GCL. Elle est valable deux ans, avec un suivi
          annuel, et montre aux acheteurs que votre entreprise a été évaluée selon une méthode publiée.
        </p>
        <Note className="mt-3">
          L&apos;enregistrement auprès de l&apos;ARSP relève de chaque entreprise : les donneurs d&apos;ordre l&apos;exigent
          souvent, et il doit être fait par la MPME elle-même. L&apos;Attestation GCL ne le remplace pas.
        </Note>
      </>
    ),
  },
  {
    title: "Intégrez les circuits fournisseurs des grandes entreprises",
    body: (
      <>
        <p>
          Être compétent ne suffit pas : encore faut-il être référencé. Les grandes entreprises sélectionnent leurs
          fournisseurs selon des procédures exigeantes, souvent difficiles à comprendre pour une MPME. Nous vous
          accompagnons pour :
        </p>
        <BulletList
          className="mt-3"
          items={[
            "constituer votre dossier de référencement fournisseur : documents légaux, fiscaux et sociaux, références, assurances, capacités techniques ;",
            "répondre aux exigences des acheteurs en qualité, hygiène, sécurité, environnement et conformité ;",
            "rencontrer les directions des achats des donneurs d'ordre partenaires du Programme ;",
            "démontrer la valeur de votre offre avec notre argumentaire TCO, qui montre à votre client ce que votre offre lui coûte réellement sur toute sa durée d'utilisation.",
          ]}
        />
      </>
    ),
  },
  {
    title: "Accédez aux marchés et financez votre croissance",
    body: (
      <BulletList
        items={[
          "Les guichets sectoriels et les appels à verrous vous présentent les produits et services que les entreprises veulent acheter localement.",
          // Note GCL-SITE-2026-11-TRA, section 5 : mention ajoutée après la phrase sur Cash-Flow Direct.
          "Cash-Flow Direct préfinance et affacture vos commandes, pour que vous n'ayez plus à attendre des mois d'être payé. Service disponible à partir du 31 décembre 2027.",
          "La mise en relation avec des investisseurs, si vous le souhaitez.",
          "Le transfert de technologie, pour produire sous licence une technologie éprouvée à l'étranger.",
        ]}
      />
    ),
  },
];

export default function PmePage() {
  return (
    <>
      <PageHero
        title="Parcours MPME"
        lead="Devenez le fournisseur que les grandes entreprises cherchent."
        intro={
          <p>
            Le Parcours MPME est gratuit. Il accompagne les entreprises congolaises, du diagnostic jusqu&apos;à l&apos;entrée
            dans les circuits fournisseurs des grands donneurs d&apos;ordre.
          </p>
        }
      />
      {/* Analyse du 9 novembre 2026 (§6) : appel a l'action principal et recherche des besoins filtree. */}
      <AudienceEntry audience="mpme" />

      {/* Fiche B22 : « Le Parcours MPME », après l'introduction, en pleine largeur. */}
      <InfographicSection name="pme" priority />

      <Section title="Pourquoi maintenant">
        <Prose>
          <p>
            La Loi n° 26/018 du 30 juin 2026 relative au contenu local impose aux grandes entreprises, publiques comme
            privées, de confier une part croissante de leurs commandes à des entreprises congolaises. Mais selon
            l&apos;ARSP, les montages de prête-noms représenteraient un manque à gagner estimé à près de 20 milliards de
            dollars par an pour le pays*.
          </p>
          <p>
            Les acheteurs ne cherchent donc pas seulement une entreprise congolaise. Ils cherchent une entreprise
            congolaise réelle, conforme et fiable, capable de livrer à temps et à la qualité demandée. Le Parcours MPME
            vous aide à le devenir, et à le prouver.
          </p>
        </Prose>
      </Section>

      <Section title="À qui s'adresse ce parcours" muted>
        <BulletList
          items={[
            "Les MPME qui produisent : fabrication, transformation, assemblage, BTP.",
            "Les MPME de services : maintenance, logistique, ingénierie, numérique, restauration, gardiennage et tous les services aux entreprises.",
            "Les MPME qui importent et revendent, et veulent progressivement produire en RDC.",
            "Les jeunes entreprises issues de la Triade d'Innovation et du mémoire-projet d'entreprise.",
          ]}
        />
      </Section>

      <Section title="Le parcours en six étapes" illustration={<SideIllustration name="chaine" />}>
        <ol className={`max-w-4xl ${STEP_LIST}`}>
          {STEPS.map((step) => (
            <li
              key={step.title}
              className="relative flex min-w-0 gap-5 [counter-increment:gcl-step] pb-12 before:absolute before:bottom-0 before:left-7 before:top-16 before:w-px before:bg-foreground/20 last:pb-0 last:before:hidden sm:gap-7"
            >
              <StepNumber className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-ink font-display text-xl font-bold tabular-nums text-ink-foreground shadow-[inset_0_-3px_0_hsl(var(--accent))]" />
              <div className="min-w-0 flex-1 pt-3">
                <H3 className="text-xl text-foreground">{step.title}</H3>
                <div className="mt-3 space-y-3 text-base leading-relaxed text-foreground/90">{step.body}</div>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Vous importez aujourd'hui ? Vous avez votre place." muted>
        <Prose>
          <p>
            Beaucoup de MPME congolaises commencent par importer ce qu&apos;elles livrent. Nous les accompagnons, à deux
            conditions : déclarer honnêtement l&apos;origine importée des biens, et s&apos;engager sur une trajectoire de
            localisation (conditionnement, assemblage, puis fabrication). Nos outils vous aident à montrer à vos clients
            ce que vous ferez localement demain.
          </p>
        </Prose>
      </Section>

      <Section title="Nos engagements, vos engagements">
        <DataTable
          caption="Nos engagements, vos engagements"
          headers={["Génération Contenu Local s'engage à", "Vous vous engagez à"]}
          rows={[
            ["Évaluer votre entreprise selon une méthode publiée", "Fournir des informations exactes et vérifiables"],
            ["Respecter la confidentialité de vos données", "Ne jamais servir de prête-nom à une entreprise étrangère"],
            ["Vous accompagner jusqu'aux circuits fournisseurs", "Déclarer l'origine des biens que vous livrez"],
            ["Ne jamais imposer l'ouverture de votre capital", "Respecter vos engagements envers vos clients"],
          ]}
        />
      </Section>

      <Section title="À quoi servent vos documents GCL ?" muted>
        <RegistreNote className="mb-4" />
        <Prose>
          <p>Chaque document remplace une méfiance par une preuve, et cette preuve vous rapporte quelque chose.</p>
        </Prose>
        <div className="mt-6">
          <DataTable
            caption="À quoi servent vos documents GCL ?"
            headers={["Document", "Ce qu'il vous rapporte"]}
            rows={[
              [
                "Attestation GCL",
                "Vous n'avez plus à convaincre chaque acheteur depuis zéro : un QR code prouve votre niveau. Elle ouvre le référencement chez les grands donneurs d'ordre et s'affiche sur vos offres.",
              ],
              [
                "Déclaration au Registre GCL de la propriété réelle",
                "Vous prouvez que votre entreprise n'est pas un prête-nom, pratique punie par la loi. Le même travail prépare la déclaration sous serment des propriétaires réels que tout sous-traitant dépose à l'ARSP (Loi n° 26/017, Art. 9 bis).",
              ],
              [
                "Demande Cash-Flow Direct (à partir du 31 décembre 2027)",
                "Une avance sur vos factures validées, sans attendre 60 à 120 jours, sans dette ni hypothèque.",
              ],
              ["Sceau A ou B", "Il vous distingue des entreprises de façade sur votre site, vos devis et vos véhicules."],
            ]}
          />
        </div>
        <Prose className="mt-6">
          <p>
            Vous remplissez une fois, vous vous en servez partout : les formulaires sont pré-remplis à partir de ce que la
            plateforme connaît déjà, et une même information sert au Registre, à l&apos;Attestation, à Cash-Flow Direct et à
            votre déclaration à l&apos;ARSP.
          </p>
          <p>
            Ce ne sont pas des papiers de plus : la loi exige déjà de déclarer vos propriétaires réels et de respecter des
            seuils de capital. Le Programme transforme ces obligations en avantages : accès aux marchés, préfinancement,
            crédibilité.
          </p>
          <p>
            Les mêmes documents servent auprès des banques, des investisseurs et des bailleurs de fonds internationaux : avec
            votre accord, vous leur partagez en un clic un dossier vérifiable (Attestation GCL, fiche du Registre de la
            propriété réelle, rapport IVP-MPME), qui réduit leurs vérifications et accélère leur décision.
          </p>
        </Prose>
      </Section>

      <Section title="Questions fréquentes">
        <Faq
          items={[
            {
              q: "Combien coûte le Parcours MPME ?",
              a: "Rien. Le parcours est gratuit, du diagnostic à l'accompagnement vers les circuits fournisseurs.",
            },
            {
              q: "Dois-je ouvrir mon capital pour être accompagné ?",
              a: "Non. L'ouverture du capital est une option, jamais une condition d'accès à l'accompagnement ou au financement.",
            },
            {
              q: "L'Attestation GCL est-elle un agrément officiel ?",
              a: "Non. C'est une évaluation privée, selon une méthode publiée. L'enregistrement comme sous-traitant relève de l'ARSP, et chaque entreprise doit l'effectuer elle-même.",
            },
            {
              q: "Allez-vous me trouver des marchés ?",
              a: "Nous vous préparons à être référencé et nous vous présentons aux donneurs d'ordre partenaires. Les marchés restent attribués par les acheteurs, selon leurs propres procédures.",
            },
            {
              q: "Combien de temps dure le parcours ?",
              a: "Cela dépend de votre point de départ. Une entreprise déjà bien organisée peut obtenir l'Attestation rapidement ; une autre aura besoin de plusieurs mois de mise à niveau.",
            },
            {
              q: "Mon entreprise est petite. Puis-je m'inscrire ?",
              a: "Oui. Le parcours s'adapte à la taille de chaque entreprise.",
            },
            {
              q: "Pourquoi autant de documents ?",
              a: "Parce que chacun vous ouvre une porte : l'Attestation ouvre les marchés, le Registre prouve que vous n'êtes pas un prête-nom, Cash-Flow Direct finance vos factures. Et vous ne saisissez chaque information qu'une seule fois.",
            },
            {
              q: "Qui voit mes informations ?",
              a: "Le public ne voit qu'une fiche de vérification, sans aucun nom de personne. Les donneurs d'ordre partenaires, banques ou bailleurs ne voient votre dossier complet que si vous le leur partagez, et chaque consultation vous est signalée.",
            },
            {
              q: "Mes documents servent-ils auprès des banques et des bailleurs internationaux ?",
              a: "Oui, comme éléments de preuve vérifiables : ils facilitent leurs vérifications (propriété réelle, conformité, impact). Ils ne remplacent pas leur propre analyse, et la décision de financement leur appartient.",
            },
          ]}
        />
      </Section>

      {/* Note GCL-SITE-2026-11-SM : rubrique « Vous n'êtes pas seul » (cellule d'écoute). */}
      <VousNetesPasSeul />

      <Section title="Commencez maintenant" tone="ink">
        <CtaRow>
          <CtaLink href={inscriptionHref("pme")} arrow>
            Enregistrer mon entreprise
          </CtaLink>
          {DOWNLOADS.manuelPme ? (
            <CtaLink href={DOWNLOADS.manuelPme} variant="outline">
              Télécharger le Manuel MPME
            </CtaLink>
          ) : (
            // Fichier pas encore recu : bouton liste mais grise, « À paraître » (mode d'emploi du dossier v7.5).
            <span
              aria-disabled="true"
              className="inline-flex min-h-11 cursor-not-allowed items-center justify-center gap-2 rounded-md border border-dashed border-current px-5 py-2.5 text-center text-[0.9375rem] font-semibold opacity-60"
            >
              Télécharger le Manuel MPME
              <span className="text-xs font-medium">À paraître</span>
            </span>
          )}
          <CtaLink href={TCO_PME} variant="outline">
            Calculer mon argumentaire TCO
            <span className="rounded-full bg-accent-100 px-2 py-0.5 text-xs font-semibold text-accent-foreground">
              version indicative
            </span>
          </CtaLink>
        </CtaRow>
        <Note className="mt-8">
          * Déclaration du Directeur général de l&apos;ARSP, conférence de presse du 1er octobre 2026, rapportée par Radio
          Okapi le 4 octobre 2026.
        </Note>
      </Section>
    </>
  );
}
