"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ClipboardCheck, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface CriterionDef {
  id: string;
  label: string;
  action: string;
}

interface AxisDef {
  id: string;
  title: string;
  weight: number;
  criteria: CriterionDef[];
}

/** Grille officielle du classeur GCL-EF-CL-2026-02 (23 critères, 5 axes pondérés 25/20/20/15/20 %). */
const AXES: AxisDef[] = [
  {
    id: "A",
    title: "A. Conformité",
    weight: 0.25,
    criteria: [
      { id: "A1", label: "Registre du commerce (RCCM)", action: "Clinique de conformité : immatriculation" },
      { id: "A2", label: "Numéro d'impôt (NIF) et déclarations fiscales", action: "Clinique de conformité : fiscalité" },
      { id: "A3", label: "Affiliation à la CNSS", action: "Clinique de conformité : CNSS" },
      { id: "A4", label: "Attestation d'enregistrement de l'ARSP", action: "Clinique de conformité : ARSP" },
      { id: "A5", label: "Quitus fiscal", action: "Clinique de conformité : quitus" },
      { id: "A6", label: "Compte bancaire au nom de l'entreprise", action: "Mise en relation bancaire" },
    ],
  },
  {
    id: "B",
    title: "B. Gestion et finances",
    weight: 0.2,
    criteria: [
      { id: "B1", label: "Tenue d'une comptabilité", action: "Académie : comptabilité et trésorerie" },
      { id: "B2", label: "Séparation des comptes personnels et de l'entreprise", action: "Académie : trésorerie" },
      { id: "B3", label: "Calcul du prix de revient", action: "Académie : prix de revient" },
      { id: "B4", label: "Capacité à préfinancer une commande", action: "Financement : banques, FOGEC, FPI, Cash-Flow Direct" },
      { id: "B5", label: "Accès au crédit ou à une garantie", action: "Financement : mise en relation" },
    ],
  },
  {
    id: "C",
    title: "C. Capacités de production ou de service",
    weight: 0.2,
    criteria: [
      { id: "C1", label: "Capacité de production ou de service mensuelle", action: "Groupement de fournisseuses" },
      { id: "C2", label: "Équipements et locaux adaptés", action: "Financement ; Fonds de mise à niveau" },
      { id: "C3", label: "Personnel qualifié", action: "Formation technique" },
      { id: "C4", label: "Respect des délais de livraison", action: "Mentorat ; Académie : organisation" },
    ],
  },
  {
    id: "D",
    title: "D. Qualité, hygiène, sécurité, environnement",
    weight: 0.15,
    criteria: [
      { id: "D1", label: "Procédures de contrôle de la qualité", action: "Académie : qualité" },
      { id: "D2", label: "Règles d'hygiène, de sécurité et d'environnement", action: "Académie : HSE" },
      { id: "D3", label: "Équipements de protection pour le personnel", action: "Académie : santé et sécurité des femmes" },
      { id: "D4", label: "Aucun travail des enfants (vérifié)", action: "Sensibilisation et contrôle ; condition de participation" },
    ],
  },
  {
    id: "E",
    title: "E. Accès au marché",
    weight: 0.2,
    criteria: [
      { id: "E1", label: "Clients réguliers actuels", action: "Rencontres d'affaires" },
      { id: "E2", label: "Expérience avec une grande entreprise ou un acheteur public", action: "Mentorat ; consultations réservées" },
      { id: "E3", label: "Capacité à répondre à un appel d'offres", action: "Académie : appels d'offres" },
      { id: "E4", label: "Présentation de l'entreprise (fiche, catalogue, présence numérique)", action: "Académie : numérique ; fiche au répertoire" },
    ],
  },
];

const INITIAL_SCORES: Record<string, number> = {
  A1: 3, A2: 3, A3: 2, A4: 2, A5: 1, A6: 3,
  B1: 2, B2: 2, B3: 1, B4: 1, B5: 1,
  C1: 2, C2: 2, C3: 3, C4: 2,
  D1: 2, D2: 2, D3: 3, D4: 3,
  E1: 2, E2: 1, E3: 2, E4: 2,
};

export default function ElleFournitDiagnosticPage() {
  const [scores, setScores] = useState<Record<string, number>>(INITIAL_SCORES);

  const summary = useMemo(() => {
    const axisResults = AXES.map((axis) => {
      const maxPts = axis.criteria.length * 3;
      const sum = axis.criteria.reduce((acc, c) => acc + (scores[c.id] ?? 0), 0);
      const scoreOn100 = (sum / maxPts) * 100;
      return {
        ...axis,
        scoreOn100,
        weighted: scoreOn100 * axis.weight,
      };
    });
    const globalScore = axisResults.reduce((acc, a) => acc + a.weighted, 0);
    const childLaborScore = scores["D4"] ?? 0;
    const blockingOk = childLaborScore >= 2;

    let profile = "Démarrage";
    let tone: "danger" | "warning" | "primary" | "success" = "danger";
    if (globalScore >= 70) {
      profile = "Prête à fournir";
      tone = "success";
    } else if (globalScore >= 50) {
      profile = "En consolidation";
      tone = "primary";
    } else if (globalScore >= 30) {
      profile = "À accompagner";
      tone = "warning";
    }

    const priorities = AXES.flatMap((axis) =>
      axis.criteria
        .filter((c) => (scores[c.id] ?? 0) <= 1)
        .map((c) => ({ axis: axis.title, criterion: c.label, note: scores[c.id] ?? 0, action: c.action })),
    );

    return { axisResults, globalScore, profile, tone, priorities, blockingOk };
  }, [scores]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Diagnostic Elle Fournit & Plan d&apos;action</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Classeur <span className="font-mono font-semibold">GCL-EF-CL-2026-02</span> · Barème : 0 = absent, 1 = faible/partiel, 2 = satisfaisant, 3 = solide et prouvé.
        </p>
      </div>

      {/* Résultat global */}
      <div className="grid auto-rows-fr gap-4 md:grid-cols-3">
        <Card className="h-full rounded-3xl border-[#f3a6c2] bg-gradient-to-br from-[#fde4ee] via-[#fff4f8] to-[#f3e8fd] text-[#3d1b32] shadow-[0_6px_20px_rgba(214,51,108,0.10)]">
          <CardContent className="p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#a61e55]">✿ Score global (sur 100)</p>
            <p className="mt-1 font-display text-4xl font-extrabold tabular-nums text-[#d6336c]">{summary.globalScore.toFixed(1)}</p>
            <div className="mt-3">
              <Badge tone={summary.tone}>{summary.profile}</Badge>
            </div>
            <p className="mt-2 text-xs text-[#7a4a64]">
              Seuils : Prête à fournir ≥ 70 · En consolidation 50–69 · À accompagner 30–49 · Démarrage &lt; 30
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-[#f3c4d7] bg-white/95 shadow-[0_6px_20px_rgba(214,51,108,0.08)]">
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#7a4a64]">Priorités d&apos;action (notes 0 ou 1)</p>
            <p className="mt-1 font-display text-3xl font-bold tabular-nums text-[#a61e55]">{summary.priorities.length}</p>
            <p className="mt-2 text-xs text-[#7a4a64]">
              Chaque critère noté 0 ou 1 génère automatiquement une action recommandée (Clinique, Académie, Mentorat, Financement).
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-[#e0d0f7] bg-[#f6efff] shadow-[0_6px_20px_rgba(138,63,184,0.08)]">
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#7a4a64]">Condition bloquante</p>
            <div className="mt-2 flex items-center gap-2">
              {summary.blockingOk ? (
                <>
                  <ShieldCheck className="h-5 w-5 text-emerald-600" aria-hidden />
                  <span className="font-semibold text-emerald-700">Zéro travail des enfants vérifié</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-5 w-5 text-red-600" aria-hidden />
                  <span className="font-semibold text-red-700">À vérifier / corriger d&apos;urgence</span>
                </>
              )}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Confidentiel : visible uniquement par vous et l&apos;équipe Elle Fournit.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Synthèse des 5 axes */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Scores par axe pondéré</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {summary.axisResults.map((a) => (
            <div key={a.id} className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-foreground">
                  {a.title} <span className="text-xs text-muted-foreground">({Math.round(a.weight * 100)} %)</span>
                </span>
                <span className="font-mono font-semibold">{a.scoreOn100.toFixed(1)} / 100</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${a.scoreOn100}%` }} />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Grille interactive des 23 critères */}
      <div className="space-y-4">
        {AXES.map((axis) => (
          <Card key={axis.id}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardCheck className="h-4 w-4 text-primary" aria-hidden />
                {axis.title} — pondération {Math.round(axis.weight * 100)} %
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border">
              {axis.criteria.map((c) => {
                const val = scores[c.id] ?? 0;
                return (
                  <div key={c.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{c.label}</p>
                      {val <= 1 && (
                        <p className="mt-0.5 text-xs font-medium text-amber-700">
                          Action recommandée : {c.action}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label={`Note pour ${c.label}`}>
                      {[0, 1, 2, 3].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setScores((prev) => ({ ...prev, [c.id]: n }))}
                          className={
                            val === n
                              ? "h-8 w-8 rounded-full bg-[#d6336c] text-xs font-bold text-white shadow-[0_3px_10px_rgba(214,51,108,0.28)]"
                              : "h-8 w-8 rounded-full border border-[#f3c4d7] bg-white text-xs font-medium text-[#7a4a64] hover:bg-[#fde4ee]"
                          }
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Plan d'action prioritaire */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Plan d&apos;action prioritaire ({summary.priorities.length})</CardTitle>
          <CardDescription>Actions générées automatiquement pour tout critère noté 0 ou 1.</CardDescription>
        </CardHeader>
        <CardContent>
          {summary.priorities.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-emerald-700">
              <CheckCircle2 className="h-4 w-4" aria-hidden />
              Aucune priorité critique (tous les critères sont notés 2 ou 3).
            </p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {summary.priorities.map((p) => (
                <li key={p.criterion} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span className="font-medium text-foreground">{p.criterion}</span>
                    <span className="ml-2 text-xs text-muted-foreground">({p.axis} · note {p.note}/3)</span>
                  </div>
                  <Badge tone="warning">{p.action}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
