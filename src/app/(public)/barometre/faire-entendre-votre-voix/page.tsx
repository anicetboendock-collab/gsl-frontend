import type { Metadata } from "next";
import Link from "next/link";
import { Container, SectionHeading } from "@/components/ui/misc";
import { serverApi } from "@/lib/server-api";
import { pageMetadata } from "@/lib/seo";
import { BAROMETRE } from "@/lib/barometre";
import { GrievanceForm } from "@/components/doleances/grievance-form";
import { Section } from "@/components/public/ui";
import { BarometreNav, EthicsLink, ProgrammeRoleCallout } from "@/components/barometre/barometre-blocks";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";

/**
 * « Faire entendre votre voix » (note GCL-SITE-2026-11-BAR, sections 3 et 4) : l'ancien formulaire « Déposer une
 * doléance » (/doleances, redirigé ici en 301), renommé. Sans compte, un code de suivi par signalement ; aucun
 * signalement individuel ni aucune identité n'est publié.
 */
export const metadata: Metadata = pageMetadata({
  title: "Faire entendre votre voix",
  description:
    "Baromètre citoyen : signalez une mauvaise pratique, une promesse non tenue ou un problème vécu près d'un site, ou saluez une bonne pratique. Sans compte, gratuitement, avec un code de suivi.",
  path: BAROMETRE.voix,
});

export default async function FaireEntendreVotreVoixPage() {
  // API injoignable : le formulaire reste ouvrable en saisie libre, et l'absence de la liste est annoncée.
  const concessions = await serverApi<{ id: string; name: string; territory: string }[]>("/doleances/concessions").catch(() => null);
  return (
    <>
      <BarometreNav current={BAROMETRE.voix} />
      <Container className="py-16">
        <SectionHeading
          level={1}
          eyebrow="Baromètre citoyen"
          title="Faire entendre votre voix"
          description="Sans créer de compte, gratuitement. Vous recevez un code de suivi. Le Programme transmet votre message à l'entreprise concernée, lui demande une réponse et suit le dossier. Les réponses des entreprises comptent dans leur Licence sociale d'opérer."
        />
        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_320px]">
          <div className="min-w-0 space-y-4">
            {!concessions && (
              <ServiceUnavailable>La liste des entreprises et sites enregistrés est momentanément indisponible.</ServiceUnavailable>
            )}
            <GrievanceForm concessions={concessions ?? []} />
          </div>
          <aside className="space-y-4 text-sm text-muted-foreground" data-testid="barometre-aside">
            <p>
              <strong className="text-foreground">Vos coordonnées sont facultatives</strong> et chiffrées : elles ne sont jamais
              affichées, ni à l&apos;entreprise ni publiquement.
            </p>
            <p>
              Pour un signalement de corruption, ou si vous craignez des représailles, utilisez le <EthicsLink /> plutôt que ce
              formulaire.
            </p>
            <p>
              Vous avez déjà un code ?{" "}
              <Link href={BAROMETRE.suivi} className="font-medium text-primary hover:underline">
                Suivre mon dossier
              </Link>
            </p>
          </aside>
        </div>
      </Container>

      <Section id="parcours" title="Le parcours de votre signalement" muted>
        <ol className="max-w-[65ch] list-decimal space-y-4 pl-6 text-[1.0625rem] leading-[1.7] text-foreground/90 marker:font-semibold marker:text-kicker">
          <li>
            Vous déposez votre signalement, avec ou sans vos coordonnées. Vous recevez aussitôt un code de suivi : gardez-le.
          </li>
          <li>Le Programme l&apos;examine pour s&apos;assurer qu&apos;il concerne bien une entreprise et des faits précis.</li>
          <li>
            Il le transmet à l&apos;entreprise concernée, sans jamais révéler votre identité, et lui demande une réponse motivée.
          </li>
          <li>
            Vous suivez votre dossier à tout moment avec votre code : réception, transmission, réponse de l&apos;entreprise,
            clôture.
          </li>
          <li>
            Votre signalement est compté dans les indicateurs du Baromètre, avec la manière dont l&apos;entreprise y a répondu.
          </li>
        </ol>
        <div className="mt-10">
          <ProgrammeRoleCallout />
        </div>
      </Section>
    </>
  );
}
