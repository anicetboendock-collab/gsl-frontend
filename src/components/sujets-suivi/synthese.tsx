"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { filtresQuery } from "./suivi-tableau";
import {
  STATUT_SUIVI_LABELS,
  STATUT_SUIVI_TONES,
  type FiltresSuivi,
  type Indicateurs,
  type Repartition,
  type StatutSuivi,
  type Synthese,
  pct,
  usd,
} from "./api";
import { LoadError } from "@/components/admin-programme/kit";

export function useSynthese(filtres: FiltresSuivi) {
  return useQuery({
    queryKey: ["sujets-suivi", "synthese", filtres],
    queryFn: async () => (await apiClient.get<{ synthese: Synthese }>(`/admin/sujets-suivi/synthese${filtresQuery(filtres)}`)).data?.synthese,
  });
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="dash-card-accent flex h-full min-w-0 flex-col justify-center rounded-lg border border-border bg-surface p-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums text-foreground">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Tableau responsive : défilement horizontal sur petit écran, en-têtes figés à gauche. */
function Table({ head, rows, testId }: { head: string[]; rows: (string | number)[][]; testId?: string }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[32rem] text-sm" data-testid={testId}>
        <thead className="dash-table-head">
          <tr className="text-left text-xs uppercase tracking-wider">
            {head.map((h, i) => (
              <th key={h} className={`px-3 py-2.5 font-semibold ${i > 0 ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-border transition-colors hover:bg-[var(--dash-soft)]/30">
              {r.map((c, j) => (
                <td key={j} className={`px-3 py-2.5 ${j > 0 ? "text-right tabular-nums" : "font-medium text-foreground"}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Feuille « Synthèse » du fichier 7, à l'identique (mêmes rubriques, mêmes formules). */
export function SynthesePanel({ filtres }: { filtres: FiltresSuivi }) {
  const { data, isLoading, error, refetch } = useSynthese(filtres);
  if (isLoading) return <Skeleton className="h-64" />;
  if (!data) return <LoadError error={error} onRetry={() => void refetch()} />;
  return (
    <div className="space-y-6" data-testid="suivi-synthese">
      <Card>
        <CardHeader>
          <CardTitle>Synthèse de la validation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Table
            testId="synthese-statuts"
            head={["Statut", "Nombre de cahiers", "Part"]}
            rows={[...data.parStatut.map((s) => [s.libelle, s.nombre, pct(s.part)]), ["Total", data.total, pct(data.total ? 1 : 0)]]}
          />
          <div className="grid auto-rows-fr gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Part validée par le Programme" value={pct(data.partValideeProgramme)} hint="Plafond 20 % des sujets validés" />
            <Stat label="Lettres d'intérêt obtenues" value={data.lettresInteret} />
            <Stat label="Sujets portés par une MPME, une start-up ou un binôme" value={data.sujetsPortesEntreprise} />
            <Stat
              label="Participation des entreprises convenue"
              value={data.participationConvenueUsd === null ? "Confidentiel" : usd(data.participationConvenueUsd)}
              hint={data.participationConvenueUsd === null ? "Réservé au responsable du suivi, au comité et à la Coordination Générale" : undefined}
            />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Par guichet</CardTitle>
        </CardHeader>
        <CardContent>
          <Table
            testId="synthese-guichets"
            head={["Guichet", "Cahiers", "Validés (avec ou sans modifications)", "Apport engagé : sujets validés", "Apport si tous les sujets sont validés"]}
            rows={[
              ...data.parGuichet.map((g) => [g.guichet, g.cahiers, g.valides, usd(g.apportEngageUsd), usd(g.apportTotalUsd)]),
              [
                "Total",
                data.totauxGuichets.cahiers,
                data.totauxGuichets.valides,
                usd(data.totauxGuichets.apportEngageUsd),
                usd(data.totauxGuichets.apportTotalUsd),
              ],
            ]}
          />
        </CardContent>
      </Card>
    </div>
  );
}

/** Doc 1 §4.9 : portefeuille de chaque responsable de suivi et état de ses sujets. */
export function PortefeuillesPanel({ filtres, onSelect }: { filtres: FiltresSuivi; onSelect: (responsableId: string) => void }) {
  const { data, isLoading, error, refetch } = useSynthese(filtres);
  if (isLoading) return <Skeleton className="h-48" />;
  if (!data) return <LoadError error={error} onRetry={() => void refetch()} />;
  return (
    <div className="grid auto-rows-fr gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="suivi-portefeuilles">
      {data.portefeuilles.map((p) => (
        <Card key={p.responsableId ?? "aucun"} className="h-full">
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="break-words font-semibold text-foreground">{p.responsable}</p>
                <p className="text-xs text-muted-foreground">Guichets : {p.guichets.join(", ")}</p>
              </div>
              <Badge tone="primary">{p.sujets} sujet(s)</Badge>
            </div>
            <ul className="flex flex-wrap gap-1.5">
              {(Object.keys(STATUT_SUIVI_LABELS) as StatutSuivi[])
                .filter((k) => p.parStatut[k])
                .map((k) => (
                  <li key={k}>
                    <Badge tone={STATUT_SUIVI_TONES[k]}>
                      {STATUT_SUIVI_LABELS[k]} : {p.parStatut[k]}
                    </Badge>
                  </li>
                ))}
            </ul>
            <p className="text-xs text-muted-foreground">Apport si tous les sujets sont validés : {usd(p.apportTotalUsd)}</p>
            {p.responsableId && (
              <button type="button" className="focus-ring text-sm font-medium text-[var(--dash-soft-fg)] underline" onClick={() => onSelect(p.responsableId!)}>
                Voir ses sujets dans le tableau
              </button>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function Liste({ titre, items }: { titre: string; items: Repartition[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{titre}</CardTitle>
      </CardHeader>
      <CardContent>
        <Table head={["", "Sujets"]} rows={items.map((i) => [i.libelle, i.nombre])} />
      </CardContent>
    </Card>
  );
}

/** Indicateurs de doc 2 §7.6 (aussi disponibles en JSON : GET /admin/sujets-suivi/indicateurs). */
export function IndicateursPanel({ filtres }: { filtres: FiltresSuivi }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["sujets-suivi", "indicateurs", filtres],
    queryFn: async () =>
      (await apiClient.get<{ indicateurs: Indicateurs }>(`/admin/sujets-suivi/indicateurs${filtresQuery(filtres)}`)).data?.indicateurs,
  });
  if (isLoading) return <Skeleton className="h-64" />;
  if (!data) return <LoadError error={error} onRetry={() => void refetch()} />;
  const inv = data.invitations;
  return (
    <div className="space-y-6" data-testid="suivi-indicateurs">
      {data.programme.alerte && (
        <p className="flex items-start gap-2 rounded-lg bg-warning/10 p-3 text-sm text-warning" role="status">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          La part des sujets validés par le Programme atteint {pct(data.programme.partSurFinances)} des sujets financés (plafond 20 %).
        </p>
      )}
      <div className="grid auto-rows-fr gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Sujets" value={data.total} />
        <Stat label="Taux de réponse des invitations" value={pct(inv.tauxReponse)} hint={`${inv.repondues} réponse(s) sur ${inv.envoyees} envoi(s)`} />
        <Stat
          label="Part validée par le Programme"
          value={pct(data.programme.partSurFinances)}
          hint={`Sur les sujets financés ; sur les validés : ${pct(data.programme.partSurValides)}`}
        />
        <Stat label="Apport engagé" value={usd(data.apport.engageUsd)} hint={`Restant à engager : ${usd(data.apport.restantAEngagerUsd)}`} />
        <Stat
          label="Apport restant sur l'exercice"
          value={data.apport.restantUsd === null ? "Enveloppe non saisie" : usd(data.apport.restantUsd)}
          hint={data.apport.enveloppeExerciceUsd !== null ? `Enveloppe : ${usd(data.apport.enveloppeExerciceUsd)}` : undefined}
        />
        <Stat label="MPME et start-up déclarées capables" value={data.mpmeCapables ?? "Non disponible"} />
        <Stat label="Lettres d'intérêt" value={data.lettresInteret ?? "Non disponible"} />
        <Stat label="Sujets portés par des entreprises" value={data.sujetsPortesEntreprises} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Invitations à valider</CardTitle>
        </CardHeader>
        <CardContent>
          <Table
            head={["Étape", "Nombre"]}
            rows={[
              ["Destinataires importés", inv.destinataires],
              ["Courriels envoyés", inv.envoyees],
              ["Relances envoyées", inv.relances],
              ["Liens ouverts", `${inv.consultees} (${pct(inv.tauxConsultation)})`],
              ["Liens utilisés par un compte", inv.utilisees],
              ["Validations déposées après invitation", `${inv.repondues} (${pct(inv.tauxReponse)})`],
              ["Adresses désinscrites", inv.opposition],
              ["Échecs d'envoi", inv.echecs],
            ]}
          />
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <Liste titre="Par statut de validation" items={data.parStatutSuivi} />
        <Liste titre="Par guichet" items={data.parGuichet} />
        <Liste titre="Par province" items={data.parProvince} />
      </div>
    </div>
  );
}
