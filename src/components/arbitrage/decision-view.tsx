"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, Download, ExternalLink, Globe2, Lock, ShieldAlert } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  GATE_LABELS,
  LOCK_LABELS,
  AXIS_STATUS_LABELS,
  formatDate,
  formatScore,
  toNumber,
  type LsoDecision,
} from "@/lib/arbitrage";
import { ClassBadge, GateBadge, HashText, OutcomeBadge } from "./badges";
import { BiAxialChart } from "./charts-lazy";
import { downloadSignedLink, errorMessage, useThresholds } from "./queries";
import { LsoDossierPanel, type LsoPanelMode } from "./lso-dossier-panel";

/**
 * Decision LSO motivee : classe, issue, verrous avec leur autorite, sas d'integrite, rationale du moteur, histogramme
 * bi-axial PCL / IAC, document PDF de la decision (remis a l'entreprise, non public) et dossier LSO du site (cycle de
 * la specification GCL-LSO-2026-01-DEV : projet notifie, contradiction, decision du Comite, publication).
 */
export function DecisionView({ decision, mode = "readonly" }: { decision: LsoDecision; mode?: LsoPanelMode }) {
  const { push } = useToast();
  const { data: thresholds } = useThresholds();
  const [downloading, setDownloading] = useState(false);
  const gate = GATE_LABELS[decision.integrityGate];

  async function downloadDocument() {
    setDownloading(true);
    try {
      await downloadSignedLink(`/arbitrage/decisions/${decision.id}/document`);
    } catch (error) {
      push({ title: "Document indisponible", description: errorMessage(error), variant: "error" });
    } finally {
      setDownloading(false);
    }
  }

  const rationale = decision.rationale.split("\n").filter(Boolean);

  return (
    <div className="space-y-6">
      <LsoDossierPanel decision={decision} mode={mode} />

      <Card>
        <CardContent className="grid gap-6 p-5 lg:grid-cols-[auto_1fr_auto] lg:items-center">
          <div className="flex items-center gap-4">
            <ClassBadge value={decision.classification} size="lg" />
            <div>
              <p className="text-3xl font-bold text-foreground" data-testid="lso-score">
                {decision.lsoScore === null ? "–" : formatScore(decision.lsoScore)}
              </p>
              <p className="text-xs text-muted-foreground">Score LSO (0,5 × PCL + 0,5 × IAC)</p>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <OutcomeBadge outcome={decision.outcome} />
              <GateBadge gate={decision.integrityGate} />
              {decision.attestationNumber ? (
                <Badge tone="primary">
                  <Globe2 className="h-3 w-3" /> {decision.attestationNumber}, publiée le {formatDate(decision.publishedAt)}
                </Badge>
              ) : (
                <Badge tone="muted">Non publiée</Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {decision.entityName} · période {decision.period} · rendue le {formatDate(decision.decidedAt, true)} · seuils
              v{decision.thresholdVersion}
            </p>
            {gate && <p className="text-sm text-muted-foreground">{gate.description}</p>}
          </div>
          <div className="flex flex-col gap-2">
            <Button onClick={downloadDocument} loading={downloading}>
              <Download className="h-4 w-4" /> Télécharger le document de décision
            </Button>
            {decision.attestationNumber && (
              <Link href={`/lso/verifier/${decision.attestationNumber}`} target="_blank" className="text-center text-sm text-primary hover:underline">
                Page de vérification publique <ExternalLink className="inline h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </CardContent>
      </Card>

      {decision.forensicAuditRequired && (
        <div className="flex items-start gap-3 rounded-xl bg-warning/10 p-4 text-sm text-warning">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            <strong>Instruction conditionnelle.</strong> IIAC entre 35 et 59 : un audit forensic est requis avant toute
            commande ferme.
          </p>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-4">
        <ScoreTile label="IIAC (intégrité)" value={decision.iiacScore} />
        <ScoreTile
          label="PCL retenu"
          value={decision.pclScoreEffective}
          hint={
            toNumber(decision.pclScore) !== toNumber(decision.pclScoreEffective)
              ? `déclaré ${formatScore(decision.pclScore)}`
              : undefined
          }
        />
        <ScoreTile label="IAC (baromètre citoyen)" value={decision.iacScore} />
        <ScoreTile label="Score LSO" value={decision.lsoScore} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Verrous</CardTitle>
            <CardDescription>Chaque verrou s&apos;impose au score : il n&apos;est jamais compensé par une moyenne.</CardDescription>
          </CardHeader>
          <CardContent>
            {decision.locks.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun verrou déclenché.</p>
            ) : (
              <ul className="space-y-3" data-testid="decision-locks">
                {decision.locks.map((lock) => (
                  <li key={lock.code} className="rounded-xl bg-danger/5 p-4 text-sm">
                    <p className="flex items-center gap-2 font-medium text-danger">
                      <Lock className="h-4 w-4" /> {LOCK_LABELS[lock.code]?.label ?? lock.code}
                    </p>
                    <p className="mt-1 text-foreground">{lock.message}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Autorité compétente : {lock.authority || LOCK_LABELS[lock.code]?.authority}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Motivation</CardTitle>
            <CardDescription>Raisonnement du moteur, dans l&apos;ordre d&apos;application des règles.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="list-decimal space-y-2 pl-5 text-sm text-foreground">
              {rationale.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Engagements déclarés et constat communautaire</CardTitle>
          <CardDescription>Histogramme bi-axial PCL / IAC par axe (Cahier d&apos;Orientation V3.6 §3.2).</CardDescription>
        </CardHeader>
        <CardContent>
          <BiAxialChart decision={decision} vetoBelow={toNumber(thresholds?.active.iacVetoBelow) ?? 35} />
          {decision.axes && decision.axes.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm table-stack">
                <thead className="text-xs uppercase text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className="py-2 pr-3">Axe</th>
                    <th className="py-2 pr-3">Déclaré (PCL)</th>
                    <th className="py-2 pr-3">Constaté (IAC)</th>
                    <th className="py-2 pr-3">Écart</th>
                    <th className="py-2">Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {decision.axes.map((a) => {
                    const s = AXIS_STATUS_LABELS[a.status] ?? { label: a.status, tone: "default" as const };
                    return (
                      <tr key={a.label} className="border-b border-border/60">
                        <td data-primary className="py-2 pr-3 text-foreground">{a.label}</td>
                        <td data-label="Déclaré (PCL)" className="py-2 pr-3">{formatScore(a.pclPercent)} %</td>
                        <td data-label="Constaté (IAC)" className="py-2 pr-3">{formatScore(a.iacPercent)} %</td>
                        <td data-label="Écart" className="py-2 pr-3">
                          <span>
                            {formatScore(a.gap)}
                            {a.discordant && <AlertTriangle className="ml-1 inline h-3.5 w-3.5 text-warning" aria-label="Discordance" />}
                          </span>
                        </td>
                        <td data-label="Statut" className="py-2">
                          <Badge tone={s.tone}>{s.label}</Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Traçabilité</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>
            <span className="text-muted-foreground">Empreinte de la décision : </span>
            <HashText value={decision.contentHash} />
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function ScoreTile({ label, value, hint }: { label: string; value: string | null; hint?: string }) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-2xl font-bold text-foreground">{formatScore(value)}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}
