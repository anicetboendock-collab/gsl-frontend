"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp, Search } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { type ClasseurExemplaire, formatDateTime, STATUT_TONE } from "@/lib/classeurs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

interface VersionModele {
  id: string;
  version: string;
  libelleVersion: string;
  identifiantModele: string;
  statut: "EN_VIGUEUR" | "REMPLACEE" | "RETIREE";
  statutLibelle: string;
  empreinteStructure: string;
  empreinteDonnees: string;
  nomFichier: string;
  tailleOctets: number;
  miseEnLigneLe: string;
  remplaceeLe: string | null;
  accepteeJusquau: string | null;
  retireeLe: string | null;
  motifRetrait: string | null;
  exemplaires: number;
}

interface AdminOutils {
  parametres: { delaiVersionPrecedenteJours: number; conservationAnnees: number; tailleMaxMo: number; moteurRecalcul: string; moteurDisponible: boolean };
  outils: { code: string; reference: string; libelle: string; roles: string[]; actif: boolean; dernierNumero: number; versions: VersionModele[] }[];
}

interface AdminListe {
  total: number;
  items: { exemplaire: ClasseurExemplaire; titulaireEmail: string; nombreDepots: number }[];
}

/**
 * Administration des classeurs du Programme (specification GCL-CLS-2026-01-DEV) : enregistrement d'une version de modele
 * (empreinte de structure calculee par la plateforme), retrait d'une version, registre des exemplaires et revocation.
 */
export default function AdminClasseursPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "classeurs", "outils"],
    queryFn: async () => (await apiClient.get<AdminOutils>("/admin/classeurs/outils")).data!,
    retry: false,
  });
  return (
    <div className="space-y-6">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold tracking-tight">Classeurs du Programme</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Aucun exemplaire n&apos;est délivré à partir d&apos;un modèle non enregistré. Chaque exemplaire reçoit un numéro jamais réutilisé ; seuls
          les résultats recalculés par la plateforme font foi.
        </p>
      </div>
      {isError && isRefusal(error) && <EmptyState title="Module indisponible" description="Le contrôle des classeurs n'est pas ouvert sur ce serveur." />}
      {isError && !data && !isRefusal(error) && <LoadError error={error} onRetry={() => void refetch()} />}
      {isLoading && <Skeleton className="h-40 w-full" />}
      {data && (
        <>
          <Card>
            <CardContent className="grid gap-3 p-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <p>
                <span className="block text-muted-foreground">Acceptation d&apos;une version remplacée</span>
                {data.parametres.delaiVersionPrecedenteJours} jours
              </p>
              <p>
                <span className="block text-muted-foreground">Conservation</span>
                {data.parametres.conservationAnnees} ans après la clôture du dossier
              </p>
              <p>
                <span className="block text-muted-foreground">Taille maximale d&apos;un dépôt</span>
                {data.parametres.tailleMaxMo} Mo
              </p>
              <p>
                <span className="block text-muted-foreground">Recalcul par la plateforme</span>
                {data.parametres.moteurDisponible ? `moteur ${data.parametres.moteurRecalcul}` : "aucun moteur installé"}
              </p>
            </CardContent>
          </Card>
          <EnregistrerVersion outils={data.outils.map((o) => ({ code: o.code, libelle: o.libelle }))} />
          {data.outils.map((outil) => (
            <Card key={outil.code}>
              <CardContent className="space-y-3 p-5">
                <h2 className="font-display text-lg font-semibold [overflow-wrap:anywhere]">
                  {outil.libelle} <span className="font-mono text-sm text-muted-foreground">({outil.code})</span>
                </h2>
                <p className="text-sm text-muted-foreground">
                  {outil.dernierNumero} exemplaire(s) délivré(s) · profils : {outil.roles.join(", ")}
                </p>
                {outil.versions.length === 0 ? (
                  <p className="text-sm text-warning">Aucune version enregistrée : le classeur ne peut pas être délivré.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {outil.versions.map((v) => (
                      <VersionItem key={v.id} version={v} />
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
          <Registre />
        </>
      )}
    </div>
  );
}

function EnregistrerVersion({ outils }: { outils: { code: string; libelle: string }[] }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [outil, setOutil] = useState(outils[0]?.code ?? "");
  const [version, setVersion] = useState("");
  const [libelle, setLibelle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const send = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      form.append("outil", outil);
      form.append("version", version);
      form.append("libelleVersion", libelle);
      form.append("file", file as File);
      return (await apiClient.upload<VersionModele>("/admin/classeurs/versions", form)).data!;
    },
    onSuccess: (v) => {
      push({ variant: "success", title: `Version ${v.version} enregistrée`, description: `Empreinte de structure ${v.empreinteStructure.slice(0, 12)}…` });
      setVersion("");
      setLibelle("");
      setFile(null);
      if (input.current) input.current.value = "";
      queryClient.invalidateQueries({ queryKey: ["admin", "classeurs"] });
    },
    onError: (error) => push({ variant: "error", title: "Enregistrement refusé", description: errorMessage(error) }),
  });
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
          <FileUp className="h-5 w-5 text-primary" aria-hidden /> Enregistrer une version de modèle
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Label htmlFor="classeur-outil">Outil</Label>
            <Select id="classeur-outil" value={outil} onChange={(e) => setOutil(e.target.value)}>
              {outils.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.code}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="classeur-version">Version</Label>
            <Input id="classeur-version" value={version} maxLength={20} placeholder="1.0" onChange={(e) => setVersion(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="classeur-libelle">Libellé de la version</Label>
            <Input id="classeur-libelle" value={libelle} maxLength={80} placeholder="1.0, novembre 2026" onChange={(e) => setLibelle(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="classeur-modele">Modèle (.xlsx)</Label>
            <input
              id="classeur-modele"
              ref={input}
              type="file"
              accept=".xlsx"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="focus-ring mt-1 block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            />
          </div>
        </div>
        <Button onClick={() => send.mutate()} loading={send.isPending} disabled={!file || !version.trim() || !outil} className="w-full sm:w-auto">
          Enregistrer la version
        </Button>
      </CardContent>
    </Card>
  );
}

function VersionItem({ version: v }: { version: VersionModele }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [retrait, setRetrait] = useState(false);
  const [motif, setMotif] = useState("");
  const retirer = useMutation({
    mutationFn: () => apiClient.post(`/admin/classeurs/versions/${v.id}/retrait`, { motif }),
    onSuccess: () => {
      push({ variant: "success", title: `Version ${v.version} retirée` });
      queryClient.invalidateQueries({ queryKey: ["admin", "classeurs"] });
    },
    onError: (error) => push({ variant: "error", title: "Retrait impossible", description: errorMessage(error) }),
  });
  return (
    <li className="space-y-2 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">Version {v.libelleVersion || v.version}</span>
        <Badge tone={STATUT_TONE[v.statut] ?? "muted"}>{v.statutLibelle}</Badge>
        <span className="text-muted-foreground">
          mise en ligne le {formatDateTime(v.miseEnLigneLe)} · {v.exemplaires} exemplaire(s)
          {v.accepteeJusquau ? ` · acceptée au dépôt jusqu'au ${formatDateTime(v.accepteeJusquau)}` : ""}
        </span>
      </div>
      <p className="font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">Structure : {v.empreinteStructure}</p>
      {v.motifRetrait && <p className="text-danger">Motif du retrait : {v.motifRetrait}</p>}
      {v.statut !== "RETIREE" &&
        (retrait ? (
          <div className="space-y-2">
            <Label htmlFor={`motif-${v.id}`}>Motif du retrait</Label>
            <Textarea id={`motif-${v.id}`} rows={2} maxLength={2000} value={motif} onChange={(e) => setMotif(e.target.value)} />
            <div className="flex gap-2">
              <Button size="sm" variant="danger" onClick={() => retirer.mutate()} loading={retirer.isPending} disabled={motif.trim().length < 5}>
                Retirer la version
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setRetrait(false)}>
                Annuler
              </Button>
            </div>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setRetrait(true)}>
            Retirer
          </Button>
        ))}
    </li>
  );
}

function Registre() {
  const [q, setQ] = useState("");
  const [statut, setStatut] = useState("");
  const [recherche, setRecherche] = useState({ q: "", statut: "" });
  const params = new URLSearchParams();
  if (recherche.q) params.set("q", recherche.q);
  if (recherche.statut) params.set("statut", recherche.statut);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "classeurs", "exemplaires", recherche],
    queryFn: async () => (await apiClient.get<AdminListe>(`/admin/classeurs/exemplaires?${params.toString()}`)).data!,
  });
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <h2 className="font-display text-lg font-semibold">Registre des exemplaires {data ? `(${data.total})` : ""}</h2>
        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            setRecherche({ q, statut });
          }}
        >
          <div className="min-w-0 flex-1">
            <Label htmlFor="classeur-q">Identifiant, nom ou courriel du titulaire</Label>
            <Input id="classeur-q" value={q} maxLength={120} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="classeur-statut">Statut</Label>
            <Select id="classeur-statut" value={statut} onChange={(e) => setStatut(e.target.value)}>
              <option value="">Tous</option>
              <option value="DELIVRE">Délivré</option>
              <option value="DEPOSE">Déposé</option>
              <option value="CONFORME">Conforme</option>
              <option value="NON_CONFORME">Non conforme</option>
              <option value="REVOQUE">Révoqué</option>
            </Select>
          </div>
          <Button type="submit" variant="outline">
            <Search className="h-4 w-4" aria-hidden /> Rechercher
          </Button>
        </form>
        {isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : isError && !data ? (
          <LoadError error={error} onRetry={() => void refetch()} />
        ) : !data || data.items.length === 0 ? (
          <EmptyState title="Aucun exemplaire" description="Aucun exemplaire ne correspond à la recherche." />
        ) : (
          <ul className="divide-y divide-border">
            {data.items.map((item) => (
              <ExemplaireItem key={item.exemplaire.identifiant} item={item} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function ExemplaireItem({ item }: { item: AdminListe["items"][number] }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const e = item.exemplaire;
  const [ouvert, setOuvert] = useState(false);
  const [motif, setMotif] = useState("");
  const revoquer = useMutation({
    mutationFn: () => apiClient.post(`/admin/classeurs/exemplaires/${encodeURIComponent(e.identifiant)}/revocation`, { motif }),
    onSuccess: () => {
      push({ variant: "success", title: "Exemplaire révoqué", description: e.identifiant });
      queryClient.invalidateQueries({ queryKey: ["admin", "classeurs"] });
    },
    onError: (error) => push({ variant: "error", title: "Révocation impossible", description: errorMessage(error) }),
  });
  return (
    <li className="space-y-2 py-3 text-sm">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <Link href={`/verifier/classeur/${encodeURIComponent(e.identifiant)}`} className="font-mono text-xs font-medium text-primary-700 hover:underline">
            {e.identifiant}
          </Link>
          <p className="text-muted-foreground [overflow-wrap:anywhere]">
            {e.titulaireNom} · {item.titulaireEmail} · délivré le {formatDateTime(e.delivreLe)} · version {e.version} · {item.nombreDepots} dépôt(s)
          </p>
        </div>
        <Badge tone={STATUT_TONE[e.statut] ?? "muted"} className="self-start">
          {e.statutLibelle}
        </Badge>
      </div>
      {e.motifRevocation && <p className="text-danger">Motif de la révocation : {e.motifRevocation}</p>}
      {e.statut !== "REVOQUE" &&
        (ouvert ? (
          <div className="space-y-2">
            <Label htmlFor={`revocation-${e.identifiant}`}>Motif de la révocation</Label>
            <Textarea id={`revocation-${e.identifiant}`} rows={2} maxLength={2000} value={motif} onChange={(ev) => setMotif(ev.target.value)} />
            <div className="flex gap-2">
              <Button size="sm" variant="danger" onClick={() => revoquer.mutate()} loading={revoquer.isPending} disabled={motif.trim().length < 5}>
                Révoquer
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setOuvert(false)}>
                Annuler
              </Button>
            </div>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setOuvert(true)}>
            Révoquer
          </Button>
        ))}
    </li>
  );
}
