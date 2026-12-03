"use client";

import Link from "next/link";
import { use, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, Lock, Upload } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import {
  DECISIONS,
  TYPES_PREUVE,
  type Decision,
  type DossierSujet,
  dateFr,
  telecharger,
  useDossier,
  usd,
} from "@/components/sujets-comite/api";
import { PlafondCard } from "@/components/sujets-comite/plafond";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

const CAHIER_LABELS: Record<string, string> = {
  verrou: "Verrou",
  specifications: "Spécifications",
  criteresTrl: "Critères TRL",
  nomenclatureBom: "Nomenclature",
  protocoleEssai: "Protocole d'essai",
  problematique: "Problématique",
  livrable: "Livrable",
  methodeTerrain: "Méthode de terrain",
  profilCandidats: "Profil des candidats",
  porteursAdmis: "Porteurs admis",
};

/** Dossier d'un sujet examiné par le comité technique : cahier complet, validations, preuves, décision motivée. */
export default function DossierComitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { data, isLoading, error, refetch } = useDossier(decodeURIComponent(code));

  if (isLoading) return <Skeleton className="h-96" />;
  if (error && !data && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (error || !data) return <EmptyState title="Dossier indisponible" description={errorMessage(error)} />;

  return (
    <div className="min-w-0 space-y-6">
      <Link href="/comite-technique" className="focus-ring inline-flex min-h-10 items-center gap-1 text-sm text-primary-700">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Sujets à examiner
      </Link>
      <div className="min-w-0">
        <p className="font-mono text-xs text-muted-foreground">{data.code}</p>
        <h1 className="break-words font-display text-2xl font-bold text-foreground">{data.titre}</h1>
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge tone="primary">{data.statutLabel}</Badge>
          <Badge tone="default">{data.guichetCode}</Badge>
          <Badge tone="default">Apport {usd(data.apportUsd)}</Badge>
          {data.consultation.echeanceLe && (
            <Badge tone={data.consultation.echu ? "warning" : "muted"}>Fin de consultation : {dateFr(data.consultation.echeanceLe)}</Badge>
          )}
        </div>
      </div>
      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <CahierCard sujet={data} />
          <ValidationsCard sujet={data} />
          <HistoriqueCard sujet={data} />
        </div>
        <div className="min-w-0 space-y-6">
          <PlafondCard plafond={data.plafond} />
          <PreuvesCard sujet={data} />
          {data.peutDecider ? (
            <DecisionForm sujet={data} />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Décision</CardTitle>
                <CardDescription>
                  {data.statut !== "A_VALIDER"
                    ? "Ce sujet n'est plus à l'examen du comité."
                    : data.consultation.echu
                      ? "Consultation en lecture seule : seuls les membres du comité technique décident."
                      : "Le délai de consultation n'est pas écoulé."}
                </CardDescription>
              </CardHeader>
            </Card>
          )}
          <DecisionsCard decisions={data.decisions} />
        </div>
      </div>
    </div>
  );
}

function CahierCard({ sujet }: { sujet: DossierSujet }) {
  const cahier = sujet.cahier ?? {};
  return (
    <Card>
      <CardHeader>
        <CardTitle>Cahier des charges</CardTitle>
        <CardDescription>
          Version courante {sujet.versions.at(-1)?.numero ?? ""} ({sujet.versions.length} version(s)).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {Object.entries(CAHIER_LABELS)
          .filter(([key]) => cahier[key])
          .map(([key, label]) => (
            <div key={key}>
              <h3 className="text-sm font-semibold text-foreground">{label}</h3>
              <p className="mt-1 whitespace-pre-line break-words text-sm text-muted-foreground">{cahier[key]}</p>
            </div>
          ))}
      </CardContent>
    </Card>
  );
}

function ValidationsCard({ sujet }: { sujet: DossierSujet }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Validations reçues</CardTitle>
        <CardDescription>Réponses des entreprises et des institutions consultées ; blocs confidentiels selon vos droits.</CardDescription>
      </CardHeader>
      <CardContent>
        {sujet.validations.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune réponse reçue.</p>
        ) : (
          <ul className="space-y-3">
            {sujet.validations.map((v) => (
              <li key={v.id} className="rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{v.numero}</span>
                  <Badge tone={v.avis === "NON_CONFIRME" || v.avis === "REFUSEE" ? "danger" : "success"}>{v.avisLabel}</Badge>
                  <span className="text-xs text-muted-foreground">
                    version {v.version} · {dateFr(v.creeLe)} · {v.statutVerification}
                  </span>
                </div>
                {v.valideur && (
                  <p className="mt-1 text-sm text-foreground">
                    {v.valideur.organisation || v.valideur.fullName}
                  </p>
                )}
                {v.confidentielMasque ? (
                  <p className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Lock className="h-3 w-3" aria-hidden /> Blocs confidentiels réservés au comité, au responsable du suivi et à la Coordination Générale.
                  </p>
                ) : (
                  v.confidentiel && (
                    <dl className="mt-2 grid gap-1 text-xs">
                      {Object.entries(v.confidentiel).map(([k, val]) => (
                        <div key={k} className="flex min-w-0 gap-2">
                          <dt className="shrink-0 font-medium text-foreground">{k}</dt>
                          <dd className="min-w-0 break-words text-muted-foreground">{String(val ?? "")}</dd>
                        </div>
                      ))}
                    </dl>
                  )
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function HistoriqueCard({ sujet }: { sujet: DossierSujet }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Historique</CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="space-y-2 text-sm">
          {sujet.historique.map((h) => (
            <li key={h.id} className="min-w-0 break-words">
              <span className="text-muted-foreground">{dateFr(h.creeLe)}</span> : {h.evenement}
              {h.deStatut && h.deStatut !== h.versStatut ? ` (${h.deStatut} vers ${h.versStatut})` : ""}
              {h.motif ? `, ${h.motif}` : ""}
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

function PreuvesCard({ sujet }: { sujet: DossierSujet }) {
  const qc = useQueryClient();
  const { push } = useToast();
  const [type, setType] = useState("DONNEES_IMPORTATION");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const deposer = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      form.append("type", type);
      form.append("description", description);
      if (file) form.append("fichier", file);
      return apiClient.upload(`/comite-technique/sujets/${encodeURIComponent(sujet.code)}/preuves`, form);
    },
    onSuccess: () => {
      setFile(null);
      setDescription("");
      push({ variant: "success", title: "Pièce déposée au dossier" });
      qc.invalidateQueries({ queryKey: ["sujets-comite"] });
    },
    onError: (e) => push({ variant: "error", title: "Dépôt impossible", description: errorMessage(e) }),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Preuves</CardTitle>
        <CardDescription>Données d&apos;importation, avis d&apos;experts, étude de marché.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {sujet.preuves.length === 0 && <p className="text-sm text-muted-foreground">Aucune pièce déposée.</p>}
        <ul className="space-y-2">
          {sujet.preuves.map((p) => (
            <li key={p.id} className="flex min-w-0 items-start justify-between gap-2 text-sm">
              <div className="min-w-0">
                <p className="break-words font-medium text-foreground">{p.nom}</p>
                <p className="text-xs text-muted-foreground">
                  {p.typeLabel} · {p.deposePar} · {dateFr(p.creeLe)}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Télécharger ${p.nom}`}
                disabled={!p.utilisable}
                onClick={() => telecharger(`/comite-technique/preuves/${p.id}/fichier`, p.nom).catch((e) => push({ variant: "error", title: errorMessage(e) }))}
              >
                <Download className="h-4 w-4" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
        {sujet.peutDeposer && (
          <form
            className="space-y-3 border-t border-border pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              deposer.mutate();
            }}
          >
            <div>
              <Label htmlFor="preuve-type">Type de pièce</Label>
              <Select id="preuve-type" value={type} onChange={(e) => setType(e.target.value)}>
                {TYPES_PREUVE.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="preuve-description">Description (facultative)</Label>
              <Textarea id="preuve-description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="preuve-fichier">Fichier (15 Mo au plus)</Label>
              <input
                id="preuve-fichier"
                type="file"
                className="block w-full min-w-0 text-sm"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <Button type="submit" variant="outline" disabled={!file} loading={deposer.isPending} className="w-full">
              <Upload className="h-4 w-4" aria-hidden /> Déposer la pièce
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function DecisionForm({ sujet }: { sujet: DossierSujet }) {
  const qc = useQueryClient();
  const { push } = useToast();
  const [decision, setDecision] = useState<Decision["decision"]>("VALIDE_PROGRAMME");
  const [motif, setMotif] = useState("");
  const bloque = decision === "VALIDE_PROGRAMME" && (!sujet.plafond.peutValider || sujet.preuves.length === 0);
  const decider = useMutation({
    mutationFn: () =>
      apiClient.post<{ decision: Decision }>(`/comite-technique/sujets/${encodeURIComponent(sujet.code)}/decision`, { decision, motif }),
    onSuccess: () => {
      push({ variant: "success", title: "Décision enregistrée", description: "Le procès-verbal est disponible dans les décisions." });
      qc.invalidateQueries({ queryKey: ["sujets-comite"] });
    },
    onError: (e) => push({ variant: "error", title: "Décision refusée", description: errorMessage(e) }),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Décision motivée</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          data-testid="decision-comite"
          onSubmit={(e) => {
            e.preventDefault();
            decider.mutate();
          }}
        >
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">Décision</legend>
            {DECISIONS.map((d) => (
              <label key={d.value} className="flex min-h-10 cursor-pointer items-start gap-2 rounded-md border border-border p-2 text-sm">
                <input
                  type="radio"
                  name="decision"
                  value={d.value}
                  className="mt-1"
                  checked={decision === d.value}
                  onChange={() => setDecision(d.value)}
                />
                <span>
                  <span className="font-medium text-foreground">{d.label}</span>
                  <span className="block text-xs text-muted-foreground">{d.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <div>
            <Label htmlFor="decision-motif">Motivation (20 caractères au moins)</Label>
            <Textarea id="decision-motif" rows={5} value={motif} onChange={(e) => setMotif(e.target.value)} />
          </div>
          {bloque && (
            <p className="text-sm text-danger" role="alert">
              {sujet.preuves.length === 0
                ? "Déposez au moins une pièce : le comité valide sur preuves."
                : "Plafond atteint : cette validation porterait la part des sujets validés par le Programme au-delà de 20 % des sujets financés."}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={motif.trim().length < 20 || bloque} loading={decider.isPending}>
            Enregistrer la décision
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function DecisionsCard({ decisions }: { decisions: Decision[] }) {
  const { push } = useToast();
  if (decisions.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Décisions</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2 text-sm">
          {decisions.map((d) => (
            <li key={d.id} className="flex min-w-0 items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-foreground">
                  {d.numero} : {d.decisionLabel}
                </p>
                <p className="break-words text-xs text-muted-foreground">{d.motif}</p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Procès-verbal ${d.numero}`}
                onClick={() => telecharger(`/comite-technique/decisions/${d.id}/pv`, `PV-${d.numero}.pdf`).catch((e) => push({ variant: "error", title: errorMessage(e) }))}
              >
                <Download className="h-4 w-4" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
