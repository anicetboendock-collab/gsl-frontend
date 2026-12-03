"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";
import { formatDate } from "@/lib/dashboard";
import {
  NIVEAU_LABELS,
  NIVEAU_TONE,
  STATUT_TONE,
  formatTaille,
  referencePath,
  type Compte,
  type EffetNominatif,
  type FicheGestion,
  type Referentiel,
  type StatutVersion,
} from "@/lib/documentaire";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { LoadError } from "@/components/admin-programme/kit";

const TRANSITIONS: Record<StatutVersion, { statut: StatutVersion; label: string }[]> = {
  BROUILLON: [{ statut: "PROJET", label: "Passer au statut « projet »" }],
  PROJET: [
    { statut: "ADOPTE", label: "Adopter" },
    { statut: "BROUILLON", label: "Revenir au brouillon" },
  ],
  ADOPTE: [{ statut: "ABROGE", label: "Abroger" }],
  REMPLACE: [],
  ABROGE: [],
};

function useAction() {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<unknown>, succes: string) {
    setBusy(true);
    try {
      await fn();
      push({ variant: "success", title: succes });
      return true;
    } catch (error) {
      push({ variant: "error", title: "Action impossible", description: errorMessage(error) });
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}

/** Recherche d'un compte à désigner (liste nominative, titulaires de la fonction). */
function ChercherCompte({ onChoisir, label }: { onChoisir: (c: Compte) => void; label: string }) {
  const [terme, setTerme] = useState("");
  const [resultats, setResultats] = useState<Compte[]>([]);
  useEffect(() => {
    if (terme.trim().length < 3) {
      setResultats([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        setResultats((await apiClient.get<Compte[]>(`/documentaire/comptes?q=${encodeURIComponent(terme.trim())}`)).data ?? []);
      } catch {
        setResultats([]);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [terme]);
  return (
    <div className="space-y-2">
      <Input aria-label={label} placeholder={label} value={terme} onChange={(e) => setTerme(e.target.value)} />
      {resultats.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {resultats.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm hover:bg-surface-muted"
                onClick={() => {
                  onChoisir(c);
                  setTerme("");
                }}
              >
                {c.nom} <span className="text-muted-foreground">({c.email})</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Versions({ fiche, gestion, refresh }: { fiche: FicheGestion; gestion: boolean; refresh: () => Promise<unknown> }) {
  const { busy, run } = useAction();
  const [cible, setCible] = useState<{ id: string; statut: StatutVersion } | null>(null);
  const [adoption, setAdoption] = useState({ dateAdoption: "", deliberation: "", dateEntreeVigueur: "" });

  async function changer(id: string, statut: StatutVersion) {
    const corps: Record<string, string | null> = { statut };
    if (statut === "ADOPTE" || statut === "ABROGE") {
      corps.deliberation = adoption.deliberation;
      corps.dateAdoption = statut === "ADOPTE" ? adoption.dateAdoption || null : null;
      corps.dateEntreeVigueur = adoption.dateEntreeVigueur || null;
    }
    const ok = await run(() => apiClient.post(`/documentaire/versions/${id}/statut`, corps), "Statut modifié");
    if (ok) {
      setCible(null);
      setAdoption({ dateAdoption: "", deliberation: "", dateEntreeVigueur: "" });
      await refresh();
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Versions</CardTitle>
        <CardDescription>Un seul « adopté » par référence : l&apos;adoption fait passer la version précédente à « remplacé ».</CardDescription>
      </CardHeader>
      <CardContent>
        {fiche.versions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucune version déposée{fiche.fichierAttendu ? " : fichier attendu du Secrétariat Général" : ""}
            {fiche.versionPrevue ? ` (version ${fiche.versionPrevue} annoncée)` : ""}.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {fiche.versions.map((v) => (
              <li key={v.id} className="space-y-2 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">Version {v.numero}</span>
                  <Badge tone={STATUT_TONE[v.statut]}>{v.statutLabel}</Badge>
                  {v.pages !== undefined && (
                    <span className="text-muted-foreground">
                      {v.pages} pages · {formatTaille(v.taille)}
                      {v.dateAdoption && ` · adoptée le ${formatDate(v.dateAdoption)} (${v.deliberation})`}
                    </span>
                  )}
                </div>
                {v.empreinte && <p className="break-all font-mono text-xs text-muted-foreground">SHA-256 {v.empreinte}</p>}
                {gestion && (
                  <div className="flex flex-wrap gap-2">
                    {TRANSITIONS[v.statut].map((t) =>
                      t.statut === "ADOPTE" || t.statut === "ABROGE" ? (
                        <Button key={t.statut} size="sm" variant="outline" onClick={() => setCible({ id: v.id, statut: t.statut })}>
                          {t.label}…
                        </Button>
                      ) : (
                        <Button key={t.statut} size="sm" variant="outline" loading={busy} onClick={() => changer(v.id, t.statut)}>
                          {t.label}
                        </Button>
                      ),
                    )}
                  </div>
                )}
                {cible?.id === v.id && (
                  <div className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-3">
                    {cible.statut === "ADOPTE" && (
                      <div>
                        <Label htmlFor="gd-date-adoption">Date d&apos;adoption</Label>
                        <Input id="gd-date-adoption" type="date" value={adoption.dateAdoption} onChange={(e) => setAdoption({ ...adoption, dateAdoption: e.target.value })} />
                      </div>
                    )}
                    <div>
                      <Label htmlFor="gd-deliberation">Délibération ou procès-verbal</Label>
                      <Input
                        id="gd-deliberation"
                        placeholder="GCL/CA/DEL/2026/01"
                        value={adoption.deliberation}
                        onChange={(e) => setAdoption({ ...adoption, deliberation: e.target.value })}
                      />
                    </div>
                    {cible.statut === "ADOPTE" && (
                      <div>
                        <Label htmlFor="gd-vigueur">Entrée en vigueur (facultatif)</Label>
                        <Input id="gd-vigueur" type="date" value={adoption.dateEntreeVigueur} onChange={(e) => setAdoption({ ...adoption, dateEntreeVigueur: e.target.value })} />
                      </div>
                    )}
                    <div className="flex gap-2 sm:col-span-3">
                      <Button size="sm" loading={busy} onClick={() => changer(v.id, cible.statut)}>
                        {cible.statut === "ADOPTE" ? "Confirmer l'adoption" : "Confirmer l'abrogation"}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setCible(null)}>
                        Annuler
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function Depot({ fiche, refresh }: { fiche: FicheGestion; refresh: () => Promise<unknown> }) {
  const { busy, run } = useAction();
  const [numero, setNumero] = useState(fiche.versionPrevue || "");
  const [statut, setStatut] = useState<"BROUILLON" | "PROJET" | "REMPLACE">("PROJET");
  const [notes, setNotes] = useState("");
  const [pdf, setPdf] = useState<File | null>(null);
  const [source, setSource] = useState<File | null>(null);

  async function deposer() {
    if (!pdf) return;
    const data = new FormData();
    data.append("numero", numero);
    data.append("statut", statut);
    data.append("notesDeVersion", notes);
    data.append("pdf", pdf);
    if (source) data.append("source", source);
    const ok = await run(() => apiClient.upload(`/documentaire/registre/${fiche.id}/versions`, data), "Version déposée");
    if (ok) {
      setPdf(null);
      setSource(null);
      setNotes("");
      await refresh();
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Déposer une version</CardTitle>
        <CardDescription>
          PDF obligatoire ({fiche.tailleMaxMo} Mo au plus), source Word facultative (visible du seul propriétaire et du Secrétariat Général).
          Toute correction, même d&apos;une coquille, est une nouvelle version.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="gd-numero">Numéro de version</Label>
          <Input id="gd-numero" value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="2.0 ou Projet" />
        </div>
        <div>
          <Label htmlFor="gd-statut-initial">Statut initial</Label>
          <Select id="gd-statut-initial" value={statut} onChange={(e) => setStatut(e.target.value as typeof statut)}>
            <option value="PROJET">Projet (espace des administrateurs)</option>
            <option value="BROUILLON">Brouillon</option>
            <option value="REMPLACE">Remplacé (reprise d&apos;une ancienne version)</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="gd-pdf">PDF</Label>
          <Input id="gd-pdf" type="file" accept="application/pdf" onChange={(e) => setPdf(e.target.files?.[0] ?? null)} />
        </div>
        <div>
          <Label htmlFor="gd-source">Source Word (.docx)</Label>
          <Input id="gd-source" type="file" accept=".docx" onChange={(e) => setSource(e.target.files?.[0] ?? null)} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="gd-notes">Notes de version</Label>
          <Textarea id="gd-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <Button loading={busy} disabled={!pdf || !numero} onClick={deposer}>
            Déposer
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Droits({ fiche, referentiel: ref, refresh }: { fiche: FicheGestion; referentiel: Referentiel; refresh: () => Promise<unknown> }) {
  const { busy, run } = useAction();
  const [autorises, setAutorises] = useState(fiche.profilsAutorises);
  const [exclus, setExclus] = useState(fiche.profilsExclus);
  const [nominatifs, setNominatifs] = useState(fiche.nominatifs);
  const [titulaires, setTitulaires] = useState(fiche.titulaires);

  const basculer = (liste: string[], valeur: string, coche: boolean) => (coche ? [...liste, valeur] : liste.filter((x) => x !== valeur));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Droits</CardTitle>
        <CardDescription>
          Les droits par défaut suivent la matrice des profils ; ils sont complétés ou restreints ici. Toute modification est journalisée.
          {fiche.niveau === "STRICT" && " Strictement confidentiel : personnes désignées seulement, jamais F4."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              ["Profils autorisés en complément", autorises, setAutorises],
              ["Profils exclus", exclus, setExclus],
            ] as const
          ).map(([titre, liste, setListe]) => (
            <fieldset key={titre}>
              <legend className="text-sm font-medium text-foreground">{titre}</legend>
              <div className="mt-2 space-y-1">
                {ref.profils.map((p) => (
                  <label key={p.value} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={liste.includes(p.value)} onChange={(e) => setListe(basculer(liste, p.value, e.target.checked))} />
                    {p.label}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Liste nominative</p>
          {nominatifs.length === 0 && <p className="text-sm text-muted-foreground">Aucune personne désignée.</p>}
          <ul className="divide-y divide-border">
            {nominatifs.map((n) => (
              <li key={n.userId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  {n.nom} <span className="text-muted-foreground">({n.email})</span>
                </span>
                <div className="flex items-center gap-2">
                  <Select
                    aria-label={`Effet pour ${n.nom}`}
                    value={n.effet}
                    onChange={(e) => setNominatifs(nominatifs.map((x) => (x.userId === n.userId ? { ...x, effet: e.target.value as EffetNominatif } : x)))}
                  >
                    {ref.effets.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                  <Button size="sm" variant="ghost" onClick={() => setNominatifs(nominatifs.filter((x) => x.userId !== n.userId))}>
                    Retirer
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <ChercherCompte
            label="Ajouter une personne (nom ou adresse)"
            onChoisir={(c) =>
              !nominatifs.some((x) => x.userId === c.id) &&
              setNominatifs([...nominatifs, { userId: c.id, nom: c.nom, email: c.email, effet: fiche.statutCourant === "PROJET" ? "RELECTEUR" : "LECTEUR" }])
            }
          />
        </div>
        <Button
          loading={busy}
          onClick={async () => {
            if (
              await run(
                () =>
                  apiClient.put(`/documentaire/registre/${fiche.id}/droits`, {
                    profilsAutorises: autorises,
                    profilsExclus: exclus,
                    nominatifs: nominatifs.map((n) => ({ userId: n.userId, effet: n.effet })),
                  }),
                "Droits enregistrés",
              )
            )
              await refresh();
          }}
        >
          Enregistrer les droits
        </Button>

        <div className="space-y-2 border-t border-border pt-4">
          <p className="text-sm font-medium text-foreground">Comptes titulaires de la fonction « {fiche.proprietaire} »</p>
          <HelpText>Ils voient les brouillons et la source Word, et peuvent déposer un brouillon.</HelpText>
          <ul className="divide-y divide-border">
            {titulaires.map((t) => (
              <li key={t.id} className="flex items-center justify-between py-2 text-sm">
                <span>
                  {t.nom} <span className="text-muted-foreground">({t.email})</span>
                </span>
                <Button size="sm" variant="ghost" onClick={() => setTitulaires(titulaires.filter((x) => x.id !== t.id))}>
                  Retirer
                </Button>
              </li>
            ))}
          </ul>
          <ChercherCompte label="Ajouter un titulaire" onChoisir={(c) => !titulaires.some((x) => x.id === c.id) && setTitulaires([...titulaires, c])} />
          <Button
            variant="outline"
            loading={busy}
            onClick={async () => {
              if (await run(() => apiClient.put(`/documentaire/registre/${fiche.id}/titulaires`, { userIds: titulaires.map((t) => t.id) }), "Titulaires enregistrés"))
                await refresh();
            }}
          >
            Enregistrer les titulaires
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Metadonnees({ fiche, referentiel: ref, refresh }: { fiche: FicheGestion; referentiel: Referentiel; refresh: () => Promise<unknown> }) {
  const { busy, run } = useAction();
  const [form, setForm] = useState({
    titre: fiche.titre,
    famille: fiche.famille,
    rubrique: fiche.rubrique,
    niveau: fiche.niveau as string,
    instanceAdoption: fiche.instanceAdoption,
    proprietaire: fiche.proprietaire,
    resumePublic: fiche.resumePublic,
    motsCles: fiche.motsCles.join(", "),
    prochaineRevision: fiche.prochaineRevision ?? "",
    espaces: fiche.espaces as string[],
    lectureObligatoire: fiche.lectureObligatoire,
    lectureProfils: fiche.lectureProfils,
    tailleMaxMo: fiche.tailleMaxMo,
    decisionTaille: fiche.decisionTaille,
  });
  const basculer = (liste: string[], valeur: string, coche: boolean) => (coche ? [...liste, valeur] : liste.filter((x) => x !== valeur));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Fiche</CardTitle>
        <CardDescription>La référence n&apos;est pas modifiable.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="gd-m-titre">Titre officiel</Label>
          <Input id="gd-m-titre" value={form.titre} onChange={(e) => setForm({ ...form, titre: e.target.value })} />
        </div>
        {(
          [
            ["famille", "Famille", ref.familles],
            ["rubrique", "Rubrique", ref.rubriques],
            ["niveau", "Niveau", ref.niveaux],
            ["instanceAdoption", "Instance d'adoption", ref.instances],
          ] as const
        ).map(([cle, label, options]) => (
          <div key={cle}>
            <Label htmlFor={`gd-m-${cle}`}>{label}</Label>
            <Select id={`gd-m-${cle}`} value={form[cle]} onChange={(e) => setForm({ ...form, [cle]: e.target.value })}>
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </div>
        ))}
        <div>
          <Label htmlFor="gd-m-prop">Fonction propriétaire</Label>
          <Input id="gd-m-prop" value={form.proprietaire} onChange={(e) => setForm({ ...form, proprietaire: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="gd-m-revision">Prochaine révision</Label>
          <Input id="gd-m-revision" type="date" value={form.prochaineRevision} onChange={(e) => setForm({ ...form, prochaineRevision: e.target.value })} />
          <HelpText>Alerte au propriétaire et au Secrétariat Général 30 jours avant.</HelpText>
        </div>
        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-medium text-foreground">Espaces de destination</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {ref.espaces.map((o) => (
              <label key={o.value} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.espaces.includes(o.value)} onChange={(e) => setForm({ ...form, espaces: basculer(form.espaces, o.value, e.target.checked) })} />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="sm:col-span-2">
          <Label htmlFor="gd-m-resume">Résumé public</Label>
          <Textarea id="gd-m-resume" rows={3} value={form.resumePublic} onChange={(e) => setForm({ ...form, resumePublic: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="gd-m-mots">Mots-clés</Label>
          <Input id="gd-m-mots" value={form.motsCles} onChange={(e) => setForm({ ...form, motsCles: e.target.value })} />
        </div>
        <fieldset className="sm:col-span-2">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={form.lectureObligatoire} onChange={(e) => setForm({ ...form, lectureObligatoire: e.target.checked })} />
            Lecture obligatoire (accusé « J&apos;ai lu et j&apos;accepte »)
          </label>
          {form.lectureObligatoire && (
            <div className="mt-2 flex flex-wrap gap-3">
              {ref.profils.map((p) => (
                <label key={p.value} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.lectureProfils.includes(p.value)}
                    onChange={(e) => setForm({ ...form, lectureProfils: basculer(form.lectureProfils, p.value, e.target.checked) })}
                  />
                  {p.label}
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <div>
          <Label htmlFor="gd-m-taille">Taille maximale du PDF</Label>
          <Select id="gd-m-taille" value={String(form.tailleMaxMo)} onChange={(e) => setForm({ ...form, tailleMaxMo: Number(e.target.value) })}>
            <option value="10">10 Mo</option>
            <option value="40">40 Mo (document illustré, sur décision)</option>
          </Select>
        </div>
        {form.tailleMaxMo === 40 && (
          <div>
            <Label htmlFor="gd-m-decision">Décision du Secrétariat Général</Label>
            <Input id="gd-m-decision" value={form.decisionTaille} onChange={(e) => setForm({ ...form, decisionTaille: e.target.value })} />
          </div>
        )}
        <div className="sm:col-span-2">
          <Button
            loading={busy}
            onClick={async () => {
              const corps = {
                ...form,
                prochaineRevision: form.prochaineRevision || null,
                motsCles: form.motsCles
                  .split(",")
                  .map((m) => m.trim())
                  .filter(Boolean),
              };
              if (await run(() => apiClient.patch(`/documentaire/registre/${fiche.id}`, corps), "Fiche enregistrée")) await refresh();
            }}
          >
            Enregistrer la fiche
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Accuses({ fiche }: { fiche: FicheGestion }) {
  const query = useQuery({
    queryKey: ["documentaire", "accuses", fiche.id],
    queryFn: async () =>
      (
        await apiClient.get<{ version: string | null; faits: (Compte & { le: string })[]; attendus: Compte[] }>(
          `/documentaire/registre/${fiche.id}/accuses`,
        )
      ).data!,
    enabled: fiche.lectureObligatoire,
  });
  if (!fiche.lectureObligatoire) return null;
  const data = query.data;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Accusés de lecture</CardTitle>
        <CardDescription>Relance automatique après sept jours.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!data?.version ? (
          <p className="text-muted-foreground">Les accusés de lecture commencent à l&apos;adoption.</p>
        ) : (
          <>
            <p>
              Version {data.version} : {data.faits.length} accusé(s), {data.attendus.length} attendu(s).
            </p>
            {data.attendus.length > 0 && (
              <ul className="list-disc pl-5">
                {data.attendus.map((c) => (
                  <li key={c.id}>
                    {c.nom} ({c.email})
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Fiche dans le back-office : versions, dépôt, statuts, métadonnées (Secrétariat Général), droits (Secrétariat Général, F4). */
export default function FicheGestionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { roles } = useSession();
  const gestion = roles.includes("SECRETARIAT_GENERAL");
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["documentaire", "gestion", id],
    queryFn: async () => (await apiClient.get<FicheGestion>(`/documentaire/registre/${id}`)).data!,
  });
  const referentiel = useQuery({
    queryKey: ["documentaire", "referentiel"],
    queryFn: async () => (await apiClient.get<Referentiel>("/documentaire/referentiel")).data!,
    staleTime: Infinity,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["documentaire"] });

  if (query.isLoading || referentiel.isLoading) return <Skeleton className="h-64 w-full" />;
  const failed = [query, referentiel].find((q) => q.isError && q.data === undefined);
  if (failed) return <LoadError error={failed.error} onRetry={() => [query, referentiel].forEach((q) => void q.refetch())} />;
  if (!query.data || !referentiel.data) return <p className="text-sm text-danger">{errorMessage(query.error, "Fiche introuvable.")}</p>;
  const fiche = query.data;

  return (
    <div className="min-w-0 space-y-6" key={`${fiche.id}-${fiche.versions.length}`}>
      <div className="space-y-2">
        <Link href="/documentaire" className="text-sm text-primary underline">
          Retour au registre
        </Link>
        <p className="font-mono text-xs text-muted-foreground">{fiche.reference}</p>
        <h1 className="font-display text-2xl font-bold text-foreground [overflow-wrap:anywhere]">{fiche.titre}</h1>
        <div className="flex flex-wrap gap-2">
          <Badge tone={NIVEAU_TONE[fiche.niveau]}>{NIVEAU_LABELS[fiche.niveau]}</Badge>
          {fiche.fichierAttendu && <Badge tone="warning">Fichier attendu du Secrétariat Général</Badge>}
          {gestion && fiche.versions.length > 0 && (
            <Link className="text-sm text-primary underline" href={`/documents/${referencePath(fiche.reference)}`}>
              Consulter la fiche publiée
            </Link>
          )}
        </div>
      </div>
      <Versions fiche={fiche} gestion={gestion} refresh={refresh} />
      {gestion && <Depot fiche={fiche} refresh={refresh} />}
      <Droits fiche={fiche} referentiel={referentiel.data} refresh={refresh} />
      {gestion && <Metadonnees fiche={fiche} referentiel={referentiel.data} refresh={refresh} />}
      {gestion && <Accuses fiche={fiche} />}
    </div>
  );
}
