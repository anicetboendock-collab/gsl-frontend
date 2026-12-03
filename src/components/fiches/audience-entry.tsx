import Link from "next/link";
import { Search } from "lucide-react";
import { serverApi, ServerApiNotFound, type GuichetSummary } from "@/lib/server-api";
import { FORMS, inscriptionHref } from "@/lib/public-links";
import { CtaLink, CtaRow, Note, Section } from "@/components/public/ui";
import { DeposerVerrouLink } from "@/components/public/deposer-verrou-link";
import type { Referentiels } from "@/lib/sujets";

/**
 * Entrée par public (analyse du 9 novembre 2026, §6 et §9) : un appel à l'action principal vers le parcours du public,
 * puis la recherche des besoins filtrée par secteur (guichet), région (province), type de besoin (nature) et niveau.
 * Les filtres soumettent au catalogue public des sujets (/sujets, paramètres qu'il lit déjà) ; module Sujets fermé :
 * recherche par guichet dans les verrous publiés (/verrous), sans lien vers le catalogue.
 */
export type Audience = "mpme" | "entreprise" | "etudiant" | "laboratoire" | "investisseur";

const PATHS: Record<Audience, { steps: string[]; /** Étapes tant que le catalogue des sujets n'est pas consultable. */ stepsSansSujets?: string[]; primary: { href: string; label: string } | "verrou"; defaults?: { nature?: string; niveau?: string } }> = {
  mpme: {
    steps: ["Choisir un secteur", "Consulter les besoins des acheteurs", "Évaluer les exigences", "Identifier vos écarts de capacité", "Accéder à un accompagnement ou à une opportunité"],
    primary: { href: inscriptionHref("pme"), label: "Commencer le Parcours MPME" },
    defaults: { nature: "PROTOTYPE_PILOTE" },
  },
  entreprise: {
    steps: ["Choisir votre secteur", "Vérifier les besoins déjà publiés", "Valider un sujet ou déposer un verrou", "Suivre les solutions et les fournisseurs préparés"],
    stepsSansSujets: ["Choisir votre secteur", "Vérifier les besoins déjà publiés", "Déposer un verrou", "Suivre les solutions et les fournisseurs préparés"],
    primary: "verrou",
  },
  etudiant: {
    steps: ["Choisir un secteur", "Consulter les verrous et les sujets", "Lire le cahier des charges", "Candidater avec votre directeur de mémoire"],
    stepsSansSujets: ["Choisir un secteur", "Consulter les verrous publiés", "Candidater avec votre directeur de mémoire"],
    primary: { href: inscriptionHref("etudiant"), label: "Candidater" },
    defaults: { nature: "ETUDE" },
  },
  laboratoire: {
    steps: ["Choisir un secteur", "Consulter les verrous et les sujets", "Proposer un encadrement ou un accueil en laboratoire"],
    stepsSansSujets: ["Choisir un secteur", "Consulter les verrous publiés", "Proposer un encadrement ou un accueil en laboratoire"],
    primary: { href: inscriptionHref("professeur"), label: "Devenir encadreur" },
  },
  investisseur: {
    steps: ["Choisir un secteur", "Consulter les besoins confirmés par des acheteurs", "Suivre les résultats du Programme", "Rencontrer notre équipe"],
    primary: { href: FORMS.rendezVousInvestisseur, label: "Prendre rendez-vous" },
    defaults: { niveau: "LOURD" },
  },
};

/** `"ferme"` : module Sujets fermé (404). `"panne"` : lecture impossible, sans rien dire de son ouverture. */
async function loadReferentiels(): Promise<Referentiels | "ferme" | "panne"> {
  try {
    return await serverApi<Referentiels>("/sujets/referentiels");
  } catch (error) {
    return error instanceof ServerApiNotFound ? "ferme" : "panne";
  }
}

/**
 * Note GCL-SITE-2026-11-COR, section 3.4 : le guichet GCL-DSEC n'est jamais listé comme les autres (pas de recherche en
 * ligne), mais il figure dans la liste avec sa mention, pour que les 12 codes soient affichés.
 */
const DSEC_LABEL = "GCL-DSEC · Défense, sécurité et ingénierie tactique";
const DSEC_MENTION =
  "Pour les sujets de ce guichet, contactez l'Incubateur ou le Ministère de la Défense nationale pour les dispositions particulières.";

function DsecOption() {
  return <option disabled>{DSEC_LABEL} (dispositions particulières)</option>;
}

function DsecNote({ className }: { className?: string }) {
  return (
    <p className={className ?? "text-sm text-muted-foreground"} data-testid="dsec-mention">
      <strong className="font-semibold text-foreground">{DSEC_LABEL}.</strong> {DSEC_MENTION}
    </p>
  );
}

const SELECT = "focus-ring h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-3 text-sm";

export async function AudienceEntry({ audience }: { audience: Audience }) {
  const path = PATHS[audience];
  const [lecture, guichets] = await Promise.all([loadReferentiels(), serverApi<GuichetSummary[]>("/guichets").catch(() => [] as GuichetSummary[])]);
  const refs = typeof lecture === "string" ? null : lecture;
  const steps = refs ? path.steps : (path.stepsSansSujets ?? path.steps);
  const publicGuichets = guichets.filter((g) => !g.isSensitive);

  return (
    <Section title="Votre parcours" layout="stack" tone="white">
      <div className="space-y-8">
        <ol className="flex max-w-5xl flex-wrap gap-2" aria-label="Étapes du parcours">
          {steps.map((step, i) => (
            <li key={step} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-background px-4 text-sm">
              <span aria-hidden className="font-semibold text-kicker">{i + 1}</span> {step}
            </li>
          ))}
        </ol>
        <CtaRow>
          {path.primary === "verrou" ? (
            <DeposerVerrouLink />
          ) : (
            <CtaLink href={path.primary.href} arrow>
              {path.primary.label}
            </CtaLink>
          )}
          <CtaLink href="/guichets" variant="outline">
            Explorer les guichets
          </CtaLink>
          {audience === "investisseur" && (
            <CtaLink href="/resultats" variant="outline">
              Résultats du Programme
            </CtaLink>
          )}
        </CtaRow>

        {refs ? (
          <form method="get" action="/sujets" aria-label="Trouver un besoin d'acheteur" className="grid max-w-5xl gap-4 rounded-lg border border-border bg-background p-5 sm:grid-cols-2 lg:grid-cols-5">
            <p className="font-display text-lg font-bold text-foreground sm:col-span-2 lg:col-span-5">Trouver un besoin d&apos;acheteur</p>
            <div className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor={`ae-${audience}-guichet`} className="text-sm font-medium">
                Secteur
              </label>
              <select id={`ae-${audience}-guichet`} name="guichet" defaultValue="" className={SELECT}>
                <option value="">Tous les guichets</option>
                {refs.guichets
                  .filter((g) => !g.isSensitive)
                  .map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.value} · {g.label}
                    </option>
                  ))}
                <DsecOption />
              </select>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor={`ae-${audience}-province`} className="text-sm font-medium">
                Région
              </label>
              <select id={`ae-${audience}-province`} name="province" defaultValue="" className={SELECT}>
                <option value="">Toutes les provinces</option>
                {refs.provinces.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor={`ae-${audience}-nature`} className="text-sm font-medium">
                Type de besoin
              </label>
              <select id={`ae-${audience}-nature`} name="nature" defaultValue={path.defaults?.nature ?? ""} className={SELECT}>
                <option value="">Tous</option>
                {refs.natures.map((n) => (
                  <option key={n.value} value={n.value}>
                    {n.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor={`ae-${audience}-niveau`} className="text-sm font-medium">
                Niveau d&apos;investissement
              </label>
              <select id={`ae-${audience}-niveau`} name="niveau" defaultValue={path.defaults?.niveau ?? ""} className={SELECT}>
                <option value="">Tous</option>
                {refs.niveaux.map((n) => (
                  <option key={n.value} value={n.value}>
                    {n.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button type="submit" className="focus-ring inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-700">
                <Search aria-hidden className="h-4 w-4" /> Rechercher
              </button>
            </div>
            <DsecNote className="text-sm text-muted-foreground sm:col-span-2 lg:col-span-5" />
            <Note className="sm:col-span-2 lg:col-span-5">
              Chaque fiche indique si le besoin est confirmé par un acheteur ou s&apos;il reste une piste à confirmer. Les échéances
              figurent sur les verrous publiés.{" "}
              <Link href="/verrous" className="font-medium not-italic text-primary underline underline-offset-2">
                Voir les verrous publiés
              </Link>
            </Note>
          </form>
        ) : (
          <form method="get" action="/verrous" aria-label="Trouver un besoin d'acheteur" className="flex max-w-4xl flex-wrap items-end gap-4 rounded-lg border border-border bg-background p-5">
            {/* Note COR, section 8 : titre distinct du libellé du champ (plus de « … par secteur * Tous les guichets »). */}
            <p className="w-full font-display text-lg font-bold text-foreground">Trouver un besoin d&apos;acheteur</p>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:max-w-md">
              <label htmlFor={`ae-${audience}-verrous`} className="text-sm font-medium">
                Secteur
              </label>
              <select id={`ae-${audience}-verrous`} name="guichet" defaultValue="" className={SELECT}>
                <option value="">Tous les guichets</option>
                {publicGuichets.map((g) => (
                  <option key={g.id} value={g.slug}>
                    {g.code} · {g.name}
                  </option>
                ))}
                <DsecOption />
              </select>
            </div>
            <button type="submit" className="focus-ring inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-700">
              <Search aria-hidden className="h-4 w-4" /> Voir les verrous
            </button>
            <DsecNote className="w-full text-sm text-muted-foreground" />
            <Note className="w-full">
              {lecture === "ferme"
                ? "Le catalogue des sujets n'est pas encore ouvert sur la plateforme : en attendant, la recherche porte sur les verrous publiés."
                : "Le catalogue des sujets n'a pas pu être consulté pour le moment : la recherche porte sur les verrous publiés."}
            </Note>
          </form>
        )}
      </div>
    </Section>
  );
}
