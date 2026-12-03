import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";
import { BulletList, Callout, CtaLink, CtaRow, DataTable, H3, Note, PageHero, Prose, Section } from "@/components/public/ui";
import { CashFlowDirectActions } from "@/components/public/cash-flow-direct-actions";
import { CFD_CLOSED_MESSAGE, CFD_CLOSED_MESSAGE_SANS_AVIS } from "@/lib/cash-flow-direct";
import { InfographicSection } from "@/components/public/infographic";
import { SideIllustration } from "@/components/public/visuels";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

/**
 * Fiche B17 « Cash-Flow Direct » du dossier des contenus v7.5 (fait foi). Aucun délai ni taux publié ;
 * aucune liste des donneurs d'ordre signataires. Le bandeau d'ouverture reste en haut de la page jusqu'au
 * 31 décembre 2027. Note GCL-SITE-2026-11-TRA (section 5) : tant que le service n'est pas ouvert, aucun formulaire de
 * demande de préfinancement n'est actif ni publié (CFD-PME-2026 retiré) ; l'adhésion des donneurs d'ordre (CFD-DO-2026) reste publiée.
 */
export const metadata: Metadata = pageMetadata({
  title: "Cash-Flow Direct",
  description:
    "La trésorerie au service de la production industrielle locale : la MPME cède une facture validée par son client et reçoit une avance de trésorerie. Ouverture du service le 31 décembre 2027.",
  path: "/cash-flow-direct",
});

const FORM_DO = "/telechargements/Formulaire_Adhesion_Donneur_Ordre_CashFlowDirect_CFD-DO-2026.pdf";

/** Titre numerote de la fiche : le numero est porte par le compteur visuel (« 01 ») et lu par les lecteurs d'ecran. */
function Numbered({ n, children }: { n: number; children: ReactNode }) {
  return (
    <>
      <span className="sr-only">{n}. </span>
      {children}
    </>
  );
}

const pdfLink = "font-medium text-primary underline underline-offset-4";

export default function CashFlowDirectPage() {
  return (
    <>
      <PageHero title="Cash-Flow Direct" lead="La trésorerie au service de la production industrielle locale">
        <Callout tone="accent">
          <p className="font-semibold">
            Ouverture du service le 31 décembre 2027. Les MPME et les donneurs d&apos;ordre peuvent dès maintenant se préparer : Attestation GCL,
            déclaration au Registre de la propriété réelle, adhésion à la convention.
          </p>
        </Callout>
      </PageHero>

      <Section title={<Numbered n={1}>Le problème</Numbered>}>
        <Prose>
          <p>
            Une MPME qui gagne un marché auprès d&apos;une grande entreprise doit acheter ses intrants, payer ses techniciens
            et livrer… puis attendre le paiement de sa facture, souvent de 60 à 120 jours. Pendant cette attente, des MPME
            saines s&apos;essoufflent, retardent leurs salaires ou renoncent à des marchés plus importants, faute de
            trésorerie.
          </p>
        </Prose>
      </Section>

      <Section title={<Numbered n={2}>La solution</Numbered>} muted>
        <Prose>
          <p>
            Cash-Flow Direct est le service de préfinancement des factures du Programme Génération Contenu Local, opéré par
            GCL Group SAS. Plutôt qu&apos;un crédit bancaire classique, exigeant des garanties souvent hors de portée d&apos;une
            jeune entreprise, la MPME cède une facture validée par son client et reçoit une avance de trésorerie pour payer
            ses fournisseurs, ses techniciens et poursuivre l&apos;exécution de ses marchés.
          </p>
          <p>
            Il ne s&apos;agit pas d&apos;un prêt à la MPME : c&apos;est le rachat d&apos;une créance que le donneur d&apos;ordre a
            reconnue. La dette reste celle du donneur d&apos;ordre, qui demeure seul responsable de son paiement à
            l&apos;échéance.
          </p>
        </Prose>
      </Section>

      <Section title={<Numbered n={3}>Qui peut en bénéficier ?</Numbered>} illustration={<SideIllustration name="chaine" />}>
        <H3>La MPME (le cédant)</H3>
        <BulletList
          className="mt-4"
          items={[
            "être titulaire de l'Attestation GCL en cours de validité ;",
            "avoir une déclaration vérifiée au Registre GCL de la propriété réelle des MPME, qui établit que l'entreprise est réellement détenue et contrôlée par des Congolais, au regard des seuils de la Loi n° 26/017 (société à capitaux congolais) et de la Loi n° 26/018 (seuil de son secteur) ;",
            "présenter une facture portant sur une prestation effectivement exécutée et acceptée par écrit par le donneur d'ordre, avec le bon de livraison ou le procès-verbal de réception.",
          ]}
        />
        <Prose className="mt-4">
          <p>L&apos;ouverture du capital de la MPME n&apos;est jamais une condition d&apos;accès à Cash-Flow Direct.</p>
        </Prose>

        <H3 className="mt-10">Le donneur d&apos;ordre (le débiteur)</H3>
        <Prose className="mt-4">
          <p>
            Sont éligibles les factures émises sur les entreprises privées (sociétés minières, industrielles, opérateurs de
            télécommunications ou d&apos;énergie…) et sur les entreprises publiques qui remplissent deux conditions : être
            titulaires du Label Génération Contenu Local en cours de validité, dont la copie est jointe au dossier pour
            contrôle et vérification, et signer la convention Cash-Flow Direct. Par cette convention, le donneur d&apos;ordre
            s&apos;engage à :
          </p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            "valider par écrit, dans un délai convenu, les factures de ses sous-traitants ;",
            "prendre acte de la cession de la facture qui lui est notifiée ;",
            "payer la facture à l'échéance sur le compte séquestre de Cash-Flow Direct, et non plus directement au sous-traitant ;",
            "supporter les pénalités de retard prévues par la convention s'il paie après l'échéance.",
          ]}
        />
        <Prose className="mt-4">
          <p>
            Le Label est vérifié à l&apos;adhésion puis à chaque opération : un Label expiré ou suspendu interrompt le
            préfinancement des factures du donneur d&apos;ordre. Sa solidité financière est en outre examinée avant la
            signature de la convention.
          </p>
        </Prose>

        <H3 className="mt-10">Les créances exclues</H3>
        <Prose className="mt-4">
          <p>
            Les factures émises sur l&apos;État (ministères, services publics non personnalisés, régies financières, provinces
            et entités territoriales décentralisées) ne sont pas admises. Cette exclusion protège la trésorerie du service
            contre les délais de la chaîne de la dépense publique et préserve une rotation rapide des fonds au profit de la
            chaîne d&apos;approvisionnement industrielle.
          </p>
        </Prose>
      </Section>

      <Section title={<Numbered n={4}>Comment ça marche ?</Numbered>} muted layout="stack">
        <DataTable
          caption="Comment ça marche ?"
          headers={["Étape", "Ce qui se passe"]}
          rows={[
            [
              "1. Dépôt",
              <>
                La MPME dépose sur la plateforme sa facture acceptée par le donneur d&apos;ordre et le bon de livraison ou
                procès-verbal de réception. Elle voit le <strong>coût exact</strong> de l&apos;opération avant de confirmer.
              </>,
            ],
            [
              "2. Vérification",
              "La plateforme vérifie l'Attestation GCL et le statut au Registre de la propriété réelle de la MPME, la convention du donneur d'ordre et l'acceptation de la facture. La cession est notifiée au donneur d'ordre.",
            ],
            ["3. Avance", "Une avance sur le montant de la facture est versée sur le compte bancaire de la MPME, ouvert en RDC."],
            [
              "4. Échéance",
              "Le donneur d'ordre paie la facture sur le compte séquestre. Le solde, déduction faite du coût du service, est reversé à la MPME.",
            ],
          ]}
        />
        <Note className="mt-4">
          Le taux d&apos;avance, les délais et le coût du service sont fixés par contrat, au cas par cas, et affichés avant chaque
          opération.
        </Note>
      </Section>

      <Section title={<Numbered n={5}>Les avantages</Numbered>}>
        <H3>Pour la MPME</H3>
        <BulletList
          className="mt-4"
          items={[
            "Pas de dette au bilan : la MPME cède une créance, elle n'emprunte pas ; le risque de paiement reste celui du donneur d'ordre.",
            "Une trésorerie prévisible, qui permet de répondre à des marchés plus importants.",
            "Des salaires payés à temps et une crédibilité renforcée auprès des fournisseurs d'intrants.",
          ]}
        />
        <H3 className="mt-10">Pour le donneur d&apos;ordre</H3>
        <BulletList
          className="mt-4"
          items={[
            "Sécurité d'exécution : son sous-traitant local dispose des fonds nécessaires pour achever la prestation dans les délais.",
            "Une chaîne d'approvisionnement locale plus solide, qui renforce sa politique de contenu local et sa responsabilité sociétale.",
            "Des paiements fournisseurs simplifiés, sur une interface unique.",
          ]}
        />
      </Section>

      <Section title={<Numbered n={6}>Le cadre légal</Numbered>} muted>
        <BulletList
          items={[
            "Cash-Flow Direct complète l'avance d'au moins 30 % que l'entreprise principale doit verser au sous-traitant avant le début des travaux (Loi n° 26/017, Art. 16). Il intervient sur les factures postérieures à cette avance, jamais à sa place.",
            "Les paiements transitent par des comptes ouverts auprès d'institutions financières agréées en RDC (Loi n° 26/017, Art. 13 ter).",
            "La cession de créance est faite par écrit et notifiée au donneur d'ordre, conformément à l'Acte uniforme OHADA portant organisation des sûretés.",
            "Le service est déployé en partenariat avec un établissement de crédit agréé par la Banque Centrale du Congo, ou après obtention des autorisations requises.",
          ]}
        />
      </Section>

      <Section title={<Numbered n={7}>Bien utiliser le préfinancement</Numbered>}>
        <Prose>
          <p>
            Le préfinancement couvre un décalage de trésorerie, pas une activité déficitaire. Avant d&apos;y recourir, vérifiez
            que la marge du marché couvre le coût du service. Une MPME qui fait préfinancer toutes ses factures en permanence
            doit s&apos;interroger sur ses conditions de paiement ou sur ses fonds propres.
          </p>
        </Prose>
      </Section>

      <Section title={<Numbered n={8}>Où trouver les formulaires ?</Numbered>} muted layout="stack">
        <DataTable
          caption="Où trouver les formulaires ?"
          headers={["Formulaire", "Pour qui", "Où le remplir"]}
          rows={[
            [
              "Demande de préfinancement de facture (CFD-PME-2026)",
              "MPME sous-traitante",
              <>
                En ligne, dans le <strong>tableau de bord MPME</strong>, rubrique « Cash-Flow Direct » (accessible aux MPME
                titulaires de l&apos;Attestation GCL et vérifiées au Registre).{" "}
                <span className="mt-2 block font-medium text-foreground" data-testid="cfd-ferme">
                  {COURRIEL_BRANCHE ? CFD_CLOSED_MESSAGE : CFD_CLOSED_MESSAGE_SANS_AVIS}
                </span>
              </>,
            ],
            [
              "Adhésion du donneur d'ordre (CFD-DO-2026)",
              "Entreprise privée ou publique titulaire du Label Génération Contenu Local",
              <>
                En ligne, dans le <strong>tableau de bord Entreprises donneuses d&apos;ordre</strong>, rubrique « Cash-Flow
                Direct » ; sur demande, en version PDF à signer.
              </>,
            ],
            [
              "Le formulaire d'adhésion, pour information",
              "Tous",
              <>
                Version PDF à consulter dans la page <strong>Ressources</strong>, rubrique Entreprises.
                <span className="mt-2 flex flex-col gap-1">
                  <a href={FORM_DO} className={pdfLink} target="_blank" rel="noopener">
                    CFD-DO-2026 (PDF)
                  </a>
                </span>
              </>,
            ],
          ]}
        />
      </Section>

      <Section title={<Numbered n={9}>Investir dans Cash-Flow Direct</Numbered>}>
        <Prose>
          <p>
            Investisseurs institutionnels, fonds de capital-risque, membres de la diaspora et particuliers : Cash-Flow Direct
            est aussi une occasion de placer son argent au service de la production locale. Les conditions sont présentées sur
            la page Investisseurs.
          </p>
        </Prose>
      </Section>

      <Section title={<Numbered n={10}>Accéder au service</Numbered>} tone="ink">
        <Prose>
          <p>
            Vous avez une facture acceptée par un donneur d&apos;ordre labellisé et signataire de la convention ? Vérifiez que
            votre Attestation GCL et votre déclaration au Registre de la propriété réelle sont à jour dans votre espace
            entreprise.
          </p>
        </Prose>
        <div className="mt-8">
          <CashFlowDirectActions />
        </div>
      </Section>

      {/* Fiche B22 : « Le Parcours MPME » en bas de page, avec un renvoi vers le Parcours MPME. */}
      <InfographicSection name="pme" muted>
        <CtaRow className="mt-6">
          <CtaLink href="/pme" arrow>
            Parcours MPME
          </CtaLink>
        </CtaRow>
      </InfographicSection>
    </>
  );
}
