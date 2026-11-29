import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, Flag, LogIn, Users } from "lucide-react";
import { ServerApiNotFound, serverApi } from "@/lib/server-api";
import { pageMetadata } from "@/lib/seo";
import { Section } from "@/components/public/ui";
import { CahierView, HorsLigne, StatutBadge, SujetMeta } from "@/components/sujets/display";
import { Badge } from "@/components/ui/badge";
import { signalerHref } from "@/lib/fiches";
import { formatUsd, recueilLink, type Indicateurs, type SujetDetail } from "@/lib/sujets";

/**
 * Fiche publique d'un sujet (GCL-SPEC-VAL-2026-01 §4.1, scénarios 1 et 2) : cahier des charges complet de la version
 * courante, statut, indicateurs (validations sans nom sauf accord), lien vers la page du recueil PDF. Aucun bouton de
 * validation ni aucune donnée confidentielle pour un visiteur : la validation se fait dans le tableau de bord.
 */

interface Props {
  params: Promise<{ code: string }>;
}

async function load(code: string) {
  try {
    const [sujet, indicateurs] = await Promise.all([
      serverApi<SujetDetail>(`/sujets/${encodeURIComponent(code)}`),
      serverApi<Indicateurs>(`/sujets/${encodeURIComponent(code)}/indicateurs`),
    ]);
    return { sujet, indicateurs };
  } catch (error) {
    if (error instanceof ServerApiNotFound) notFound();
    throw error;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  try {
    const sujet = await serverApi<SujetDetail>(`/sujets/${encodeURIComponent(code)}`);
    return pageMetadata({
      title: `${sujet.code} : ${sujet.titre}`,
      description: `${sujet.statutLabel}. Apport de l'Incubateur : ${formatUsd(sujet.apportUsd)}.`,
      path: `/sujets/${sujet.code}`,
    });
  } catch {
    return { title: "Sujet introuvable", robots: { index: false } };
  }
}

export default async function SujetPage({ params }: Props) {
  const { code } = await params;
  const { sujet, indicateurs } = await load(code);
  const recueil = recueilLink(sujet);

  return (
    <Section layout="stack">
      <nav aria-label="Fil d'Ariane" className="mb-6 text-sm">
        <Link href="/sujets" className="focus-ring rounded text-primary hover:underline">
          Catalogue des sujets
        </Link>
      </nav>
      <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          <header className="space-y-3">
            <SujetMeta sujet={sujet} />
            <h1 className="font-display text-2xl font-bold leading-tight text-heading sm:text-3xl">{sujet.titre}</h1>
            <div className="flex flex-wrap gap-2">
              <StatutBadge sujet={sujet} />
              {sujet.institutionRequise && <Badge tone="warning">Validation institutionnelle requise</Badge>}
              {indicateurs.proposition && <Badge tone="primary">{indicateurs.proposition}</Badge>}
            </div>
          </header>
          {indicateurs.procedureHorsLigne && <HorsLigne texte={indicateurs.procedureHorsLigne} />}
          {sujet.cahier ? <CahierView cahier={sujet.cahier} /> : <p>Cahier des charges à paraître.</p>}
          {sujet.lot5Detaille && <p className="text-sm text-muted-foreground">Cahier détaillé (Lot 5) à paraître.</p>}
        </div>
        <aside className="space-y-4">
          <div className="rounded-lg border border-border bg-surface p-5">
            <h2 className="font-display text-base font-semibold">Apport de l&apos;Incubateur</h2>
            <p className="mt-1 text-2xl font-bold text-primary">{formatUsd(sujet.apportUsd)}</p>
            <p className="mt-1 text-xs text-muted-foreground">Engagé dès la validation, dans la limite des ressources de l&apos;exercice.</p>
          </div>
          <div className="rounded-lg border border-border bg-surface p-5">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold">
              <Users aria-hidden className="h-4 w-4 text-primary" />
              Indicateurs
            </h2>
            <ul className="mt-2 space-y-1 text-sm">
              <li>
                {indicateurs.validations} validation{indicateurs.validations > 1 ? "s" : ""} vérifiée{indicateurs.validations > 1 ? "s" : ""}
              </li>
              {indicateurs.mentions.map((m, i) => (
                <li key={i} className="text-muted-foreground">
                  {m}
                </li>
              ))}
              {indicateurs.mpmeCapables !== null && <li>{indicateurs.mpmeCapables} MPME ou start-up capables</li>}
              {indicateurs.etudiantsInteresses !== null && <li>{indicateurs.etudiantsInteresses} étudiants-chercheurs intéressés</li>}
            </ul>
          </div>
          {recueil && (
            <a href={recueil.href} className="focus-ring flex items-center gap-2 rounded-lg border border-border bg-surface p-4 text-sm font-medium text-primary hover:bg-surface-muted">
              <BookOpen aria-hidden className="h-4 w-4" />
              {recueil.label}
            </a>
          )}
          {!sujet.horsLigne && (
            <Link
              href={`/connexion?next=${encodeURIComponent(`/entreprise/sujets/${sujet.code}`)}`}
              className="focus-ring flex items-center gap-2 rounded-lg border border-border bg-surface p-4 text-sm font-medium hover:bg-surface-muted"
            >
              <LogIn aria-hidden className="h-4 w-4" />
              Entreprise ou institution : connectez-vous pour donner votre avis
            </Link>
          )}
          <Link
            href={signalerHref(`/sujets/${sujet.code}`)}
            className="focus-ring inline-flex min-h-11 items-center gap-1.5 rounded text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            <Flag aria-hidden className="h-3.5 w-3.5" />
            Signaler une erreur sur cette fiche
          </Link>
        </aside>
      </div>
    </Section>
  );
}
