import type { Metadata } from "next";
import Link from "next/link";
import { Download, FileText } from "lucide-react";
import { pageMetadata } from "@/lib/seo";
import { canalParam, withCanal } from "@/lib/canal-public";
import {
  GUICHET_BREVETS_PATH,
  RESERVE_CANDIDATURE_PATH,
  RESERVE_DOCUMENTS,
  RESERVE_PATH,
  formatFileSize,
  type PublishedFile,
} from "@/lib/guichet-brevets";
import { BulletList, Callout, CtaLink, CtaRow, PageHero, Prose, Section } from "@/components/public/ui";
import { PageCanalRecorder } from "@/components/guichet-brevets/canal-recorder";

/**
 * Page « Réserve des ingénieurs du transfert technologique » (note GCL-SITE-2026-11-RIT, chapitre 1 et annexe A, texte
 * repris mot pour mot et dans l'ordre). Sous-page du Guichet Brevets Clé en Main. Seul point de dépôt des dossiers :
 * bouton « Je candidate » vers le formulaire en ligne. Adresse des QR codes de la Réserve
 * (/reserve-ingenieurs?canal=NC-RIT, AP-RIT, LT-RIT, DEV-RIT) : répond avec ou sans paramètre ; le canal suit le
 * candidat vers le formulaire.
 */
export const metadata: Metadata = pageMetadata({
  title: "Réserve des ingénieurs du transfert technologique",
  description:
    "Ingénieurs, techniciens et spécialistes congolais : préparez-vous à maîtriser les technologies qui arrivent au Congo. Ouverture le 30 novembre 2026 ; candidature gratuite, uniquement en ligne.",
  path: RESERVE_PATH,
});

function DownloadButton({ file, label, testId }: { file: PublishedFile; label: string; testId: string }) {
  const format = file.format === "PDF" ? "PDF" : "Word";
  return (
    <a
      href={file.href}
      download={file.file}
      data-testid={testId}
      className="focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-foreground/25 px-5 py-2.5 text-center text-[0.9375rem] font-semibold text-foreground hover:border-foreground/60 hover:bg-foreground/[0.04]"
    >
      {file.format === "PDF" ? <FileText aria-hidden className="h-4 w-4" /> : <Download aria-hidden className="h-4 w-4" />}
      {label}
      <span className="text-sm font-normal text-muted-foreground">
        ({format}, {formatFileSize(file.size)})
      </span>
    </a>
  );
}

export default async function ReserveIngenieursPage({ searchParams }: { searchParams: Promise<{ canal?: string | string[] }> }) {
  const canal = canalParam((await searchParams).canal);
  const letterLink = (
    <a
      href={RESERVE_DOCUMENTS.lettre.href}
      download={RESERVE_DOCUMENTS.lettre.file}
      className="font-medium text-primary underline underline-offset-2"
    >
      modèle de lettre à télécharger
    </a>
  );

  return (
    <div data-testid="reserve-ingenieurs">
      <PageCanalRecorder page="reserveIngenieurs" />
      <nav aria-label="Fil d'Ariane" className="bg-background">
        <ol className="container flex flex-wrap items-center gap-x-2 gap-y-1 pt-6 text-sm text-muted-foreground">
          <li>
            <Link href="/" className="focus-ring rounded hover:text-foreground hover:underline">
              Accueil
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href={GUICHET_BREVETS_PATH} className="focus-ring rounded text-primary hover:underline">
              Guichet Brevets Clé en Main
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="text-foreground">
            Réserve des ingénieurs
          </li>
        </ol>
      </nav>

      <PageHero
        title="Réserve des ingénieurs du transfert technologique"
        lead="Ingénieurs, techniciens et spécialistes congolais : préparez-vous à maîtriser les technologies qui arrivent au Congo."
        intro={
          <p>
            Les lois de 2026 sur le contenu local et la sous-traitance, et les partenariats signés par la RDC, prévoient des
            transferts de technologies. Mais une technologie ne se transfère pas à un pays : elle se transfère à des ingénieurs.
            La Réserve recense, vérifie et prépare dès aujourd&apos;hui les ingénieurs congolais qui partiront se former chez les
            détenteurs de technologies, puis les mettront en œuvre dans des entreprises congolaises.
          </p>
        }
      />

      <Section id="conditions" title="Les conditions" muted>
        <BulletList
          items={[
            "Être de nationalité congolaise, au pays ou dans la diaspora.",
            "Être diplômé dans une discipline technique ou scientifique.",
            <>Être recommandé par une PME congolaise ({letterLink}).</>,
            "Maîtriser le français et s'engager à présenter un TOEFL iBT d'au moins 4,0 sur 6 avant le départ en formation. Aucun score n'est demandé à l'inscription : préparez-vous dès maintenant.",
            "Accepter les engagements : 24 mois de service au Congo après la formation, cinq techniciens à former à son tour.",
          ]}
        />
      </Section>

      <Section id="dates" title="Dates">
        <Callout tone="primary">
          <p>
            Ouverture : 30 novembre 2026. Première vague : dossiers complets reçus avant le 31 janvier 2027. Appel ouvert en
            continu. Candidature gratuite, uniquement en ligne.
          </p>
        </Callout>
      </Section>

      <Section id="candidater" muted>
        <CtaRow>
          <CtaLink href={withCanal(RESERVE_CANDIDATURE_PATH, canal)} arrow>
            Je candidate
          </CtaLink>
          <DownloadButton file={RESERVE_DOCUMENTS.appel} label="Télécharger l'appel à candidatures" testId="reserve-appel" />
          <DownloadButton file={RESERVE_DOCUMENTS.lettre} label="Télécharger le modèle de lettre de la PME" testId="reserve-lettre" />
          <DownloadButton file={RESERVE_DOCUMENTS.noteCadrage} label="Lire la note de cadrage" testId="reserve-note-cadrage" />
        </CtaRow>
      </Section>

      <section className="border-t border-border bg-background py-10" aria-label="Mention">
        <div className="container">
          <Prose>
            <p className="text-sm text-muted-foreground" data-testid="reserve-mention">
              Personne n&apos;est autorisé à demander de l&apos;argent au nom du Programme. Une recommandation fausse ou achetée
              entraîne le rejet de la candidature et l&apos;exclusion de la PME.
            </p>
          </Prose>
        </div>
      </section>
    </div>
  );
}
