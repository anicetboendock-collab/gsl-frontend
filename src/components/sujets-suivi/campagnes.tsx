"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Send, Upload } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";
import { CsvButton, formatDateTime } from "@/components/public-forms/admin-kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import {
  BASE_LEGALE_LABELS,
  CAMPAGNE_STATUT_LABELS,
  GUICHETS_SYNTHESE,
  INVITATION_STATUT_LABELS,
  TYPE_CONTACT_LABELS,
  type Campagne,
  type Destinataire,
  type InvitationsStats,
  pct,
} from "./api";
import { LoadError } from "@/components/admin-programme/kit";

const STATUT_TONES = { BROUILLON: "warning", ENVOYEE: "success", ANNULEE: "muted" } as const;

export function useCanManageCampagnes(): boolean {
  const { roles } = useSession();
  return roles.includes("ADMIN") || roles.includes("FOLLOWUP_OFFICER");
}

function StatsLine({ s }: { s: InvitationsStats }) {
  return (
    <p className="text-xs text-muted-foreground">
      {s.destinataires} destinataire(s) · {s.envoyees} envoyé(s) · {s.consultees} lien(s) ouvert(s) · {s.repondues} réponse(s) (
      {pct(s.tauxReponse)}) · {s.opposition} désinscrit(s)
    </p>
  );
}

export function CampagnesListe() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["sujets-campagnes"],
    queryFn: async () => (await apiClient.get<{ campagne: Campagne }[]>("/admin/sujets-campagnes")).data?.map((x) => x.campagne) ?? [],
  });
  if (isLoading) return <Skeleton className="h-32" />;
  if (error && !data) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!data?.length) return <EmptyState title="Aucune campagne" description="Importez un fichier de contacts pour préparer une première campagne." />;
  return (
    <Card className="overflow-hidden">
      <ul className="divide-y divide-border" data-testid="campagnes-liste">
        {data.map((c) => (
          <li key={c.id} className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <Link href={`/admin/sujets/suivi/campagnes/${c.id}`} className="focus-ring min-w-0 break-words font-medium text-primary-700 underline">
                {c.nom}
              </Link>
              <Badge tone={STATUT_TONES[c.statut]}>{CAMPAGNE_STATUT_LABELS[c.statut]}</Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Créée le {formatDateTime(c.creeLe)}
              {c.lanceeLe && <> ; envoyée le {formatDateTime(c.lanceeLe)}</>} · {BASE_LEGALE_LABELS[c.baseLegale] ?? c.baseLegale}
            </p>
            <StatsLine s={c.statistiques} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Import d'un fichier de contacts : la base légale et l'origine du fichier sont obligatoires (Loi n° 20/017). */
export function CampagneForm({ onCreated }: { onCreated: (id: string) => void }) {
  const { push } = useToast();
  const qc = useQueryClient();
  const [nom, setNom] = useState("");
  const [baseLegale, setBaseLegale] = useState("");
  const [details, setDetails] = useState("");
  const [origine, setOrigine] = useState("");
  const [codes, setCodes] = useState("");
  const [guichets, setGuichets] = useState<string[]>([]);
  const [province, setProvince] = useState("");
  const [lien, setLien] = useState("SUJETS");
  const [relances, setRelances] = useState(true);
  const [fichier, setFichier] = useState<File | null>(null);
  const [error, setError] = useState("");

  const create = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      form.set("nom", nom);
      form.set("baseLegale", baseLegale);
      form.set("baseLegaleDetails", details);
      form.set("origineFichier", origine);
      form.set("sujetsCodes", codes.replace(/\s+/g, ","));
      form.set("guichets", guichets.join(","));
      form.set("province", province);
      form.set("lien", lien);
      form.set("relancesActives", relances ? "true" : "false");
      if (fichier) form.set("fichier", fichier);
      return (await apiClient.upload<{ campagne: Campagne }>("/admin/sujets-campagnes", form)).data!.campagne;
    },
    onSuccess: (c) => {
      push({ title: "Campagne préparée", description: `${c.statistiques.destinataires} destinataire(s) importé(s).`, variant: "success" });
      qc.invalidateQueries({ queryKey: ["sujets-campagnes"] });
      onCreated(c.id);
    },
    onError: (e) => setError(errorMessage(e)),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!fichier) return setError("Joignez le fichier CSV des contacts.");
    if (!baseLegale) return setError("Déclarez la base légale du traitement.");
    if (!codes.trim() && guichets.length === 0) return setError("Choisissez au moins un sujet ou un guichet.");
    create.mutate();
  }

  const toggle = (g: string) => setGuichets((cur) => (cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Nouvelle campagne</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit} data-testid="campagne-form">
          <div className="min-w-0 sm:col-span-2">
            <Label htmlFor="camp-nom">Nom de la campagne</Label>
            <Input id="camp-nom" value={nom} onChange={(e) => setNom(e.target.value)} required minLength={2} maxLength={200} />
          </div>
          <div className="min-w-0 sm:col-span-2">
            <Label htmlFor="camp-fichier">Fichier des contacts (CSV)</Label>
            <Input id="camp-fichier" type="file" accept=".csv,text/csv" onChange={(e) => setFichier(e.target.files?.[0] ?? null)} />
            <HelpText>
              Colonne « email » obligatoire ; « organisation », « type », « province » recommandées. 2 Mo et 5 000 contacts au plus. Les
              coordonnées sont chiffrées ; les adresses désinscrites sont écartées.
            </HelpText>
            <div className="mt-2">
              <CsvButton path="/admin/sujets-campagnes/modele-csv" filename="modele_contacts_campagne.csv" label="Télécharger le modèle" />
            </div>
          </div>
          <div className="min-w-0">
            <Label htmlFor="camp-base">Base légale du traitement</Label>
            <Select id="camp-base" value={baseLegale} onChange={(e) => setBaseLegale(e.target.value)} required>
              <option value="">Choisir</option>
              {Object.entries(BASE_LEGALE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="camp-origine">Origine du fichier</Label>
            <Input id="camp-origine" value={origine} onChange={(e) => setOrigine(e.target.value)} required maxLength={300} />
          </div>
          <div className="min-w-0 sm:col-span-2">
            <Label htmlFor="camp-details">Justification (Loi n° 20/017)</Label>
            <Textarea
              id="camp-details"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              required
              minLength={20}
              maxLength={2000}
              placeholder="Comment les coordonnées ont été obtenues et pourquoi ce traitement est légitime."
            />
          </div>
          <div className="min-w-0 sm:col-span-2">
            <Label htmlFor="camp-codes">Sujets ciblés (codes)</Label>
            <Input id="camp-codes" value={codes} onChange={(e) => setCodes(e.target.value)} placeholder="MPE-MIN-01, MPE-MIN-02" />
          </div>
          <fieldset className="min-w-0 sm:col-span-2">
            <legend className="mb-1.5 text-sm font-medium text-foreground">Guichets ciblés (tous leurs sujets à valider)</legend>
            <div className="flex flex-wrap gap-2">
              {GUICHETS_SYNTHESE.filter((g) => g !== "DSEC").map((g) => {
                const value = g === "TRANSVERSAL" ? g : `GCL-${g}`;
                return (
                  <label key={g} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm">
                    <input type="checkbox" checked={guichets.includes(value)} onChange={() => toggle(value)} />
                    {g === "TRANSVERSAL" ? "Transversal" : g}
                  </label>
                );
              })}
            </div>
            <HelpText>Les sujets du guichet DSEC suivent la procédure hors ligne : ils ne sont jamais inclus.</HelpText>
          </fieldset>
          <div className="min-w-0">
            <Label htmlFor="camp-province">Province (facultatif)</Label>
            <Input id="camp-province" value={province} onChange={(e) => setProvince(e.target.value)} placeholder="Toutes provinces" />
          </div>
          <div className="min-w-0">
            <Label htmlFor="camp-lien">Lien dans le courriel</Label>
            <Select id="camp-lien" value={lien} onChange={(e) => setLien(e.target.value)}>
              <option value="SUJETS">Lien direct vers chaque sujet</option>
              <option value="SECTEUR">Lien vers la liste des sujets du secteur</option>
            </Select>
          </div>
          <label className="inline-flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={relances} onChange={(e) => setRelances(e.target.checked)} />
            Relances automatiques à J+7 et J+14
          </label>
          {error && (
            <p className="text-sm text-danger sm:col-span-2" role="alert">
              {error}
            </p>
          )}
          <div className="sm:col-span-2">
            <Button type="submit" loading={create.isPending}>
              <Upload className="h-4 w-4" aria-hidden /> Importer et préparer
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function CampagneDetail({ id }: { id: string }) {
  const qc = useQueryClient();
  const { push } = useToast();
  const canManage = useCanManageCampagnes();
  const campagne = useQuery({
    queryKey: ["sujets-campagnes", id],
    queryFn: async () => (await apiClient.get<{ campagne: Campagne }>(`/admin/sujets-campagnes/${id}`)).data?.campagne,
  });
  const destinataires = useQuery({
    queryKey: ["sujets-campagnes", id, "destinataires"],
    queryFn: async () => (await apiClient.get<Destinataire[]>(`/admin/sujets-campagnes/${id}/destinataires`)).data ?? [],
  });
  const action = useMutation({
    mutationFn: (kind: "lancement" | "annulation") => apiClient.post(`/admin/sujets-campagnes/${id}/${kind}`),
    onSuccess: (_, kind) => {
      push({ title: kind === "lancement" ? "Envoi lancé" : "Campagne annulée", variant: "success" });
      qc.invalidateQueries({ queryKey: ["sujets-campagnes"] });
    },
    onError: (e) => push({ title: "Action impossible", description: errorMessage(e), variant: "error" }),
  });
  if (campagne.isLoading) return <Skeleton className="h-48" />;
  if (campagne.isError && !campagne.data) return <LoadError error={campagne.error} onRetry={() => void campagne.refetch()} />;
  if (!campagne.data) return <EmptyState title="Campagne introuvable" />;
  const c = campagne.data;
  return (
    <div className="space-y-6" data-testid="campagne-detail">
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="min-w-0 break-words font-display text-xl font-bold text-foreground">{c.nom}</h2>
            <Badge tone={STATUT_TONES[c.statut]}>{CAMPAGNE_STATUT_LABELS[c.statut]}</Badge>
          </div>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Base légale</dt>
              <dd>{BASE_LEGALE_LABELS[c.baseLegale] ?? c.baseLegale}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Origine du fichier</dt>
              <dd className="break-words">{c.origineFichier}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted-foreground">Justification</dt>
              <dd className="break-words">{c.baseLegaleDetails}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted-foreground">Sujets {c.statut === "BROUILLON" ? "qui seront proposés" : "proposés"}</dt>
              <dd className="break-words font-mono text-xs">{c.sujets?.length ? c.sujets.join(", ") : "Aucun sujet à valider dans ce ciblage"}</dd>
            </div>
          </dl>
          <StatsLine s={c.statistiques} />
          {!!c.rejets?.length && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">{c.rejets.length} ligne(s) écartée(s) à l&apos;import</summary>
              <ul className="mt-2 space-y-1 text-xs">
                {c.rejets.map((r) => (
                  <li key={r.ligne}>
                    Ligne {r.ligne} : {r.motif}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {canManage && c.statut !== "ANNULEE" && (
            <div className="flex flex-wrap gap-2">
              {c.statut === "BROUILLON" && (
                <Button onClick={() => action.mutate("lancement")} loading={action.isPending} disabled={!c.sujets?.length}>
                  <Send className="h-4 w-4" aria-hidden /> Lancer l&apos;envoi
                </Button>
              )}
              <Button variant="outline" onClick={() => action.mutate("annulation")} loading={action.isPending}>
                <Ban className="h-4 w-4" aria-hidden /> Annuler la campagne
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle className="text-base">Destinataires</CardTitle>
        </CardHeader>
        {destinataires.isError && !destinataires.data ? (
          <div className="p-4">
            <LoadError error={destinataires.error} onRetry={() => void destinataires.refetch()} />
          </div>
        ) : destinataires.isLoading ? (
          <Skeleton className="m-4 h-24" />
        ) : (
          <ul className="divide-y divide-border" data-testid="campagne-destinataires">
            {(destinataires.data ?? []).map((d) => (
              <li key={d.id} className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 p-4 text-sm">
                <span className="min-w-0 flex-1 break-words font-medium text-foreground">
                  {d.organisation || "Organisation non nommée"}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {d.emailMasque} · {TYPE_CONTACT_LABELS[d.typeContact] ?? d.typeContact}
                    {d.province && <> · {d.province}</>}
                    {d.compteExistant && <> · compte existant</>}
                  </span>
                </span>
                <Badge tone={d.statut === "ENVOYEE" ? "success" : d.statut === "ECHEC" ? "danger" : "muted"}>
                  {INVITATION_STATUT_LABELS[d.statut] ?? d.statut}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {d.envoyeeLe ? `Envoi ${formatDateTime(d.envoyeeLe)}` : ""}
                  {d.relances > 0 && ` · ${d.relances} relance(s)`}
                  {d.consulteeLe && " · lien ouvert"}
                  {d.utiliseeLe && " · lien utilisé"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
