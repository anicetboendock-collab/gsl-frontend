"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Download, FileText, Lock } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { downloadFile } from "@/lib/juries";
import { PROVINCES } from "@/lib/public-forms";
import {
  CHIFFRES_AFFAIRES,
  DECLARATIONS,
  DECL_CONTROLE,
  EDITION_LABELS,
  ELLE_FOURNIT_COMMITTEE_API,
  FORMES_JURIDIQUES,
  INCLUSION_PROFILES,
  NATIONALITES,
  NORMES,
  NORME_STATUTS,
  SECTEURS,
  SEXES,
  STATUS_LABELS,
  TYPES_ACHETEURS,
  formatBytes,
  formatKinshasa,
  type Answers,
  type CommitteeDetail,
  type CommitteeList,
  type Status,
} from "@/lib/elle-fournit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { LoadError } from "@/components/admin-programme/kit";

type Options = { value: string; label: string }[];
const OUI_NON: Options = [
  { value: "OUI", label: "Oui" },
  { value: "NON", label: "Non" },
  { value: "SANS_OBJET", label: "Sans objet" },
];
const BOOL: Options = [
  { value: "true", label: "Oui" },
  { value: "false", label: "Non" },
];

/** Réponses du dossier, par étape du formulaire : [clé, libellé, liste de choix éventuelle]. */
const SECTIONS: { title: string; fields: [string, string, Options?][] }[] = [
  {
    title: "Étape 2 : candidate",
    fields: [
      ["nom", "Nom et post-nom"],
      ["prenom", "Prénom"],
      ["date_naissance", "Date de naissance"],
      ["sexe", "Sexe", SEXES],
      ["nationalite", "Nationalité", NATIONALITES],
      ["fonction", "Fonction dans l’entreprise"],
      ["telephone", "Téléphone"],
      ["whatsapp", "WhatsApp"],
      ["email", "Adresse électronique"],
      ["province_residence", "Province de résidence"],
      ["ville_residence", "Ville de résidence"],
    ],
  },
  {
    title: "Étape 3 : entreprise ou projet",
    fields: [
      ["nom_entreprise", "Raison sociale ou nom du projet"],
      ["forme_juridique", "Forme juridique", FORMES_JURIDIQUES],
      ["forme_juridique_precision", "Forme juridique (précision)"],
      ["date_creation", "Date de création ou de début d’activité"],
      ["secteur", "Secteur (catégorie d’achats)", SECTEURS],
      ["produits_services", "Activités"],
      ["employes_total", "Effectif"],
      ["employes_femmes", "Dont femmes"],
      ["chiffre_affaires", "Chiffre d’affaires (tranche)", CHIFFRES_AFFAIRES],
      ["adresse", "Adresse"],
      ["provinces_livraison", "Provinces de livraison"],
      ["capacite", "Capacité, délais de livraison"],
      ["equipements", "Équipements, locaux, véhicules"],
      ["fabrique_rdc", "Produits fabriqués ou transformés en RDC"],
      ["prix", "Prix indicatifs"],
      ["types_acheteurs", "Types d’acheteurs visés", TYPES_ACHETEURS],
      ["types_acheteurs_autres", "Autres acheteurs (précision)"],
      ["deja_fourni", "Déjà fourni une entreprise minière ou une administration"],
      ["normes_formation", "Normes souhaitées en formation"],
    ],
  },
  {
    title: "Étape 4 : propriété et direction",
    fields: [
      ["part_capital_femmes", "Part du capital détenue par des femmes (%)"],
      ["part_votes_femmes", "Part des droits de vote détenue par des femmes (%)"],
      ["associes", "Associés ou actionnaires et part de chacun"],
      ["decisions_quotidiennes", "Qui prend les décisions quotidiennes ?"],
      ["signataire_contrats", "Qui signe les contrats et les chèques ?"],
      ["dependance", "Dépendance d’une autre entreprise ou personne", OUI_NON],
      ["dependance_explication", "Explication"],
    ],
  },
  {
    title: "Étape 5 : numéros des documents",
    fields: [
      ["rccm", "Numéro RCCM"],
      ["id_nat", "Numéro d’identification nationale"],
      ["numero_impot", "Numéro d’impôt"],
      ["cnss_numero", "Numéro CNSS"],
      ["arsp_numero", "Numéro ARSP"],
      ["quitus_numero", "Quitus fiscal : numéro"],
    ],
  },
  {
    title: "Étape 6 : profil d’inclusion",
    fields: [
      ["riveraine", "Communauté riveraine", BOOL],
      ["riveraine_site", "Site ou entreprise voisine"],
      ["cooperative_miniere", "Coopérative minière artisanale", BOOL],
      ["zone_rurale", "Zone rurale", BOOL],
      ["handicap", "Handicap (donnée sensible)", BOOL],
      ["autochtone", "Peuple autochtone (donnée sensible)", BOOL],
    ],
  },
  {
    title: "Étape 7 : Bootcamp",
    fields: [
      ["participation_complete", "Participation à tout le Bootcamp", OUI_NON],
      ["amenagement", "Besoins particuliers"],
      ["connu_par", "Connu par"],
      ["motivation", "Pourquoi participer ?"],
      ["obstacle", "Principal obstacle"],
      ["vision", "Dans deux ans"],
    ],
  },
  {
    title: "Étape 8 : signature",
    fields: [
      ["fait_a", "Fait à"],
      ["signature", "Signature (nom saisi)"],
    ],
  },
];

function display(value: unknown, options?: Options): string {
  if (value === undefined || value === null || value === "") return "";
  const label = (v: unknown) => options?.find((o) => o.value === String(v))?.label ?? String(v);
  if (Array.isArray(value)) return value.map(label).join(", ");
  return label(value);
}

export function ElleFournitCommittee() {
  const { push } = useToast();
  const [filters, setFilters] = useState({ statut: "", categorie: "", edition: "", province: "", secteur: "", profil: "", q: "" });
  const [selected, setSelected] = useState<string | null>(null);
  const setFilter = (key: keyof typeof filters, value: string) => setFilters((f) => ({ ...f, [key]: value }));
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v.trim()) params.set(k, v.trim());
  const qs = params.toString() ? `?${params.toString()}` : "";
  const exportParams = new URLSearchParams(params);
  const sensitiveProfile = INCLUSION_PROFILES.find((p) => p.value === filters.profil)?.sensitive ?? false;
  if (sensitiveProfile) exportParams.delete("profil");
  const exportQs = exportParams.toString() ? `?${exportParams.toString()}` : "";

  const list = useQuery({
    queryKey: ["elle-fournit", "comite", qs],
    queryFn: async () => (await apiClient.get<CommitteeList>(`${ELLE_FOURNIT_COMMITTEE_API}${qs}`)).data as CommitteeList,
  });

  async function download(path: string, name: string) {
    try {
      await downloadFile(path, name);
    } catch (error) {
      push({ title: "Export impossible", description: errorMessage(error), variant: "error" });
    }
  }

  const data = list.data;
  const counts = data?.counts;
  const profiles = INCLUSION_PROFILES.filter((p) => !p.sensitive || data?.canSeeSensitive);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Bootcamp Elle Fournit 2027 : candidatures</h1>
        <p className="text-sm text-muted-foreground">
          Équipe de sélection. Dossiers soumis seulement (les brouillons ne sont pas pris en compte), données déclarées par les candidates, sans
          évaluation automatique. Le handicap et l’appartenance à un peuple autochtone ne sont visibles que des rôles autorisés et ne sont exportés
          qu’en agrégé. Chaque consultation, changement de statut et export est journalisé.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Dossiers soumis" value={counts?.submitted} />
        <Stat label="Brouillons (non pris en compte)" value={counts?.drafts} />
        <Stat label="Catégorie A" value={counts?.categoryA} />
        <Stat label="Catégorie B" value={counts?.categoryB} />
      </div>

      {counts && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Par catégorie et par site</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm" data-testid="elle-fournit-site-counter">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Catégorie</th>
                  <th className="py-2 pr-3 font-medium">Kolwezi</th>
                  <th className="py-2 pr-3 font-medium">Kinshasa</th>
                  <th className="py-2 pr-3 font-medium">dont « les deux »</th>
                  <th className="py-2 font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {counts.byCategorySite.map((row) => (
                  <tr key={row.category} className="border-b border-border/60">
                    <td className="py-2 pr-3">Catégorie {row.category}</td>
                    <td className="py-2 pr-3">{row.kolwezi}</td>
                    <td className="py-2 pr-3">{row.kinshasa}</td>
                    <td className="py-2 pr-3">{row.lesDeux}</td>
                    <td className="py-2">{row.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted-foreground">
              Une candidate ayant choisi « les deux » compte pour chaque site. Statuts :{" "}
              {Object.entries(counts.byStatus)
                .filter(([, n]) => n > 0)
                .map(([s, n]) => `${STATUS_LABELS[s as Status] ?? s} ${n}`)
                .join(" · ") || "aucun"}
              . Profils : {profiles.map((p) => `${p.label} ${counts.inclusion[p.counter] ?? 0}`).join(" · ")}. Quotas : phase 2.
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 pt-5">
          <FilterSelect id="ef-statut" label="Statut" value={filters.statut} onChange={(v) => setFilter("statut", v)} options={(data?.statuses ?? []).map((s) => ({ value: s.value, label: s.label }))} />
          <FilterSelect id="ef-categorie" label="Catégorie" value={filters.categorie} onChange={(v) => setFilter("categorie", v)} options={[{ value: "A", label: "Catégorie A" }, { value: "B", label: "Catégorie B" }]} />
          <FilterSelect
            id="ef-edition"
            label="Site"
            value={filters.edition}
            onChange={(v) => setFilter("edition", v)}
            options={[
              { value: "KOLWEZI", label: "Kolwezi (y compris « les deux »)" },
              { value: "KINSHASA", label: "Kinshasa (y compris « les deux »)" },
              { value: "LES_DEUX", label: "Les deux seulement" },
            ]}
          />
          <FilterSelect id="ef-province" label="Province" value={filters.province} onChange={(v) => setFilter("province", v)} options={PROVINCES.map((p) => ({ value: p, label: p }))} />
          <FilterSelect id="ef-secteur" label="Secteur" value={filters.secteur} onChange={(v) => setFilter("secteur", v)} options={SECTEURS} />
          <FilterSelect id="ef-profil" label="Profil d’inclusion" value={filters.profil} onChange={(v) => setFilter("profil", v)} options={profiles.map((p) => ({ value: p.value, label: p.label }))} />
          <div className="min-w-56 flex-1">
            <Label htmlFor="ef-q">Recherche</Label>
            <Input id="ef-q" placeholder="N° de dossier, candidate, entreprise" value={filters.q} onChange={(e) => setFilter("q", e.target.value)} />
          </div>
          <Button type="button" variant="outline" onClick={() => void download(`${ELLE_FOURNIT_COMMITTEE_API}.csv${exportQs}`, "candidatures-elle-fournit-2027.csv")}>
            <Download className="h-4 w-4" aria-hidden /> Exporter (tableur)
          </Button>
          <Button type="button" variant="outline" onClick={() => void download(`/comite/elle-fournit/2027/candidatures-synthese.csv`, "synthese-elle-fournit-2027.csv")}>
            <Download className="h-4 w-4" aria-hidden /> Synthèse agrégée
          </Button>
        </CardContent>
        {sensitiveProfile && (
          <p className="px-6 pb-4 text-xs text-muted-foreground">Le filtre handicap ou peuple autochtone n’est pas appliqué à l’export : ces données ne sont exportées qu’en agrégé.</p>
        )}
      </Card>

      {list.isLoading ? (
        <Skeleton className="h-40" />
      ) : list.isError ? (
        <LoadError error={list.error} onRetry={() => void list.refetch()} />
      ) : (data?.items ?? []).length === 0 ? (
        <EmptyState title="Aucun dossier soumis" description="Aucun dossier ne correspond à ces critères." />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto pt-5">
            <table className="w-full min-w-[860px] text-sm" data-testid="elle-fournit-committee-table">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">N° de dossier</th>
                  <th className="py-2 pr-3 font-medium">Statut</th>
                  <th className="py-2 pr-3 font-medium">Cat.</th>
                  <th className="py-2 pr-3 font-medium">Site</th>
                  <th className="py-2 pr-3 font-medium">Candidate</th>
                  <th className="py-2 pr-3 font-medium">Entreprise ou projet</th>
                  <th className="py-2 pr-3 font-medium">Province</th>
                  <th className="py-2 pr-3 font-medium">Secteur</th>
                  <th className="py-2 pr-3 font-medium">Soumise le</th>
                  <th className="py-2 font-medium">Pièces</th>
                </tr>
              </thead>
              <tbody>
                {data!.items.map((item) => (
                  <tr key={item.id} className="cursor-pointer border-b border-border/60 hover:bg-surface-muted/60" onClick={() => setSelected(selected === item.id ? null : item.id)}>
                    <td className="py-2 pr-3 font-mono text-xs">
                      <button type="button" className="focus-ring text-left text-primary hover:underline">
                        {item.reference}
                      </button>
                    </td>
                    <td className="py-2 pr-3">{item.statusLabel}</td>
                    <td className="py-2 pr-3">{item.category}</td>
                    <td className="py-2 pr-3">{EDITION_LABELS[item.edition]}</td>
                    <td className="py-2 pr-3">{item.leaderName}</td>
                    <td className="py-2 pr-3">
                      {item.companyName}
                      {item.possibleDuplicate && (
                        <Badge tone="warning" className="ml-2">
                          Nom en double
                        </Badge>
                      )}
                    </td>
                    <td className="py-2 pr-3">{item.province}</td>
                    <td className="py-2 pr-3">{item.sectorLabel}</td>
                    <td className="py-2 pr-3">{formatKinshasa(item.submittedAt, false)}</td>
                    <td className="py-2">
                      {item.piecesCount}
                      {item.engagements.length > 0 && <span className="text-xs text-muted-foreground"> (+{item.engagements.length} engagements)</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {selected && <ApplicationDetail key={selected} id={selected} statuses={data?.statuses ?? []} />}
    </div>
  );
}

function Stat({ label, value }: { label: string; value?: number }) {
  return (
    <Card>
      <CardContent className="pt-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-display text-2xl font-semibold">{value ?? 0}</p>
      </CardContent>
    </Card>
  );
}

function FilterSelect({ id, label, value, onChange, options }: { id: string; label: string; value: string; onChange: (v: string) => void; options: Options }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Tous</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

function ApplicationDetail({ id, statuses }: { id: string; statuses: { value: Status; label: string }[] }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const detail = useQuery({
    queryKey: ["elle-fournit", "comite", "dossier", id],
    queryFn: async () => (await apiClient.get<CommitteeDetail>(`${ELLE_FOURNIT_COMMITTEE_API}/${id}`)).data as CommitteeDetail,
  });
  if (detail.isLoading) return <Skeleton className="h-64" />;
  if (detail.isError || !detail.data) return <LoadError error={detail.error} onRetry={() => void detail.refetch()} />;
  const d = detail.data;
  const a: Answers = d.answers ?? {};
  const normes = (a.normes as Record<string, string | null>) ?? {};
  const references = (a.references as { client?: string; produit?: string; annee?: number; contact?: string }[]) ?? [];
  const dirigeantes = (a.dirigeantes as { nom?: string; fonction?: string }[]) ?? [];
  const engagements = (a.engagements_clinique as Record<string, boolean>) ?? {};
  const stamps = (a.horodatage as Record<string, string>) ?? {};

  async function open(pieceId: string, name: string) {
    try {
      await downloadFile(`${ELLE_FOURNIT_COMMITTEE_API}/${id}/pieces/${pieceId}`, name);
    } catch (error) {
      push({ title: "Pièce indisponible", description: errorMessage(error), variant: "error" });
    }
  }

  async function changeStatus() {
    setSaving(true);
    try {
      const res = await apiClient.post<CommitteeDetail>(`${ELLE_FOURNIT_COMMITTEE_API}/${id}/statut`, { status, reason });
      queryClient.setQueryData(["elle-fournit", "comite", "dossier", id], res.data);
      await queryClient.invalidateQueries({ queryKey: ["elle-fournit", "comite"] });
      setStatus("");
      setReason("");
      setEditing(false);
      push({ title: "Statut modifié", description: res.data?.statusLabel ?? "", variant: "success" });
    } catch (error) {
      push({ title: "Statut non modifié", description: errorMessage(error), variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card data-testid="elle-fournit-committee-detail">
      <CardHeader>
        <CardTitle>
          Dossier {d.reference} : {d.companyName}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {d.statusLabel} · Catégorie {d.category} · {d.edition ? EDITION_LABELS[d.edition] : ""} · soumise le {formatKinshasa(d.submittedAt)} · compte{" "}
          {d.accountName} ({d.accountEmail})
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        {d.issues.length > 0 && (
          <p className="flex items-center gap-2 text-sm text-warning">
            <AlertTriangle className="h-4 w-4" aria-hidden /> Contrôle à ce jour : {d.issues.map((i) => i.message).join(" ; ")}
          </p>
        )}
        <section className="rounded-xl border border-border p-4">
          <h3 className="mb-2 text-sm font-semibold text-foreground">Statut</h3>
          <Button type="button" size="sm" onClick={() => setEditing(true)}>
            Changer le statut
          </Button>
          <Modal
            open={editing}
            onClose={() => setEditing(false)}
            locked={saving}
            title={`Changer le statut du dossier ${d.reference}`}
            description={`Statut actuel : ${d.statusLabel}. Le changement et son motif sont inscrits à l'historique du dossier.`}
            footer={
              <>
                <Button type="button" variant="ghost" onClick={() => setEditing(false)} disabled={saving}>
                  Annuler
                </Button>
                <Button type="button" onClick={() => void changeStatus()} loading={saving} disabled={!status || reason.trim().length < 3}>
                  Enregistrer le statut
                </Button>
              </>
            }
          >
            <div className="space-y-4">
              <div>
                <Label htmlFor="ef-new-status">Nouveau statut</Label>
                <Select id="ef-new-status" value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">Choisir…</option>
                  {statuses.filter((s) => s.value !== d.status).map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="ef-reason">Motif (obligatoire)</Label>
                <Textarea id="ef-reason" rows={3} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>
            </div>
          </Modal>
          <p className="mt-2 text-xs text-muted-foreground">Phase 1 : aucun message n’est envoyé automatiquement à la candidate.</p>
          <ol className="mt-3 space-y-1 text-sm" data-testid="elle-fournit-history">
            {d.history.map((h, i) => (
              <li key={i}>
                {formatKinshasa(h.createdAt)} : <strong>{h.toStatusLabel}</strong>
                {h.changedBy ? ` par ${h.changedBy}` : ""}
                {h.reason ? ` (${h.reason})` : ""}
              </li>
            ))}
          </ol>
        </section>
        {!d.canSeeSensitive && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Lock className="h-4 w-4" aria-hidden /> Handicap et appartenance à un peuple autochtone : réservés aux rôles autorisés.
          </p>
        )}
        {SECTIONS.map((section) => (
          <section key={section.title}>
            <h3 className="mb-2 text-sm font-semibold text-foreground">{section.title}</h3>
            <dl className="grid gap-x-6 gap-y-2 text-sm md:grid-cols-2">
              {section.fields.map(([key, label, options]) => {
                const value = display(a[key], options);
                if (!value) return null;
                return (
                  <div key={key}>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="whitespace-pre-line text-foreground">{value}</dd>
                  </div>
                );
              })}
            </dl>
          </section>
        ))}
        {dirigeantes.length > 0 && (
          <section>
            <h3 className="mb-2 text-sm font-semibold text-foreground">Dirigeantes</h3>
            <ul className="list-disc pl-5 text-sm">
              {dirigeantes.map((x, i) => (
                <li key={i}>{[x.nom, x.fonction].filter(Boolean).join(" : ")}</li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h3 className="mb-2 text-sm font-semibold text-foreground">Normes et références</h3>
          <ul className="text-sm">
            {NORMES.filter((n) => normes[n.key]).map((n) => (
              <li key={n.key}>
                {n.name} : {display(normes[n.key], NORME_STATUTS)}
              </li>
            ))}
            {references.map((r, i) => (
              <li key={`r${i}`}>Référence : {[r.client, r.produit, r.annee, r.contact].filter(Boolean).join(" · ")}</li>
            ))}
            {NORMES.every((n) => !normes[n.key]) && references.length === 0 && <li className="text-muted-foreground">Aucune.</li>}
          </ul>
        </section>
        <section>
          <h3 className="mb-2 text-sm font-semibold text-foreground">Engagements et consentement (horodatés)</h3>
          <ul className="text-sm">
            {[{ key: "decl_controle", text: DECL_CONTROLE }, ...DECLARATIONS].map((decl) => (
              <li key={decl.key}>
                {a[decl.key] === true ? `Cochée le ${formatKinshasa(stamps[decl.key])}` : "Non cochée"} : {decl.text}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="mb-2 text-sm font-semibold text-foreground">Étape 5 : documents</h3>
          <ul className="space-y-2">
            {d.pieces.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 text-sm">
                {p.sensitive ? <Lock className="h-4 w-4 text-warning" aria-label="Réservée à l’équipe" /> : <FileText className="h-4 w-4" aria-hidden />}
                <span className="font-medium">{p.slotLabel}</span>
                <span className="text-muted-foreground">
                  {p.originalName} ({formatBytes(p.sizeBytes)})
                </span>
                <Button type="button" size="sm" variant="ghost" onClick={() => void open(p.id, p.originalName)}>
                  <Download className="h-4 w-4" aria-hidden /> Ouvrir
                </Button>
              </li>
            ))}
          </ul>
          {Object.keys(engagements).length > 0 && (
            <p className="mt-2 text-sm text-muted-foreground">Engagement à obtenir avec la clinique de conformité : {Object.keys(engagements).join(", ")}.</p>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
