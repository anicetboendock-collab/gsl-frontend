"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Save } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";
import { CsvButton, query } from "@/components/public-forms/admin-kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import {
  GUICHETS_SYNTHESE,
  PORTEUR_RETENU_LABELS,
  STATUT_SUIVI_LABELS,
  STATUT_SUIVI_TONES,
  type FiltresSuivi,
  type LigneSuivi,
  type Portefeuille,
  usd,
} from "./api";
import { AppuisSujet } from "./appuis";
import { LoadError } from "@/components/admin-programme/kit";

export function filtresQuery(f: FiltresSuivi): string {
  return query({ ...f });
}

/** Filtres du tableau : guichet, statut (colonne M), niveau, recueil, province, responsable, mot-clé. */
export function FiltresBar({
  value,
  onChange,
  portefeuilles,
}: {
  value: FiltresSuivi;
  onChange: (f: FiltresSuivi) => void;
  portefeuilles?: Portefeuille[];
}) {
  const set = (key: keyof FiltresSuivi) => (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value });
  return (
    <Card>
      <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0 sm:col-span-2 lg:col-span-1">
          <Label htmlFor="suivi-q">Recherche</Label>
          <Input id="suivi-q" value={value.q} onChange={set("q")} placeholder="Code ou titre" />
        </div>
        <div className="min-w-0">
          <Label htmlFor="suivi-guichet">Guichet</Label>
          <Select id="suivi-guichet" value={value.guichet} onChange={set("guichet")}>
            <option value="">Tous les guichets</option>
            {GUICHETS_SYNTHESE.map((g) => (
              <option key={g} value={g === "TRANSVERSAL" ? g : `GCL-${g}`}>
                {g === "TRANSVERSAL" ? "Transversal" : g}
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-0">
          <Label htmlFor="suivi-statut">Statut de validation</Label>
          <Select id="suivi-statut" value={value.statutSuivi} onChange={set("statutSuivi")}>
            <option value="">Tous les statuts</option>
            {Object.entries(STATUT_SUIVI_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-0">
          <Label htmlFor="suivi-niveau">Niveau</Label>
          <Select id="suivi-niveau" value={value.niveau} onChange={set("niveau")}>
            <option value="">Tous les niveaux</option>
            <option value="LEGER">Léger</option>
            <option value="MOYEN">Moyen</option>
            <option value="LOURD">Lourd</option>
          </Select>
        </div>
        <div className="min-w-0">
          <Label htmlFor="suivi-recueil">Recueil</Label>
          <Select id="suivi-recueil" value={value.recueil} onChange={set("recueil")}>
            <option value="">Tous les recueils</option>
            <option value="R189">Recueil des 189 sujets</option>
            <option value="R275">Recueil complémentaire (275)</option>
            <option value="PROPOSITION">Sujets proposés en ligne</option>
          </Select>
        </div>
        <div className="min-w-0">
          <Label htmlFor="suivi-province">Province</Label>
          <Input id="suivi-province" value={value.province} onChange={set("province")} placeholder="Toutes provinces" />
        </div>
        {portefeuilles && portefeuilles.some((p) => p.responsableId) && (
          <div className="min-w-0">
            <Label htmlFor="suivi-responsable">Responsable de suivi</Label>
            <Select id="suivi-responsable" value={value.responsable} onChange={set("responsable")}>
              <option value="">Tous les responsables</option>
              {portefeuilles
                .filter((p) => p.responsableId)
                .map((p) => (
                  <option key={p.responsableId} value={p.responsableId ?? ""}>
                    {p.responsable}
                  </option>
                ))}
            </Select>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function ExportButtons({ filtres }: { filtres: FiltresSuivi }) {
  const q = filtresQuery(filtres);
  const day = new Date().toISOString().slice(0, 10);
  return (
    <div className="flex flex-wrap gap-2">
      <CsvButton
        path={`/admin/sujets-suivi/export/xlsx${q}`}
        filename={`Tableau_Suivi_Validation_Cahiers_des_Charges_GCL_${day}.xlsx`}
        label="Exporter en Excel"
      />
      <CsvButton path={`/admin/sujets-suivi/export/csv${q}`} filename={`Tableau_Suivi_Validation_Cahiers_des_Charges_GCL_${day}.csv`} />
    </div>
  );
}

function StatutBadge({ ligne }: { ligne: LigneSuivi }) {
  return <Badge tone={STATUT_SUIVI_TONES[ligne.statutSuivi]}>{ligne.statutValidation}</Badge>;
}

function Validations({ ligne }: { ligne: LigneSuivi }) {
  const entreprise = ligne.validationsEntreprise > 0;
  const institution = ligne.validationsInstitution > 0;
  return (
    <span className="text-xs text-muted-foreground">
      Entreprise : {entreprise ? "obtenue" : "requise"}
      {ligne.institutionRequise && <> ; institution : {institution ? "obtenue" : "requise"}</>}
      {ligne.validationsEnAttente > 0 && <> ; {ligne.validationsEnAttente} en vérification</>}
    </span>
  );
}

const DETAIL: [keyof LigneSuivi, string][] = [
  ["recueil", "Recueil"],
  ["province", "Province"],
  ["financement", "Financement"],
  ["acheteurs", "Acheteurs à consulter"],
  ["entreprisesConsultees", "Entreprises consultées"],
  ["dateEnvoi", "Date d'envoi"],
  ["dateReponse", "Date de réponse"],
  ["modificationsDemandees", "Modifications demandées"],
  ["lettreInteret", "Lettre d'intérêt"],
  ["engagementObtenu", "Engagement obtenu"],
  ["porteursAdmis", "Porteurs admis"],
  ["porteurRetenu", "Porteur retenu"],
];

function Detail({ ligne, canEdit }: { ligne: LigneSuivi; canEdit: boolean }) {
  const qc = useQueryClient();
  const { push } = useToast();
  const [observations, setObservations] = useState(ligne.observations);
  const initialPorteur = Object.entries(PORTEUR_RETENU_LABELS).find(([, l]) => l === ligne.porteurRetenu)?.[0] ?? "";
  const [porteur, setPorteur] = useState(initialPorteur);
  const save = useMutation({
    mutationFn: () => apiClient.put(`/admin/sujets-suivi/${ligne.code}/observations`, { observations, porteurRetenu: porteur }),
    onSuccess: () => {
      push({ title: "Observations enregistrées", variant: "success" });
      qc.invalidateQueries({ queryKey: ["sujets-suivi"] });
    },
    onError: (e) => push({ title: "Enregistrement impossible", description: errorMessage(e), variant: "error" }),
  });
  return (
    <div className="space-y-4 border-t border-border bg-surface-muted/40 p-4">
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {DETAIL.map(([key, label]) => (
          <div key={key} className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
            <dd className="break-words text-foreground">{String(ligne[key] ?? "") || "Non renseigné"}</dd>
          </div>
        ))}
        {ligne.participationUsd !== null && (
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">Participation de l&apos;entreprise (confidentiel)</dt>
            <dd className="text-foreground">{usd(ligne.participationUsd)}</dd>
          </div>
        )}
      </dl>
      <AppuisSujet code={ligne.code} />
      {canEdit ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 sm:col-span-2">
            <Label htmlFor={`obs-${ligne.code}`}>Observations</Label>
            <Textarea id={`obs-${ligne.code}`} value={observations} maxLength={2000} onChange={(e) => setObservations(e.target.value)} />
          </div>
          <div className="min-w-0">
            <Label htmlFor={`porteur-${ligne.code}`}>Porteur retenu</Label>
            <Select id={`porteur-${ligne.code}`} value={porteur} onChange={(e) => setPorteur(e.target.value)}>
              <option value="">Déduit de l&apos;attribution</option>
              {Object.entries(PORTEUR_RETENU_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex items-end">
            <Button onClick={() => save.mutate()} loading={save.isPending}>
              <Save className="h-4 w-4" aria-hidden /> Enregistrer
            </Button>
          </div>
        </div>
      ) : (
        ligne.observations && <p className="text-sm text-foreground">Observations : {ligne.observations}</p>
      )}
    </div>
  );
}

export function SuiviTableau({ filtres }: { filtres: FiltresSuivi }) {
  const { roles } = useSession();
  const canEdit = roles.includes("ADMIN") || roles.includes("FOLLOWUP_OFFICER");
  const [open, setOpen] = useState<string | null>(null);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["sujets-suivi", "lignes", filtres],
    queryFn: async () => (await apiClient.get<{ items: LigneSuivi[]; total: number }>(`/admin/sujets-suivi${filtresQuery(filtres)}`)).data,
  });
  if (isLoading) return <Skeleton className="h-64" />;
  if (error) return <LoadError error={error} onRetry={() => void refetch()} />;
  const items = data?.items ?? [];
  if (items.length === 0) return <EmptyState title="Aucun sujet" description="Aucun sujet ne correspond aux filtres." />;
  return (
    <Card className="overflow-hidden">
      <p className="border-b border-border px-4 py-2 text-sm text-muted-foreground" data-testid="suivi-total">
        {data?.total} sujet(s)
      </p>
      <ul className="divide-y divide-border" data-testid="suivi-lignes">
        {items.map((l) => {
          const expanded = open === l.code;
          return (
            <li key={l.code} data-testid={`suivi-ligne-${l.code}`}>
              <button
                type="button"
                className="focus-ring grid w-full min-w-0 gap-2 p-4 text-left hover:bg-surface-muted/60 md:grid-cols-[minmax(0,2.5fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.6fr)_auto] md:items-center"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : l.code)}
              >
                <span className="min-w-0">
                  <span className="block font-mono text-xs text-muted-foreground">{l.code}</span>
                  <span className="block break-words text-sm font-medium text-foreground">{l.titre}</span>
                </span>
                <span className="text-sm text-foreground">
                  {l.guichet} · {l.niveau}
                  <span className="block text-xs text-muted-foreground">{usd(l.apportUsd)}</span>
                </span>
                <span className="flex min-w-0 flex-col items-start gap-1">
                  <StatutBadge ligne={l} />
                  <Validations ligne={l} />
                </span>
                <span className="min-w-0 text-xs text-muted-foreground">
                  {l.responsable ?? "Sans responsable affecté"}
                  {l.dateEnvoi && <span className="block">Envoi : {l.dateEnvoi}</span>}
                  {l.dateReponse && <span className="block">Réponse : {l.dateReponse}</span>}
                </span>
                <span className="justify-self-end text-muted-foreground" aria-hidden>
                  {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </span>
              </button>
              {expanded && <Detail ligne={l} canEdit={canEdit} />}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
