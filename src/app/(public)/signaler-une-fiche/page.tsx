import type { Metadata } from "next";
import Link from "next/link";
import { contactHref } from "@/lib/public-links";
import { FormPage } from "@/components/public-forms/page-layout";
import { FicheReportForm } from "@/components/fiches/report-form";

/**
 * « Signaler une fiche obsolète ou erronée » (analyse du 9 novembre 2026, §7). Ouvert depuis les fiches des guichets,
 * les verrous publiés et les fiches des sujets (`?page=/sujets/<code>`). `motif=QUESTION` : « Écrire au responsable du
 * guichet », même routage (responsable de suivi du guichet, sinon l'Incubateur).
 */
export const metadata: Metadata = {
  title: "Signaler une fiche obsolète ou erronée",
  description:
    "Une information d'un guichet, d'un sujet ou d'un verrou n'est plus à jour ou paraît inexacte ? Signalez-la : elle est transmise au responsable de la fiche.",
  robots: { index: false },
};

interface Props {
  searchParams: Promise<Record<string, string | undefined>>;
}

function safePath(value: string | undefined): string {
  return value && /^\/(?!\/)/.test(value) ? value.slice(0, 300) : "";
}

function safeUuid(value: string | undefined): string | undefined {
  return value && /^[0-9a-f-]{36}$/i.test(value) ? value : undefined;
}

export default async function SignalerUneFichePage({ searchParams }: Props) {
  const params = await searchParams;
  const question = params.motif === "QUESTION";
  return (
    <FormPage
      title={question ? "Écrire au responsable du guichet" : "Signaler une fiche obsolète ou erronée"}
      intro={
        question ? (
          <p>
            Votre message est transmis au responsable de suivi du guichet ou, s&apos;il n&apos;est pas encore désigné, à
            l&apos;Incubateur Génération Contenu Local.
          </p>
        ) : (
          <p>
            Une information n&apos;est plus à jour, paraît inexacte ou un document est inaccessible ? Indiquez la page et ce qui
            ne va pas : votre signalement est transmis au responsable de la fiche, qui la vérifie et la corrige si nécessaire.
          </p>
        )
      }
      aside={
        <>
          <p>Votre nom et votre courriel sont facultatifs. Ils servent seulement à vous répondre.</p>
          <p>
            Pour signaler un abus ou une demande d&apos;argent au nom du Programme, utilisez le{" "}
            <Link href={contactHref("abus")} className="font-medium text-primary underline underline-offset-2">
              formulaire de contact
            </Link>
            .
          </p>
        </>
      }
    >
      <FicheReportForm page={safePath(params.page)} problemId={safeUuid(params.verrou)} question={question} />
    </FormPage>
  );
}
