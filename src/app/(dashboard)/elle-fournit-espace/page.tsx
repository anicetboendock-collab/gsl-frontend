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
    <div className="space-y-7">
      {/* Bannière purement féminine, dans le même langage graphique que les pages publiques Elle Fournit (ef-ui.tsx) */}
      <section className="relative overflow-hidden rounded-3xl border border-[#f3a6c2] bg-gradient-to-br from-[#fff4f8] via-[#ffe6f0] to-[#f3e8fd] text-[#3d1b32] shadow-[0_12px_36px_rgba(214,51,108,0.12)]">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#f7a8c6]/30 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-20 -left-16 h-60 w-60 rounded-full bg-[#d9c4f5]/40 blur-3xl" />

        <div className="relative p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#a61e55]">
                <span aria-hidden className="text-[#d6336c]">✿</span>
                <span>Génération Contenu Local présente le Bootcamp</span>
                <span className="rounded-full border border-[#f3a6c2] bg-white/85 px-3 py-0.5 font-mono text-[#a61e55]">{reference}</span>
              </div>
              <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
                <span className="text-[#d6336c]">Elle </span>
                <span className="text-[#a61e55]">Fournit </span>
                <span className="text-[#8a3fb8]">2027</span>
              </h1>
              <p className="text-sm font-medium leading-relaxed text-[#3d1b32]/85">
                SheSupplies Bootcamp 2027 · Femmes au cœur des chaînes d&apos;approvisionnement, pour une participation inclusive, équitable et responsable.
              </p>
              <blockquote className="rounded-2xl border-l-4 border-[#d6336c] bg-white/70 px-4 py-2.5 text-sm italic text-[#a61e55]">
                « La femme n&apos;est pas seulement bénéficiaire de l&apos;économie : elle en est fournisseur. »
              </blockquote>
            </div>

            <div className="shrink-0 rounded-3xl border border-[#f3c4d7] bg-white/90 p-5 shadow-[0_6px_20px_rgba(214,51,108,0.10)] lg:w-72">
              <p className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-[#7a4a64]">✿ Compte actif</p>
              <p className="mt-1 font-display text-lg font-bold text-[#3d1b32]">{user?.fullName ?? "Participante Elle Fournit"}</p>
              <p className="mt-1 text-xs font-semibold text-[#a61e55]">{categoryLabel}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge tone="primary">{statusLabel}</Badge>
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-[#7a4a64]">
                <MapPin className="h-3.5 w-3.5 text-[#d6336c]" aria-hidden />
                {bootcampSite}
              </p>
            </div>
          </div>

          {/* 4 piliers du Bootcamp (Blush / Lilac alternés comme ef-ui.tsx) */}
          <div className="mt-6 grid auto-rows-fr gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { title: "Ateliers acheteurs", sub: "Buyer workshops · 8 – 12 mars 2027" },
              { title: "Ateliers fournisseuses", sub: "Supplier workshops · Clinique & Académie" },
              { title: "Rencontres d'affaires", sub: "B2B meetings · Kolwezi & Kinshasa" },
              { title: "Engagements Elle Fournit", sub: "SheSupplies Commitments · Indice Genre" },
            ].map((item, idx) => (
              <div
                key={item.title}
                className={
                  idx % 2 === 0
                    ? "rounded-2xl border border-[#f3c4d7] bg-white/85 px-4 py-3 shadow-[0_4px_14px_rgba(214,51,108,0.06)]"
                    : "rounded-2xl border border-[#e0d0f7] bg-[#f6efff]/90 px-4 py-3 shadow-[0_4px_14px_rgba(138,63,184,0.06)]"
                }
              >
                <p className={idx % 2 === 0 ? "text-sm font-bold text-[#a61e55]" : "text-sm font-bold text-[#8a3fb8]"}>
                  {item.title}
                </p>
                <p className="mt-0.5 text-xs text-[#7a4a64]">{item.sub}</p>
              </div>
            ))}
          </div>

          {/* Dates clés */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[#f3c4d7] pt-4 text-xs text-[#3d1b32]/85">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4 text-[#d6336c]" aria-hidden />
                <strong className="text-[#a61e55]">Kolwezi :</strong> 8 – 12 mars 2027
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4 text-[#8a3fb8]" aria-hidden />
                <strong className="text-[#8a3fb8]">Kinshasa :</strong> 29 – 31 mars 2027
              </span>
              <span>
                <strong className="text-[#a61e55]">Candidatures :</strong> 20 nov. 2026 – 5 févr. 2027
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#a61e55]">
              <Phone className="h-3.5 w-3.5 text-[#d6336c]" aria-hidden />
              Assistance : +243 829 990 005
            </span>
          </div>
        </div>
        <div
          aria-hidden
          className="h-3 w-full bg-[#f48fb1] [mask-image:url('data:image/svg+xml,%3Csvg_xmlns=%27http://www.w3.org/2000/svg%27_width=%2724%27_height=%2714%27_viewBox=%270_0_24_14%27%3E%3Cpath_d=%27M0_11_6_3_12_11_18_3_24_11%27_fill=%27none%27_stroke=%27%23000%27_stroke-width=%272.2%27/%3E%3Cpath_d=%27M12_1.8_14.2_4_12_6.2_9.8_4Z%27/%3E%3C/svg%3E')] [mask-repeat:repeat-x] [mask-size:24px_14px]"
        />
      </section>

      {/* Parcours en 8 étapes (Annexe A, Bloc 3) */}
      <Card className="rounded-3xl border-[#f3c4d7] bg-white/90 shadow-[0_6px_20px_rgba(214,51,108,0.08)]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-[#a61e55]">
            <Sparkles className="h-5 w-5 text-[#d6336c]" aria-hidden />
            Votre parcours Elle Fournit en 8 étapes
          </CardTitle>
          <CardDescription className="text-[#7a4a64]">
            Parcours distinct du Parcours MPME : accompagnement complet pendant un an, du premier diagnostic jusqu&apos;aux premiers contrats.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid auto-rows-fr gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {PARCOURS_STEPS.map((step) => (
              <Link
                key={step.num}
                href={step.href}
                className="group flex h-full flex-col justify-between rounded-3xl border border-[#f3c4d7] bg-[#fff4f8]/65 p-4 transition-all hover:-translate-y-0.5 hover:border-[#d6336c]/60 hover:bg-[#fde4ee]/65 hover:shadow-[0_6px_18px_rgba(214,51,108,0.10)]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#d6336c] text-xs font-bold text-white shadow-[0_3px_10px_rgba(214,51,108,0.28)]">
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
                  <h3 className="mt-3 font-display text-sm font-bold text-[#3d1b32] group-hover:text-[#a61e55]">{step.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#7a4a64]">{step.desc}</p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#d6336c]">
                  Ouvrir <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Accès rapides aux modules (cartes Blush & Lilac alternées comme Titled dans pages.tsx) */}
      <div className="grid auto-rows-fr gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card className="flex h-full flex-col rounded-3xl border-[#f3c4d7] bg-white/95 shadow-[0_6px_20px_rgba(214,51,108,0.08)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-[#a61e55]">
              <FileCheck2 className="h-4 w-4 text-[#d6336c]" aria-hidden />
              Candidature & Propriété réelle
            </CardTitle>
            <CardDescription className="text-[#7a4a64]">Formulaire GCL-EF-FORM-2026-01 (lutte contre les prête-noms)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-[#3d1b32]/85">
              Vérification de la détention (≥ 51 %), de la direction et du contrôle effectifs par des femmes.
            </p>
            <Link href="/elle-fournit-espace/candidature" className="inline-flex items-center gap-1.5 font-semibold text-[#d6336c] hover:text-[#a61e55] hover:underline">
              Gérer ma candidature et ma déclaration <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-[#e0d0f7] bg-[#f6efff] shadow-[0_6px_20px_rgba(138,63,184,0.08)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-[#8a3fb8]">
              <ClipboardCheck className="h-4 w-4 text-[#8a3fb8]" aria-hidden />
              Diagnostic GCL-EF-CL-2026-02
            </CardTitle>
            <CardDescription className="text-[#7a4a64]">23 critères · 5 axes pondérés · Plan d&apos;action</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-[#3d1b32]/85">
              Score automatique sur 100 et classification (Prête à fournir ≥ 70, En consolidation, À accompagner, Démarrage).
            </p>
            <Link href="/elle-fournit-espace/diagnostic" className="inline-flex items-center gap-1.5 font-semibold text-[#8a3fb8] hover:underline">
              Ouvrir la grille de diagnostic <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-[#f3c4d7] bg-white/95 shadow-[0_6px_20px_rgba(214,51,108,0.08)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-[#a61e55]">
              <ShieldCheck className="h-4 w-4 text-[#d6336c]" aria-hidden />
              Clinique de conformité
            </CardTitle>
            <CardDescription className="text-[#7a4a64]">RCCM, NIF, CNSS, attestation ARSP, quitus fiscal</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-[#3d1b32]/85">
              Suivez l&apos;obtention de chaque pièce exigée par les acheteurs et prenez rendez-vous avec la clinique.
            </p>
            <Link href="/elle-fournit-espace/conformite" className="inline-flex items-center gap-1.5 font-semibold text-[#d6336c] hover:text-[#a61e55] hover:underline">
              Voir mes pièces et rendez-vous <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-[#e0d0f7] bg-[#f6efff] shadow-[0_6px_20px_rgba(138,63,184,0.08)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-[#8a3fb8]">
              <Award className="h-4 w-4 text-[#8a3fb8]" aria-hidden />
              Académie & Mentorat
            </CardTitle>
            <CardDescription className="text-[#7a4a64]">7 modules certifiants & binôme cadre d&apos;entreprise</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-[#3d1b32]/85">
              Qualité, HSE, appels d&apos;offres, prix de revient, trésorerie, numérique, santé et sécurité des femmes.
            </p>
            <Link href="/elle-fournit-espace/academie" className="inline-flex items-center gap-1.5 font-semibold text-[#8a3fb8] hover:underline">
              Accéder à l&apos;Académie et à ma mentore <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-[#f3c4d7] bg-white/95 shadow-[0_6px_20px_rgba(214,51,108,0.08)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-[#a61e55]">
              <Briefcase className="h-4 w-4 text-[#d6336c]" aria-hidden />
              Groupements, Opportunités & Répertoire
            </CardTitle>
            <CardDescription className="text-[#7a4a64]">Consultations réservées, contrats & Cash-Flow Direct</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-[#3d1b32]/85">
              Répondez aux consultations des acheteurs signataires et configurez votre fiche au répertoire des fournisseuses.
            </p>
            <Link href="/elle-fournit-espace/marche" className="inline-flex items-center gap-1.5 font-semibold text-[#d6336c] hover:text-[#a61e55] hover:underline">
              Explorer les opportunités <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-[#e0d0f7] bg-[#f6efff] shadow-[0_6px_20px_rgba(138,63,184,0.08)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-[#8a3fb8]">
              <Calculator className="h-4 w-4 text-[#8a3fb8]" aria-hidden />
              Calculateur TCO & Indice Genre
            </CardTitle>
            <CardDescription className="text-[#7a4a64]">Classeurs GCL-EF-CL-2026-03 & GCL-EF-CL-2026-01</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-[#3d1b32]/85">
              Simulez votre compétitivité en coût total de possession (11 postes) et les points gagnés à l&apos;Indice Genre.
            </p>
            <Link href="/elle-fournit-espace/calculateur-tco" className="inline-flex items-center gap-1.5 font-semibold text-[#8a3fb8] hover:underline">
              Lancer le calculateur TCO <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
