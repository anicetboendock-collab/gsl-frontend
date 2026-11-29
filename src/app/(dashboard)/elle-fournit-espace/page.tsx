"use client";

import Link from "next/link";
import {
  ArrowRight,
  Award,
  Briefcase,
  Calculator,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const PARCOURS_STEPS = [
  { num: 1, title: "Candidature & Diagnostic", desc: "Évaluation 23 critères et plan d'action individuel", status: "done", href: "/elle-fournit-espace/diagnostic" },
  { num: 2, title: "Clinique de conformité", desc: "RCCM, NIF, CNSS, attestation ARSP, quitus fiscal", status: "active", href: "/elle-fournit-espace/conformite" },
  { num: 3, title: "Académie Elle Fournit", desc: "Qualité, HSE, appels d'offres, prix de revient, trésorerie", status: "active", href: "/elle-fournit-espace/academie" },
  { num: 4, title: "Mentorat", desc: "Accompagnement par une femme cadre d'une grande entreprise", status: "active", href: "/elle-fournit-espace/academie" },
  { num: 5, title: "Groupements de fournisseuses", desc: "Consortiums pour atteindre les volumes des acheteurs", status: "pending", href: "/elle-fournit-espace/marche" },
  { num: 6, title: "Financement", desc: "Banques, FOGEC, FPI & Cash-Flow Direct (31 déc. 2027)", status: "pending", href: "/elle-fournit-espace/marche" },
  { num: 7, title: "Rencontres d'affaires", desc: "Bootcamp mars 2027 (Kolwezi & Kinshasa) et répertoire", status: "pending", href: "/elle-fournit-espace/marche" },
  { num: 8, title: "Premiers contrats", desc: "Suivi d'exécution et mesure d'impact Indice Genre", status: "pending", href: "/elle-fournit-espace/calculateur-tco" },
];

export default function ElleFournitOverviewPage() {
  const { user } = useSession();
  const isCoop = user?.id === "mock-elle-fournit-2";
  const isCatB = user?.id === "mock-elle-fournit-3";
  const reference = isCatB ? "EF27-000218" : isCoop ? "EF27-000189" : "EF27-000142";
  const categoryLabel = isCatB ? "Catégorie B · Jeune entrepreneure (18–35 ans)" : "Catégorie A · Entreprise de femmes (≥ 51 %)";
  const statusLabel = isCatB ? "Éligible" : isCoop ? "Diagnostiquée" : "Sélectionnée · Badge Elle Fournit";
  const bootcampSite = isCatB ? "Kinshasa (29 – 31 mars 2027)" : "Kolwezi, Lualaba (8 – 12 mars 2027)";

  return (
    <div className="space-y-6">
      {/* Bannière inspirée de l'affiche officielle Bootcamp Elle Fournit 2027 */}
      <section className="relative overflow-hidden rounded-2xl bg-[#0C1B33] text-white shadow-lg">
        {/* Bande tricolore GCL verticale à gauche (Jaune / Rouge / Bleu) */}
        <div className="absolute inset-y-0 left-0 flex w-2.5 flex-col" aria-hidden>
          <div className="flex-1 bg-[#F0C000]" />
          <div className="flex-1 bg-[#E80000]" />
          <div className="flex-1 bg-[#0050B8]" />
        </div>

        <div className="relative p-6 pl-8 sm:p-8 sm:pl-10">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F0C000]">
                <span>Génération Contenu Local présente le Bootcamp</span>
                <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-white">{reference}</span>
              </div>
              <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
                <span className="text-white">Elle </span>
                <span className="text-[#F0C000]">Fournit </span>
                <span className="text-[#5BA4F5]">2027</span>
              </h1>
              <p className="text-sm font-medium text-slate-200">
                SheSupplies Bootcamp 2027 · Femmes au cœur des chaînes d&apos;approvisionnement, pour une participation inclusive, équitable et responsable.
              </p>
              <blockquote className="border-l-4 border-[#F0C000] pl-4 text-sm italic text-slate-100">
                « La femme n&apos;est pas seulement bénéficiaire de l&apos;économie : elle en est fournisseur. »
              </blockquote>
            </div>

            <div className="shrink-0 rounded-xl border border-white/15 bg-white/5 p-4 backdrop-blur-sm lg:w-72">
              <p className="text-xs uppercase tracking-wide text-slate-300">Compte actif</p>
              <p className="mt-1 font-display text-base font-bold text-white">{user?.fullName ?? "Participante Elle Fournit"}</p>
              <p className="mt-1 text-xs text-[#F0C000]">{categoryLabel}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge tone="success">{statusLabel}</Badge>
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-200">
                <MapPin className="h-3.5 w-3.5 text-[#5BA4F5]" aria-hidden />
                {bootcampSite}
              </p>
            </div>
          </div>

          {/* 4 piliers du Bootcamp (fidèle à l'affiche) */}
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { title: "Ateliers acheteurs", sub: "Buyer workshops · 8 – 12 mars 2027" },
              { title: "Ateliers fournisseuses", sub: "Supplier workshops · Clinique & Académie" },
              { title: "Rencontres d'affaires", sub: "B2B meetings · Kolwezi & Kinshasa" },
              { title: "Engagements Elle Fournit", sub: "SheSupplies Commitments · Indice Genre" },
            ].map((item) => (
              <div key={item.title} className="rounded-lg border border-white/15 bg-white/5 px-3.5 py-2.5">
                <p className="text-sm font-semibold text-white">{item.title}</p>
                <p className="mt-0.5 text-xs text-slate-300">{item.sub}</p>
              </div>
            ))}
          </div>

          {/* Dates clés */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4 text-xs text-slate-200">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4 text-[#F0C000]" aria-hidden />
                <strong>Kolwezi :</strong> 8 – 12 mars 2027
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4 text-[#5BA4F5]" aria-hidden />
                <strong>Kinshasa :</strong> 29 – 31 mars 2027
              </span>
              <span>
                <strong>Candidatures :</strong> 20 nov. 2026 – 5 févr. 2027
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[#F0C000]">
              <Phone className="h-3.5 w-3.5" aria-hidden />
              Assistance : +243 829 990 005
            </span>
          </div>
        </div>
      </section>

      {/* Parcours en 8 étapes (Annexe A, Bloc 3) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" aria-hidden />
            Votre parcours Elle Fournit en 8 étapes
          </CardTitle>
          <CardDescription>
            Parcours distinct du Parcours MPME : accompagnement complet pendant un an, du premier diagnostic jusqu&apos;aux premiers contrats.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PARCOURS_STEPS.map((step) => (
              <Link
                key={step.num}
                href={step.href}
                className="group flex flex-col justify-between rounded-xl border border-border bg-surface p-4 transition hover:border-primary/50 hover:bg-surface-muted/40"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0C1B33] text-xs font-bold text-[#F0C000]">
                      {step.num}
                    </span>
                    {step.status === "done" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-label="Terminé" />
                    ) : step.status === "active" ? (
                      <Badge tone="primary">En cours</Badge>
                    ) : (
                      <Badge tone="muted">À venir</Badge>
                    )}
                  </div>
                  <h3 className="mt-2.5 text-sm font-semibold text-foreground group-hover:text-primary">{step.title}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">{step.desc}</p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary">
                  Ouvrir <ArrowRight className="h-3 w-3" aria-hidden />
                </span>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Accès rapides aux modules de l'espace participante */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileCheck2 className="h-4 w-4 text-primary" aria-hidden />
              Candidature & Propriété réelle
            </CardTitle>
            <CardDescription>Formulaire GCL-EF-FORM-2026-01 (lutte contre les prête-noms)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Vérification de la détention (≥ 51 %), de la direction et du contrôle effectifs par des femmes.
            </p>
            <Link href="/elle-fournit-espace/candidature" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
              Gérer ma candidature et ma déclaration <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardCheck className="h-4 w-4 text-primary" aria-hidden />
              Diagnostic GCL-EF-CL-2026-02
            </CardTitle>
            <CardDescription>23 critères · 5 axes pondérés · Plan d&apos;action</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Score automatique sur 100 et classification (Prête à fournir ≥ 70, En consolidation, À accompagner, Démarrage).
            </p>
            <Link href="/elle-fournit-espace/diagnostic" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
              Ouvrir la grille de diagnostic <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden />
              Clinique de conformité
            </CardTitle>
            <CardDescription>RCCM, NIF, CNSS, attestation ARSP, quitus fiscal</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Suivez l&apos;obtention de chaque pièce exigée par les acheteurs et prenez rendez-vous avec la clinique.
            </p>
            <Link href="/elle-fournit-espace/conformite" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
              Voir mes pièces et rendez-vous <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-4 w-4 text-primary" aria-hidden />
              Académie & Mentorat
            </CardTitle>
            <CardDescription>7 modules certifiants & binôme cadre d&apos;entreprise</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Qualité, HSE, appels d&apos;offres, prix de revient, trésorerie, numérique, santé et sécurité des femmes.
            </p>
            <Link href="/elle-fournit-espace/academie" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
              Accéder à l&apos;Académie et à ma mentore <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Briefcase className="h-4 w-4 text-primary" aria-hidden />
              Groupements, Opportunités & Répertoire
            </CardTitle>
            <CardDescription>Consultations réservées, contrats & Cash-Flow Direct</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Répondez aux consultations des acheteurs signataires et configurez votre fiche au répertoire des fournisseuses.
            </p>
            <Link href="/elle-fournit-espace/marche" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
              Explorer les opportunités <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Calculator className="h-4 w-4 text-primary" aria-hidden />
              Calculateur TCO & Indice Genre
            </CardTitle>
            <CardDescription>Classeurs GCL-EF-CL-2026-03 & GCL-EF-CL-2026-01</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Simulez votre compétitivité en coût total de possession (11 postes) et les points gagnés à l&apos;Indice Genre.
            </p>
            <Link href="/elle-fournit-espace/calculateur-tco" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
              Lancer le calculateur TCO <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
