"use client";

import Link from "next/link";
import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Search } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  CAHIER_RUBRIQUES,
  PROPOSITION_TONES,
  formatDate,
  sujetQuery,
  type AdminFiche,
  type AdminRow,
  type Cahier,
  type Proposition,
  type Validation,
  type Verrou,
} from "@/lib/sujets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { CahierView, StatutBadge, VerificationBadge } from "@/components/sujets/display";
import { ErrorNote, Fieldset, SujetsGate } from "@/components/sujets/common";
import { ReponsesLibellees } from "@/components/sujets/reponses";
import { useSujetsReferentiels } from "@/components/sujets/use-sujets";

/**
 * Administration du module (GCL-SPEC-DASH-2026-01 §4.9 ; GCL-SPEC-VAL-2026-01 §7.1 et §7.3) : catalogue avec états,
 * fiche (versions, historique, validations), publication, correction du guichet et de la validation institutionnelle,
 * nouvelle version du cahier, relance d'une validation en attente, vérification des validations, revue de
 * recevabilité, verrous rapprochés ou transformés. Le tableau de suivi et ses exports sont au Lot 3b (`/admin/sujets/suivi`).
 */

// --- Catalogue ------------------------------------------------------------------------------------------------------

export function AdminCatalogue() {
  const refs = useSujetsReferentiels();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["admin-sujets", filters, page],
    queryFn: async () =>
      (await apiClient.get<{ items: AdminRow[]; total: number; page: number; pageSize: number; parStatut: Record<string, number> }>(`/admin/sujets${sujetQuery({ ...filters, page, pageSize: 50 })}`)).data!,
    placeholderData: keepPreviousData,
    enabled: Boolean(refs.data),
  });
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.pageSize)) : 1;
  const set = (k: string, v: string) => setDraft((d) => ({ ...d, [k]: v }));
  return (
    <SujetsGate>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-bold">Sujets : catalogue</h1>
          <Link href="/admin/sujets/verification" className="focus-ring rounded text-sm font-semibold text-primary hover:underline">
            Vérification des validations
          </Link>
        </div>
        {q.data && (
          <ul className="flex flex-wrap gap-2 text-xs">
            {Object.entries(q.data.parStatut).map(([s, n]) => (
              <li key={s}>
                <Badge tone="muted">
                  {refs.data?.statuts.find((x) => x.value === s)?.label ?? s} : {n}
                </Badge>
              </li>
            ))}
          </ul>
        )}
        <form
          className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setFilters(Object.fromEntries(Object.entries(draft).filter(([, v]) => v)));
          }}
        >
          <div className="sm:col-span-2">
            <Label htmlFor="a-q">Mot-clé</Label>
            <Input id="a-q" value={draft.q ?? ""} onChange={(e) => set("q", e.target.value)} />
          </div>
          <div>
            <Label htmlFor="a-guichet">Guichet</Label>
            <Select id="a-guichet" value={draft.guichet ?? ""} onChange={(e) => set("guichet", e.target.value)}>
              <option value="">Tous</option>
              {refs.data?.guichets.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.value}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="a-statut">Statut</Label>
            <Select id="a-statut" value={draft.statut ?? ""} onChange={(e) => set("statut", e.target.value)}>
              <option value="">Tous</option>
              {refs.data?.statuts.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="a-pub">Publication</Label>
            <Select id="a-pub" value={draft.publie ?? ""} onChange={(e) => set("publie", e.target.value)}>
              <option value="">Tous</option>
              <option value="true">Publiés</option>
              <option value="false">Non publiés</option>
            </Select>
          </div>
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4" checked={draft.aVerifier === "true"} onChange={(e) => set("aVerifier", e.target.checked ? "true" : "")} />
            À vérifier seulement
          </label>
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4" checked={draft.institutionRequise === "true"} onChange={(e) => set("institutionRequise", e.target.checked ? "true" : "")} />
            Validation institutionnelle
          </label>
          <div className="flex items-end sm:col-start-2 lg:col-start-5">
            <Button type="submit" className="w-full">
              <Search aria-hidden className="h-4 w-4" />
              Filtrer
            </Button>
          </div>
        </form>
        {q.error && <ErrorNote error={q.error} onRetry={() => void q.refetch()} />}
        {!q.data ? (
          <Skeleton className="h-96 w-full" />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[56rem] text-sm">
              <thead className="bg-surface-muted text-left">
                <tr>
                  <th className="p-3">Code</th>
                  <th className="p-3">Sujet</th>
                  <th className="p-3">Guichet</th>
                  <th className="p-3">Statut</th>
                  <th className="p-3">Validations</th>
                  <th className="p-3">Version</th>
                  <th className="p-3">Responsable</th>
                </tr>
              </thead>
              <tbody>
                {q.data.items.map((s) => (
                  <tr key={s.code} className="border-t border-border align-top">
                    <td className="p-3 font-mono text-xs">
                      <Link href={`/admin/sujets/${encodeURIComponent(s.code)}`} className="focus-ring rounded text-primary hover:underline">
                        {s.code}
                      </Link>
                    </td>
                    <td className="p-3">
                      {s.titre}
                      <span className="mt-1 flex flex-wrap gap-1">
                        {!s.publie && <Badge tone="muted">Non publié</Badge>}
                        {s.institutionRequise && <Badge tone="warning">Institution requise</Badge>}
                        {s.horsLigne && <Badge tone="muted">Hors ligne</Badge>}
                      </span>
                    </td>
                    <td className="p-3">{s.guichet?.code ?? s.guichetCode}</td>
                    <td className="p-3">
                      <StatutBadge sujet={s} />
                    </td>
                    <td className="p-3">
                      {s.validations}
                      {s.enAttente > 0 && <span className="block text-xs text-accent-foreground">{s.enAttente} à vérifier</span>}
                      {s.versionAConfirmer && <span className="block text-xs text-warning">version à confirmer</span>}
                    </td>
                    <td className="p-3">{s.version}</td>
                    <td className="p-3 text-xs">{s.responsable ?? "Non affecté"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <nav aria-label="Pagination" className="flex items-center justify-center gap-3 text-sm">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Précédente
            </Button>
            <span>
              Page {page} sur {pages}
            </span>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
              Suivante
            </Button>
          </nav>
        )}
      </div>
    </SujetsGate>
  );
}

// --- Fiche d'administration -----------------------------------------------------------------------------------------

export function AdminFicheView({ code }: { code: string }) {
  const qc = useQueryClient();
  const refs = useSujetsReferentiels();
  const key = ["admin-sujet", code];
  const q = useQuery({ queryKey: key, queryFn: async () => (await apiClient.get<AdminFiche>(`/admin/sujets/${encodeURIComponent(code)}/fiche`)).data! });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const [motif, setMotif] = useState("");
  const [correction, setCorrection] = useState<{ guichetCode: string; institutionRequise: string }>({ guichetCode: "", institutionRequise: "" });
  const [cahier, setCahier] = useState<Partial<Cahier>>({});
  const [changements, setChangements] = useState("");
  const [relance, setRelance] = useState<{ userIds: string[]; emails: string }>({ userIds: [], emails: "" });

  const publish = useMutation({
    mutationFn: (publie: boolean) => apiClient.post(`/admin/sujets/${encodeURIComponent(code)}/publication`, { publie, motif }),
    onSuccess: refresh,
  });
  const correct = useMutation({
    mutationFn: () =>
      apiClient.patch(`/admin/sujets/${encodeURIComponent(code)}`, {
        ...(correction.guichetCode ? { guichetCode: correction.guichetCode === "AUTO" ? null : correction.guichetCode } : {}),
        ...(correction.institutionRequise ? { institutionRequise: correction.institutionRequise === "AUTO" ? null : correction.institutionRequise === "true" } : {}),
        motif,
      }),
    onSuccess: refresh,
  });
  const version = useMutation({
    mutationFn: () => apiClient.post(`/admin/sujets/${encodeURIComponent(code)}/versions`, { cahier, changements }),
    onSuccess: () => {
      setCahier({});
      setChangements("");
      refresh();
    },
  });
  const sendRelance = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<{ envoyees: number }>(`/admin/sujets/${encodeURIComponent(code)}/relance`, {
          userIds: relance.userIds,
          emails: relance.emails
            .split(/[\s,;]+/)
            .map((e) => e.trim())
            .filter(Boolean),
        })
      ).data!,
    onSuccess: () => {
      setRelance({ userIds: [], emails: "" });
      refresh();
    },
  });

  if (q.error) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Skeleton className="h-96 w-full" />;
  const f = q.data;
  const s = f.sujet;
  const current = f.versions[f.versions.length - 1];
  return (
    <SujetsGate>
      <div className="space-y-6">
        <Link href="/admin/sujets" className="focus-ring rounded text-sm text-primary hover:underline">
          Catalogue des sujets
        </Link>
        <header className="space-y-2">
          <p className="font-mono text-sm font-semibold text-kicker">{s.code}</p>
          <h1 className="font-display text-2xl font-bold leading-tight">{s.titre}</h1>
          <div className="flex flex-wrap gap-2">
            <StatutBadge sujet={s} />
            <Badge tone="muted">{s.phaseLabel}</Badge>
            <Badge tone="muted">{s.guichet?.code ?? s.guichetCode}</Badge>
            {s.institutionRequise && <Badge tone="warning">Validation institutionnelle requise</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">Responsable de suivi : {s.responsable?.fullName ?? "non affecté"}</p>
        </header>

        <div className="grid gap-6 xl:grid-cols-2">
          <Fieldset legend="Publication et routage">
            <div>
              <Label htmlFor="adm-motif">Motif (obligatoire)</Label>
              <Input id="adm-motif" value={motif} onChange={(e) => setMotif(e.target.value)} />
            </div>
            <div className="flex flex-wrap gap-2">
              {s.publie ? (
                <Button variant="outline" onClick={() => publish.mutate(false)} loading={publish.isPending} disabled={motif.length < 3}>
                  Retirer de la publication
                </Button>
              ) : (
                <Button onClick={() => publish.mutate(true)} loading={publish.isPending} disabled={motif.length < 3}>
                  Publier (sans notification)
                </Button>
              )}
            </div>
            {publish.error && <ErrorNote error={publish.error} />}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="adm-guichet">Guichet de suivi</Label>
                <Select id="adm-guichet" value={correction.guichetCode} onChange={(e) => setCorrection({ ...correction, guichetCode: e.target.value })}>
                  <option value="">Inchangé ({s.guichet?.code ?? "aucun"})</option>
                  <option value="AUTO">Rattachement automatique</option>
                  {refs.data?.guichets.map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.value} · {g.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="adm-inst">Validation institutionnelle</Label>
                <Select id="adm-inst" value={correction.institutionRequise} onChange={(e) => setCorrection({ ...correction, institutionRequise: e.target.value })}>
                  <option value="">Inchangée ({s.institutionRequise ? "requise" : "non requise"})</option>
                  <option value="true">Requise</option>
                  <option value="false">Non requise</option>
                  <option value="AUTO">Selon les règles</option>
                </Select>
              </div>
            </div>
            <Button variant="outline" onClick={() => correct.mutate()} loading={correct.isPending} disabled={motif.length < 3 || (!correction.guichetCode && !correction.institutionRequise)}>
              Corriger
            </Button>
            {correct.error && <ErrorNote error={correct.error} />}
          </Fieldset>

          <Fieldset legend="Relancer une validation en attente">
            {f.relanceCandidats.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun valideur en attente sur ce sujet. Vous pouvez saisir des adresses.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {f.relanceCandidats.map((c) => (
                  <li key={c.userId}>
                    <label className="inline-flex items-start gap-2">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4"
                        checked={relance.userIds.includes(c.userId)}
                        onChange={(e) =>
                          setRelance({ ...relance, userIds: e.target.checked ? [...relance.userIds, c.userId] : relance.userIds.filter((x) => x !== c.userId) })
                        }
                      />
                      <span>
                        {c.fullName} ({c.email}) <span className="text-xs text-muted-foreground">{c.motifs.join(" ; ")}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <div>
              <Label htmlFor="adm-emails">Adresses sans compte (séparées par des virgules)</Label>
              <Input id="adm-emails" value={relance.emails} onChange={(e) => setRelance({ ...relance, emails: e.target.value })} />
            </div>
            <p className="text-xs text-muted-foreground">Courriel d&apos;invitation à valider de doc 2 §9.4, avec le lien direct vers le sujet.</p>
            {sendRelance.data && <p className="text-sm text-success">{sendRelance.data.envoyees} relance(s) envoyée(s).</p>}
            {sendRelance.error && <ErrorNote error={sendRelance.error} />}
            <Button variant="outline" onClick={() => sendRelance.mutate()} loading={sendRelance.isPending} disabled={!relance.userIds.length && !relance.emails.trim()}>
              Envoyer la relance
            </Button>
            {f.relances.length > 0 && <p className="text-xs text-muted-foreground">Dernière relance : {formatDate(f.relances[f.relances.length - 1]?.creeLe, true)}</p>}
          </Fieldset>
        </div>

        <section className="space-y-3">
          <h2 className="font-display text-lg font-semibold">Validations ({f.validations.length})</h2>
          {f.validations.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune validation.</p>
          ) : (
            <ValidationTable rows={f.validations} />
          )}
          <p className="text-sm text-muted-foreground">
            Indicateurs publics : {f.indicateurs.validations} validation(s) vérifiée(s), {f.indicateurs.enVerification} en vérification.
          </p>
        </section>

        {current && <CahierView cahier={current} heading="Cahier des charges (version courante)" />}

        <Fieldset legend="Nouvelle version du cahier">
          <p className="text-xs text-muted-foreground">
            Seules les rubriques modifiées sont à saisir. La version précédente reste conservée ; les valideurs sont invités à confirmer la nouvelle (acceptation
            tacite sous sept jours).
          </p>
          {CAHIER_RUBRIQUES.filter((r) => String(current?.[r.key] ?? "").trim()).map((r) => (
            <div key={r.key}>
              <Label htmlFor={`nv-${r.key}`}>{r.label}</Label>
              <Textarea
                id={`nv-${r.key}`}
                rows={2}
                placeholder="Inchangé"
                value={String(cahier[r.key] ?? "")}
                onChange={(e) => setCahier({ ...cahier, [r.key]: e.target.value || undefined })}
              />
            </div>
          ))}
          <div>
            <Label htmlFor="nv-chg">Changements (historique)</Label>
            <Input id="nv-chg" value={changements} onChange={(e) => setChangements(e.target.value)} />
          </div>
          {version.error && <ErrorNote error={version.error} />}
          <Button onClick={() => version.mutate()} loading={version.isPending} disabled={changements.length < 3 || Object.keys(cahier).length === 0}>
            Créer la version
          </Button>
        </Fieldset>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold">Versions</h2>
          <ul className="space-y-1 text-sm">
            {f.versions.map((v) => (
              <li key={v.id}>
                {v.numero} ({v.source}) du {formatDate(v.creeLe, true)} · <span className="font-mono text-xs">{v.empreinte.slice(0, 16)}</span>
                {v.changements && <span className="text-muted-foreground"> : {v.changements}</span>}
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold">Historique</h2>
          <ol className="space-y-2 border-l-2 border-border pl-4 text-sm">
            {f.historique.map((h) => (
              <li key={h.id}>
                <span className="text-xs text-muted-foreground">{formatDate(h.creeLe, true)}</span> · {h.evenement}
                {h.deStatut && h.deStatut !== h.versStatut && ` : ${h.deStatut} vers ${h.versStatut}`}
                {h.version && ` (v${h.version})`}
                {h.acteur && ` par ${h.acteur}`}
                {h.motif && <span className="block text-muted-foreground">{h.motif}</span>}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </SujetsGate>
  );
}

function ValidationTable({ rows }: { rows: Validation[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[48rem] text-sm">
        <thead className="bg-surface-muted text-left">
          <tr>
            <th className="p-3">N°</th>
            <th className="p-3">Sujet</th>
            <th className="p-3">Valideur</th>
            <th className="p-3">Type et avis</th>
            <th className="p-3">Compte</th>
            <th className="p-3">Vérification</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((v) => (
            <tr key={v.id} className="border-t border-border align-top">
              <td className="p-3">
                <Link href={`/admin/sujets/verification/validations/${v.id}`} className="focus-ring rounded font-mono text-primary hover:underline">
                  {v.numero}
                </Link>
                <span className="block text-xs text-muted-foreground">{formatDate(v.creeLe, true)}</span>
              </td>
              <td className="p-3">
                {v.sujet.code} (v{v.version})
              </td>
              <td className="p-3">
                {v.valideur?.organisation || v.valideur?.fullName}
                <span className="block text-xs text-muted-foreground">
                  {v.signataireNom}, {v.signataireFonction}
                </span>
              </td>
              <td className="p-3">
                {v.type === "INSTITUTIONNELLE" ? "Institutionnelle" : v.type === "AUTEUR" ? "Auteur" : "Donneur d'ordre"} : {v.avisLabel}
              </td>
              <td className="p-3">{v.valideur?.compteVerifie ? <Badge tone="success">Vérifié</Badge> : <Badge tone="warning">Non vérifié</Badge>}</td>
              <td className="p-3">
                <VerificationBadge statut={v.statutVerification} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// --- Vérification (file des validations, revue de recevabilité, verrous) --------------------------------------------

export function AdminVerification() {
  const params = useSearchParams();
  const [onglet, setOnglet] = useState(params.get("onglet") ?? "validations");
  const [statut, setStatut] = useState("EN_ATTENTE");
  const validations = useQuery({
    queryKey: ["admin-sujets-validations", statut],
    queryFn: async () => (await apiClient.get<Validation[]>(`/admin/sujets/verification/validations${sujetQuery({ statut })}`)).data!,
    enabled: onglet === "validations",
  });
  const propositions = useQuery({
    queryKey: ["admin-sujets-propositions"],
    queryFn: async () => (await apiClient.get<Proposition[]>("/admin/sujets/verification/propositions")).data!,
    enabled: onglet === "propositions",
  });
  const verrous = useQuery({
    queryKey: ["admin-sujets-verrous"],
    queryFn: async () => (await apiClient.get<Verrou[]>("/admin/sujets/verification/verrous")).data!,
    enabled: onglet === "verrous",
  });
  const tabs = [
    ["validations", "Validations reçues"],
    ["propositions", "Sujets proposés"],
    ["verrous", "Verrous déposés"],
  ] as const;
  return (
    <SujetsGate>
      <div className="space-y-5">
        <h1 className="font-display text-2xl font-bold">Vérification des validations</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Contrôle du compte, de la fonction du signataire et de la déclaration de conflit d&apos;intérêts ; délai cible : cinq jours ouvrés. Revue de
          recevabilité des sujets proposés sous dix jours ouvrés.
        </p>
        <div role="tablist" className="flex flex-wrap gap-2">
          {tabs.map(([k, label]) => (
            <Button key={k} role="tab" aria-selected={onglet === k} variant={onglet === k ? "primary" : "outline"} size="sm" onClick={() => setOnglet(k)}>
              {label}
            </Button>
          ))}
        </div>
        {onglet === "validations" && (
          <div className="space-y-3">
            <div className="max-w-xs">
              <Label htmlFor="v-statut">Statut</Label>
              <Select id="v-statut" value={statut} onChange={(e) => setStatut(e.target.value)}>
                <option value="EN_ATTENTE">En vérification</option>
                <option value="PRECISION_DEMANDEE">Précision demandée</option>
                <option value="CONFIRMEE">Confirmées</option>
                <option value="REJETEE">Rejetées</option>
                <option value="">Toutes</option>
              </Select>
            </div>
            {validations.error && <ErrorNote error={validations.error} onRetry={() => void validations.refetch()} />}
            {!validations.data ? (
              <Skeleton className="h-48 w-full" />
            ) : validations.data.length === 0 ? (
              <EmptyState title="File vide" />
            ) : (
              <ValidationTable rows={validations.data} />
            )}
          </div>
        )}
        {onglet === "propositions" &&
          (propositions.error ? (
            <ErrorNote error={propositions.error} onRetry={() => void propositions.refetch()} />
          ) : !propositions.data ? (
            <Skeleton className="h-48 w-full" />
          ) : propositions.data.length === 0 ? (
            <EmptyState title="Aucun sujet proposé" />
          ) : (
            <ul className="space-y-2">
              {propositions.data.map((p) => (
                <li key={p.codeProvisoire} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface p-3 text-sm">
                  <span className="min-w-0">
                    <span className="font-mono text-xs font-semibold">{p.code}</span> {p.sujet.titre}
                    <span className="block text-xs text-muted-foreground">
                      {p.auteur?.organisation} · revue avant le {formatDate(p.echeanceRevue)}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <Badge tone={PROPOSITION_TONES[p.statut]}>{p.statutLabel}</Badge>
                    <Link href={`/admin/sujets/verification/propositions/${encodeURIComponent(p.code)}`} className="focus-ring rounded text-primary hover:underline">
                      Examiner
                    </Link>
                  </span>
                </li>
              ))}
            </ul>
          ))}
        {onglet === "verrous" && (verrous.error ? <ErrorNote error={verrous.error} onRetry={() => void verrous.refetch()} /> : !verrous.data ? <Skeleton className="h-48 w-full" /> : <VerrousList rows={verrous.data} />)}
      </div>
    </SujetsGate>
  );
}

function VerrousList({ rows }: { rows: Verrou[] }) {
  const qc = useQueryClient();
  const [target, setTarget] = useState<Record<string, string>>({});
  const [newCode, setNewCode] = useState<Record<string, string>>({});
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-sujets-verrous"] });
  const link = useMutation({ mutationFn: (id: string) => apiClient.post(`/admin/sujets/verification/verrous/${id}/rapprocher`, { code: target[id] }), onSuccess: refresh });
  const transform = useMutation({ mutationFn: (id: string) => apiClient.post(`/admin/sujets/verification/verrous/${id}/transformer`, { code: newCode[id] }), onSuccess: refresh });
  if (rows.length === 0) return <EmptyState title="Aucun verrou déposé" />;
  return (
    <div className="space-y-3">
      {(link.error || transform.error) && <ErrorNote error={link.error ?? transform.error} />}
      <ul className="space-y-3">
        {rows.map((p) => (
          <li key={p.id} className="space-y-2 rounded-lg border border-border bg-surface p-4 text-sm">
            <p className="font-semibold">{p.title}</p>
            <p className="text-xs text-muted-foreground">
              {p.company} · {p.guichet.code} · {formatDate(p.createdAt)} · {p.status}
            </p>
            {p.sujets.length > 0 && <p className="text-xs">Sujets liés : {p.sujets.map((s) => `${s.code} (${s.kind === "RAPPROCHE" ? "rapproché" : "transformé"})`).join(", ")}</p>}
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="flex gap-2">
                <Input aria-label="Code du sujet à rapprocher" placeholder={p.suggestions[0] ?? "Code d'un sujet"} value={target[p.id] ?? ""} onChange={(e) => setTarget({ ...target, [p.id]: e.target.value })} />
                <Button variant="outline" size="md" onClick={() => link.mutate(p.id)} disabled={!target[p.id]}>
                  Rapprocher
                </Button>
              </div>
              <div className="flex gap-2">
                <Input aria-label="Code du nouveau sujet" placeholder="Code du nouveau sujet" value={newCode[p.id] ?? ""} onChange={(e) => setNewCode({ ...newCode, [p.id]: e.target.value.toUpperCase() })} />
                <Button variant="outline" size="md" onClick={() => transform.mutate(p.id)} disabled={!newCode[p.id]}>
                  Transformer
                </Button>
              </div>
            </div>
            {p.suggestions.length > 0 && <p className="text-xs text-muted-foreground">Sujets proches : {p.suggestions.join(", ")}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

// --- Détail d'une validation (Incubateur) ---------------------------------------------------------------------------

export function AdminValidation({ id }: { id: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-sujets-validation", id], queryFn: async () => (await apiClient.get<Validation>(`/admin/sujets/verification/validations/${id}`)).data! });
  const [motif, setMotif] = useState("");
  const decide = useMutation({
    mutationFn: (decision: string) => apiClient.post(`/admin/sujets/verification/validations/${id}`, { decision, motif }),
    onSuccess: () => {
      setMotif("");
      qc.invalidateQueries({ queryKey: ["admin-sujets-validation", id] });
    },
  });
  if (q.error) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Skeleton className="h-64 w-full" />;
  const v = q.data;
  const open = v.statutVerification === "EN_ATTENTE" || v.statutVerification === "PRECISION_DEMANDEE";
  return (
    <SujetsGate>
      <div className="space-y-5">
        <Link href="/admin/sujets/verification" className="focus-ring rounded text-sm text-primary hover:underline">
          File de vérification
        </Link>
        <h1 className="font-display text-2xl font-bold">Validation n° {v.numero}</h1>
        <div className="flex flex-wrap gap-2">
          <VerificationBadge statut={v.statutVerification} />
          <Badge tone="primary">{v.avisLabel}</Badge>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-[12rem_1fr]">
          <dt className="font-medium">Sujet</dt>
          <dd>
            <Link href={`/admin/sujets/${encodeURIComponent(v.sujet.code)}`} className="focus-ring rounded text-primary hover:underline">
              {v.sujet.code}
            </Link>{" "}
            {v.sujet.titre}
          </dd>
          <dt className="font-medium">Version validée</dt>
          <dd>
            {v.version} (courante : {v.versionCourante}) · cahier affiché le {formatDate(v.afficheLe, true)}
          </dd>
          <dt className="font-medium">Valideur</dt>
          <dd>
            {v.valideur?.organisation} ({v.valideur?.fullName}, {v.valideur?.email}) · {v.valideur?.secteur}
          </dd>
          <dt className="font-medium">Compte</dt>
          <dd>
            {v.valideur?.compteVerifie ? "Vérifié" : "Non vérifié (la validation ne peut pas encore être confirmée)"}
            {v.valideur && !v.valideur.compteVerifieALEnvoi && " ; non vérifié à l'envoi"}
          </dd>
          <dt className="font-medium">Signataire</dt>
          <dd>
            {v.signataireNom}, {v.signataireFonction}
          </dd>
          <dt className="font-medium">Conflit d&apos;intérêts</dt>
          <dd>{v.absenceConflitDeclaree ? "Absence déclarée" : "Non déclarée"}</dd>
          <dt className="font-medium">Nom sur la fiche</dt>
          <dd>{v.nomAutorise ? "Autorisé" : "Secteur seulement"}</dd>
        </dl>
        <Fieldset legend="Réponses (blocs A, B, E, F)">
          <ReponsesLibellees data={v.reponses} />
        </Fieldset>
        <Fieldset legend="Blocs C et D (confidentiels)">
          {v.confidentielMasque ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <AlertTriangle aria-hidden className="h-4 w-4" />
              Réservés au responsable du suivi, au comité technique et à la Coordination Générale.
            </p>
          ) : (
            <ReponsesLibellees data={v.confidentiel} />
          )}
        </Fieldset>
        {v.verifications.length > 0 && (
          <ul className="space-y-1 text-sm">
            {v.verifications.map((d, i) => (
              <li key={i}>
                {formatDate(d.creeLe, true)} : {d.decisionLabel} {d.motif && `(${d.motif})`}
              </li>
            ))}
          </ul>
        )}
        {open && (
          <Fieldset legend="Décision">
            <Label htmlFor="d-motif">Motif (obligatoire pour une précision ou un rejet)</Label>
            <Textarea id="d-motif" rows={2} value={motif} onChange={(e) => setMotif(e.target.value)} />
            {decide.error && <ErrorNote error={decide.error} />}
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => decide.mutate("CONFIRMEE")} loading={decide.isPending}>
                Confirmer la validation
              </Button>
              <Button variant="outline" onClick={() => decide.mutate("PRECISION_DEMANDEE")} disabled={motif.trim().length < 3}>
                Demander une précision
              </Button>
              <Button variant="danger" onClick={() => decide.mutate("REJETEE")} disabled={motif.trim().length < 3}>
                Rejeter, avec motif
              </Button>
            </div>
          </Fieldset>
        )}
      </div>
    </SujetsGate>
  );
}

// --- Revue de recevabilité ------------------------------------------------------------------------------------------

export function AdminProposition({ code }: { code: string }) {
  const qc = useQueryClient();
  const refs = useSujetsReferentiels();
  const q = useQuery({
    queryKey: ["admin-sujets-propositions"],
    queryFn: async () => (await apiClient.get<Proposition[]>("/admin/sujets/verification/propositions")).data!,
  });
  const [aj, setAj] = useState<{ livrable: string; niveau: string; message: string }>({ livrable: "", niveau: "", message: "" });
  const [dec, setDec] = useState({ code: "", guichetCode: "", niveau: "", nature: "", motif: "" });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-sujets-propositions"] });
  const adjust = useMutation({
    mutationFn: () =>
      apiClient.post(`/admin/sujets/verification/propositions/${encodeURIComponent(code)}/ajustements`, {
        ...(aj.livrable ? { cahier: { livrable: aj.livrable } } : {}),
        ...(aj.niveau ? { niveau: aj.niveau } : {}),
        message: aj.message,
      }),
    onSuccess: refresh,
  });
  const decide = useMutation({
    mutationFn: (decision: "RECEVABLE" | "NON_RECEVABLE") =>
      apiClient.post(`/admin/sujets/verification/propositions/${encodeURIComponent(code)}/decision`, {
        decision,
        ...Object.fromEntries(Object.entries(dec).filter(([, x]) => x)),
      }),
    onSuccess: refresh,
  });
  if (q.error) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Skeleton className="h-64 w-full" />;
  const p = q.data.find((x) => x.code === code || x.codeProvisoire === code);
  if (!p) return <EmptyState title="Proposition introuvable" />;
  return (
    <SujetsGate>
      <div className="space-y-5">
        <Link href="/admin/sujets/verification?onglet=propositions" className="focus-ring rounded text-sm text-primary hover:underline">
          Sujets proposés
        </Link>
        <h1 className="font-display text-2xl font-bold">{p.sujet.titre}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-mono">{p.code}</span>
          <Badge tone={PROPOSITION_TONES[p.statut]}>{p.statutLabel}</Badge>
          <span className="text-muted-foreground">Revue avant le {formatDate(p.echeanceRevue)}</span>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-[12rem_1fr]">
          <dt className="font-medium">Auteur</dt>
          <dd>
            {p.auteur?.organisation} ({p.auteur?.fullName}) {p.anonyme && "· dépôt anonyme"}
          </dd>
          <dt className="font-medium">Produit acheté aujourd&apos;hui</dt>
          <dd>{p.produitActuel || "Non renseigné"}</dd>
          <dt className="font-medium">Volume et prix</dt>
          <dd>{p.confidentiel ? `${p.confidentiel.volume ?? ""} ; ${p.confidentiel.prix ?? ""}` : "Confidentiels (accès réservé)"}</dd>
          <dt className="font-medium">Réponse de l&apos;auteur</dt>
          <dd>{p.reponseAuteur || "Aucune"}</dd>
        </dl>
        {p.cahier && <CahierView cahier={p.cahier} />}
        {p.statut === "EN_REVUE" && (
          <div className="grid gap-5 xl:grid-cols-2">
            <Fieldset legend="Proposer des ajustements à l'auteur">
              <p className="text-xs text-muted-foreground">L&apos;Incubateur ne modifie pas le fond du besoin ; l&apos;auteur accepte ou refuse en ligne.</p>
              <Label htmlFor="aj-livrable">Livrable ajusté</Label>
              <Textarea id="aj-livrable" rows={2} value={aj.livrable} onChange={(e) => setAj({ ...aj, livrable: e.target.value })} />
              <Label htmlFor="aj-niveau">Niveau d&apos;investissement</Label>
              <Select id="aj-niveau" value={aj.niveau} onChange={(e) => setAj({ ...aj, niveau: e.target.value })}>
                <option value="">Inchangé</option>
                {refs.data?.niveaux.map((n) => (
                  <option key={n.value} value={n.value}>
                    {n.label}
                  </option>
                ))}
              </Select>
              <Label htmlFor="aj-msg">Message à l&apos;auteur</Label>
              <Textarea id="aj-msg" rows={2} value={aj.message} onChange={(e) => setAj({ ...aj, message: e.target.value })} />
              {adjust.error && <ErrorNote error={adjust.error} />}
              <Button variant="outline" onClick={() => adjust.mutate()} loading={adjust.isPending} disabled={aj.message.length < 3 || (!aj.livrable && !aj.niveau)}>
                Proposer
              </Button>
            </Fieldset>
            <Fieldset legend="Décision de recevabilité">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="d-code">Code (série du guichet)</Label>
                  <Input id="d-code" placeholder="Suggéré si vide" value={dec.code} onChange={(e) => setDec({ ...dec, code: e.target.value.toUpperCase() })} />
                </div>
                <div>
                  <Label htmlFor="d-guichet">Guichet</Label>
                  <Select id="d-guichet" value={dec.guichetCode} onChange={(e) => setDec({ ...dec, guichetCode: e.target.value })}>
                    <option value="">Inchangé</option>
                    {refs.data?.guichets
                      .filter((g) => !g.isSensitive)
                      .map((g) => (
                        <option key={g.value} value={g.value}>
                          {g.value}
                        </option>
                      ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="d-niveau">Niveau</Label>
                  <Select id="d-niveau" value={dec.niveau} onChange={(e) => setDec({ ...dec, niveau: e.target.value })}>
                    <option value="">Inchangé</option>
                    {refs.data?.niveaux.map((n) => (
                      <option key={n.value} value={n.value}>
                        {n.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="d-nature">Nature</Label>
                  <Select id="d-nature" value={dec.nature} onChange={(e) => setDec({ ...dec, nature: e.target.value })}>
                    <option value="">Inchangée</option>
                    {refs.data?.natures.map((n) => (
                      <option key={n.value} value={n.value}>
                        {n.label}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              <Label htmlFor="d-motif2">Motif (obligatoire si non recevable)</Label>
              <Textarea id="d-motif2" rows={2} value={dec.motif} onChange={(e) => setDec({ ...dec, motif: e.target.value })} />
              {decide.error && <ErrorNote error={decide.error} />}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => decide.mutate("RECEVABLE")} loading={decide.isPending}>
                  Déclarer recevable
                </Button>
                <Button variant="danger" onClick={() => decide.mutate("NON_RECEVABLE")} disabled={dec.motif.trim().length < 3}>
                  Non recevable
                </Button>
              </div>
            </Fieldset>
          </div>
        )}
      </div>
    </SujetsGate>
  );
}
