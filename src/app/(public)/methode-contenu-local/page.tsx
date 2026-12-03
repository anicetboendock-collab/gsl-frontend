import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { pageMetadata } from "@/lib/seo";
import { formatFileSize } from "@/lib/file-format";
import { PUBLIC_FILES, VALIDATED_DOCS, type ValidatedDoc } from "@/lib/public-downloads";
import { TCO_INDICATIVE_NOTICE } from "@/lib/dashboard";
import { BulletList, Callout, CtaLink, CtaRow, DataTable, H3, Note, PageHero, Prose, Section } from "@/components/public/ui";
import { RegistreNote } from "@/components/public/service-notices";
import { SideIllustration } from "@/components/public/visuels";

/**
 * « Méthode du contenu local » (analyse du 9 novembre 2026, §5) : comment le Programme évalue le contenu local.
 *
 * Sources, et seulement elles : dossier des contenus v7.5 (tableau des dispositions des Lois n° 26/017 et 26/018,
 * page « Notre cadre légal et stratégique » ; IVP opérationnel de la commande ferme ; fiches des outils IVP-MPME,
 * Score GCL, ISF, IIAC, IIT, Argumentaire TCO et RPR ; cahier des charges du Registre, règlement GCL-RPR-2026-01) ;
 * Guide de conformité de l'entreprise GCL-GCE-2026-03 ; notes méthodologiques ISF, IIAC et TCO ; TDR des guichets (§3).
 */
export const metadata: Metadata = pageMetadata({
  title: "Méthode du contenu local",
  description:
    "Comment le Programme Génération Contenu Local évalue le contenu local : valeur ajoutée locale, emplois et compétences, achats locaux, transfert de technologie, conformité et qualité, part congolaise réelle.",
  path: "/methode-contenu-local",
});

function docHref(key: ValidatedDoc) {
  return `/telechargements/${VALIDATED_DOCS[key].file}`;
}

const DOWNLOADS: { key: ValidatedDoc; title: string }[] = [
  { key: "guideConformite", title: "Guide de conformité de l'entreprise (Lois n° 26/017, 26/018 et 26/031)" },
  { key: "noteIsf", title: "Note méthodologique de l'Indice de Solidité et de Fiabilité (ISF)" },
  { key: "noteIiac", title: "Note méthodologique de la Matrice IIAC" },
  { key: "manuelMpme", title: "Manuel du Parcours MPME (diagnostic IVP-MPME et Attestation GCL)" },
  { key: "manuelAudit", title: "Manuel d'audit et de diagnostic des MPME (grille IVP-MPME)" },
  { key: "dispositifMesure", title: "Dispositif de mesure d'impact" },
];

const LAW_ROWS: [string, string, string][] = [
  [
    "Loi n° 26/018, Art. 18",
    "Les entreprises consacrent une part de leurs investissements à la recherche avec les universités et centres de recherche congolais, et ont un programme de développement des fournisseurs locaux.",
    "La Triade d'innovation et le mémoire-projet d'entreprise ; le Parcours MPME et l'Attestation GCL.",
  ],
  [
    "Loi n° 26/018, Art. 9 à 13",
    "Plan triennal de contenu local en onze volets, rapport annuel ; approvisionnement prioritaire en biens et services produits en RDC.",
    "Préparation des plans triennaux (Pack Maturité, Score GCL) ; verrous et calculateurs du coût réel.",
  ],
  [
    "Loi n° 26/018, Art. 14 et 38",
    "51 % de la commande publique réservés aux entreprises à capitaux et direction congolais (25 % la première année).",
    "Préparation des MPME à la commande publique.",
  ],
  [
    "Loi n° 26/018, Art. 15 et 22",
    "Emplois réservés aux Congolais, en priorité aux riverains ; participation minimale des Congolais au capital, par secteur.",
    "Grille IVP-MPME ; Registre GCL de la propriété réelle.",
  ],
  [
    "Loi n° 26/017, Art. 5",
    "40 % au moins des marchés sous-traités accessibles aux entreprises détenues par des jeunes de 18 à 35 ans.",
    "Faire naître et préparer ces MPME de jeunes ; aider les entreprises principales à atteindre ce seuil.",
  ],
  [
    "Loi n° 26/017, Art. 3, 6, 9 bis et 30 ter",
    "Sous-traitance réservée aux sociétés à capitaux congolais (51 %, contrôle effectif) ; déclaration des propriétaires réels ; prête-nom sanctionné.",
    "Registre GCL de la propriété réelle ; Indice d'intégrité et de transparence.",
  ],
  [
    "Loi n° 26/017, Art. 13 bis et 16",
    "Contrats équilibrés, délais raisonnables de paiement ; avance d'au moins 30 % et solde payé sous 30 jours.",
    "Baromètre des fournisseurs ; Cash-Flow Direct.",
  ],
];

const DIMENSIONS: { titre: string; mesure: string[]; source: string }[] = [
  {
    titre: "1. La valeur ajoutée créée localement",
    mesure: [
      "Pour accéder à une commande ferme de 36 mois, la MPME démontre qu'une part suffisante du contrat restera dans l'économie congolaise, à l'aide de l'Indice de Valeur Partagée (IVP) opérationnel : IVP = (S + F + R + E) / CF ≥ 0,65.",
      "S : salaires versés aux jeunes diplômés et techniciens locaux recrutés ; F : impôts et cotisations versés à l'État et aux organismes sociaux ; R : part réinvestie dans la recherche et le développement ; E : achats auprès d'autres MPME congolaises ; CF : montant total du contrat de 36 mois.",
      "Le seuil de 0,65 est un seuil de recevabilité ; l'indice n'est pas plafonné.",
      "Pour un grand donneur d'ordre, le Score GCL (Grille IVP du plan de conformité) mesure sur 100 points, en quatre piliers de 25, la conformité aux Lois n° 26/017 et 26/018 ; il fonde le Label Génération Contenu Local.",
    ],
    source: "Dossier des contenus v7.5 (commande ferme, IVP opérationnel ; fiche Score GCL).",
  },
  {
    titre: "2. Les emplois et les compétences développés sur place",
    mesure: [
      "La composante S de l'IVP opérationnel compte les salaires versés aux jeunes diplômés et techniciens locaux recrutés.",
      "Le diagnostic IVP-MPME mesure, sur 100 points, la conformité, l'organisation et la valeur créée en RDC par la MPME : emplois, achats locaux, fiscalité, formation.",
      "Le Score GCL du donneur d'ordre comprend notamment les cadres nationaux et la diaspora, et les marchés inclusifs (jeunes, femmes, personnes vivant avec un handicap).",
    ],
    source: "Dossier des contenus v7.5 (Parcours MPME, fiche Score GCL) ; Loi n° 26/018, Art. 15 et 22.",
  },
  {
    titre: "3. Les achats effectués auprès de fournisseurs locaux",
    mesure: [
      "La composante E de l'IVP opérationnel compte les achats auprès d'autres MPME congolaises.",
      "La Matrice IIAC (Intégration industrielle, d'Absorption et de Capacité) mesure, pour chaque catégorie d'achat d'une entreprise, le potentiel de localisation, la capacité locale et la trajectoire sur trois ans : elle sert à bâtir le plan triennal.",
      "Le Score GCL comprend la sous-traitance locale et les délais de paiement.",
    ],
    source: "Dossier des contenus v7.5 (fiches IIAC et Score GCL) ; note méthodologique GCL-IIAC-2026-01 ; Loi n° 26/018, Art. 9 à 13.",
  },
  {
    titre: "4. Le transfert de technologie et la capacité de production durable",
    mesure: [
      "La composante R de l'IVP opérationnel compte la part réinvestie dans la recherche et le développement.",
      "Dans chaque guichet, la recherche vise le niveau de maturité fixé par le TDR de chaque sujet, sur l'échelle TRL de 1 à 9 (grille GCL-TRL-2026-01), et, pour les sujets industriels, un Dossier technique d'industrialisation (DTI) provisoire ; pendant la seconde année, la solution retenue est portée jusqu'au lot pilote, puis débouche sur un contrat de sous-traitance.",
      "Lorsqu'aucune solution n'existe localement, le Guichet international met en relation le besoin avec un détenteur de technologie étranger et une MPME congolaise qui produira sous licence.",
    ],
    source: "TDR des 12 guichets, §8 ; dossier des contenus v7.5 (commande ferme, Guichet international) ; Loi n° 26/018, Art. 18.",
  },
  {
    titre: "5. La conformité, la qualité et la compétitivité",
    mesure: [
      "Le diagnostic IVP-MPME classe la MPME : A (85 et plus), B (60 à 84), C (35 à 59), D (moins de 35). L'Attestation GCL est délivrée une fois le niveau requis atteint ; elle ne remplace pas l'enregistrement auprès de l'ARSP.",
      "L'Indice de Solidité et de Fiabilité (ISF) note un fournisseur sur 100 : conformité, finances, capacité, exécution, valeur locale. Aucune décision défavorable ne repose sur le seul ISF, qui ne vaut jamais preuve d'une infraction.",
      "L'Indice d'intégrité et de transparence (IIT) écarte la corruption, les prête-noms et la fraude avant toute commande ferme : c'est un disjoncteur.",
      `Les calculateurs du coût complet de possession (TCO) comparent une offre locale et une offre importée au-delà du seul prix : transport, droits, délais, stocks, pannes, change, risques. ${TCO_INDICATIVE_NOTICE}.`,
    ],
    source: "Dossier des contenus v7.5 (fiches IVP-MPME, ISF, IIT, Argumentaire TCO) ; notes méthodologiques GCL-ISF-2026-01 et TCO version 2026.10.",
  },
];

export default function MethodeContenuLocalPage() {
  return (
    <>
      <PageHero
        title="Méthode du contenu local"
        lead="Le contenu local ne se résume pas à l'origine nationale d'une entreprise ou d'un produit."
        intro={
          <p>
            Cette page explique comment le Programme évalue le contenu local, avec quels outils et sur quels textes. Chaque
            élément renvoie à sa source ; les documents de méthode sont téléchargeables en bas de page.
          </p>
        }
      />

      <Section title="Le cadre légal">
        <div className="space-y-6">
          <Prose>
            <p>
              Le Programme s&apos;appuie sur la Loi n° 26/018 du 30 juin 2026 relative au contenu local, la Loi n° 26/017 du 30
              juin 2026 relative à la sous-traitance dans le secteur privé et la Loi n° 26/031 du 6 août 2026 relative à la
              recherche scientifique, technologique et à l&apos;innovation. Voici les dispositions sur lesquelles reposent ses
              principaux outils :
            </p>
          </Prose>
          <DataTable caption="Dispositions des Lois n° 26/017 et 26/018" headers={["Disposition", "Ce que dit la loi", "Ce que nous en faisons"]} rows={LAW_ROWS} />
          <Note>
            La régulation du contenu local est confiée à l&apos;ARSP pour le secteur privé et à l&apos;ARMP pour le secteur public (Loi n°
            26/018, Art. 5). Génération Contenu Local est une initiative privée d&apos;intérêt public : il ne délivre aucun agrément
            et ne se substitue ni à l&apos;ARSP ni à aucune autre autorité. Source : dossier des contenus v7.5 ; TDR des guichets, §3.
          </Note>
        </div>
      </Section>

      <Section title="Ce qui est évalué" muted layout="stack">
        <div className="grid gap-8 lg:grid-cols-2">
          {DIMENSIONS.map((d) => (
            <article key={d.titre} className="min-w-0 rounded-lg border border-border bg-surface p-6">
              <H3 className="text-xl">{d.titre}</H3>
              <BulletList className="mt-4 text-base" items={d.mesure} />
              <Note className="mt-4">Source : {d.source}</Note>
            </article>
          ))}
        </div>
      </Section>

      <Section title="La part congolaise réelle">
        <div className="space-y-5">
          <Prose>
            <p>
              Le Registre GCL de la propriété réelle des MPME, régi par le règlement GCL-RPR-2026-01, établit qui possède et
              contrôle réellement chaque MPME accompagnée : la chaîne complète de détention, la part congolaise réelle (51 % au
              moins, ou le seuil du secteur), la direction effective et le versement des dividendes.
            </p>
            <p>
              La MPME déclare sous serment ; la Cellule du Registre vérifie ; un Comité de recours examine les contestations. Le
              public voit une fiche sans aucun nom de personne ; un donneur d&apos;ordre ne voit le dossier complet que pour un
              marché précis, sous engagement de confidentialité, et la MPME en est informée.
            </p>
          </Prose>
          <RegistreNote />
          <Callout tone="primary">
            <p>Le Registre est un outil privé du Programme : ce n&apos;est ni un registre officiel ni un service de l&apos;État.</p>
          </Callout>
          <Note>
            Source : dossier des contenus v7.5, fiche RPR et cahier des charges du module (Loi n° 26/017, Art. 3 point 24, 6, 9 bis
            et 30 ter ; Loi n° 26/018, Art. 14 et 22).
          </Note>
        </div>
      </Section>

      <Section title="Ce que la méthode garantit et ce qu'elle ne fait pas" muted>
        <BulletList
          items={[
            "Les outils ISF et IIAC sont privés et indicatifs : les autorités n'ont pas accès à ces classeurs, qui ne doivent pas être confondus avec des instruments officiels de contrôle.",
            "Un score ne vaut jamais preuve d'une infraction et ne fonde pas seul une décision défavorable.",
            "Les calculateurs TCO sont fournis à titre indicatif, en attendant leur revue indépendante.",
            "Lorsque l'acheteur est une entité publique, l'attribution des marchés reste soumise aux procédures prévues par la législation sur les marchés publics.",
            "L'Attestation GCL ne remplace pas l'enregistrement auprès de l'ARSP, qui relève de chaque entreprise.",
          ]}
        />
        <Note className="mt-4">Sources : dossier des contenus v7.5 (outils intégrés) ; TDR des guichets, §3 ; Parcours MPME.</Note>
      </Section>

      <Section title="Documents de méthode à télécharger" illustration={<SideIllustration name="attestation" />}>
        <div className="space-y-6">
          <ul className="max-w-4xl divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {DOWNLOADS.map(({ key, title }) => {
              const doc = VALIDATED_DOCS[key] as { file: string; reference?: string; size: number };
              return (
                <li key={key}>
                  <a href={docHref(key)} download className="focus-ring group flex min-w-0 items-center gap-3 px-5 py-4 hover:bg-surface-muted/60">
                    <Download aria-hidden className="h-5 w-5 shrink-0 text-kicker" />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-medium text-foreground group-hover:underline">{title}</span>
                      <span className="block text-xs text-muted-foreground">{[doc.reference, "PDF", formatFileSize(doc.size)].filter(Boolean).join(" · ")}</span>
                    </span>
                  </a>
                </li>
              );
            })}
            <li>
              <a href={PUBLIC_FILES.noteMethodologiqueTco.href} download className="focus-ring group flex min-w-0 items-center gap-3 px-5 py-4 hover:bg-surface-muted/60">
                <Download aria-hidden className="h-5 w-5 shrink-0 text-kicker" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-sm font-medium text-foreground group-hover:underline">Note méthodologique des calculateurs TCO</span>
                  <span className="block text-xs text-muted-foreground">
                    {PUBLIC_FILES.noteMethodologiqueTco.version} · PDF · {PUBLIC_FILES.noteMethodologiqueTco.size}
                  </span>
                </span>
              </a>
            </li>
          </ul>
          <Note>
            Le règlement du Registre (GCL-RPR-2026-01) n&apos;est pas publié en téléchargement libre. Les textes des Lois n° 26/017,
            26/018 et 26/031 sont référencés dans les{" "}
            <Link href="/ressources#textes-de-reference" className="font-medium text-primary underline underline-offset-2">
              textes de référence
            </Link>
            .
          </Note>
          <CtaRow>
            <CtaLink href="/ressources" variant="outline">
              Toutes les ressources
            </CtaLink>
            <CtaLink href="/resultats" arrow>
              Résultats du Programme
            </CtaLink>
          </CtaRow>
        </div>
      </Section>
    </>
  );
}
