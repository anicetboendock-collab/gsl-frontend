"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  AdminHeading,
  CsvButton,
  formatDateTime,
  query,
} from "@/components/public-forms/admin-kit";
import { EF_TEXTS } from "@/components/elle-fournit/public/texts";
import { PageCanalStats } from "@/components/guichet-brevets/admin-canal-stats";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FieldError, HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { appendMotifToNotes, motifError, MOTIF_MAX_LENGTH } from "@/lib/admin-motif";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Administration Elle Fournit (note GCL-SITE-2026-11-EF, chapitre 6, annexe C.5) : demandes « Je deviens partenaire » et
 * « Je suis acheteur », statuts, notes internes, convention signée et supports validés (conditions de publication d'un
 * logo), export CSV, statistiques par canal d'accès (?canal=, AFF : affiche). Permission `elle-fournit:partners` (ADMIN).
 */
interface PartnerRequest {
  id: string;
  reference: string;
  kind: "PARTENAIRE" | "ACHETEUR";
  status: string;
  organization: string;
  sector: string;
  organizationType: string;
  contactName: string;
  contactFunction: string;
  phone: string;
  whatsapp: string;
  email: string;
  formula: string;
  activity: string;
  message: string;
  lang: string;
  canal: string;
  adminNotes: string;
  conventionSignedOn: string | null;
  conventionReference: string;
  supportsValidated: boolean;
  supportsValidatedAt: string | null;
  publicName: string;
  hasLogo: boolean;
  logoPublishable: boolean;
  createdAt: string;
}

interface CanalStat {
  canal: string;
  label: string;
  known: boolean;
  visits: number;
  visitsByPage: Record<string, number>;
  candidates: number;
  submittedApplications: number;
  partnerRequests: number;
  buyerRequests: number;
}

const STATUSES: Record<string, string> = {
  NOUVELLE: "Nouvelle",
  CONTACTEE: "Contactée",
  DOSSIER_ENVOYE: "Dossier envoyé",
  EN_NEGOCIATION: "En négociation",
  CONVENTION_SIGNEE: "Convention signée",
  REFUSEE: "Refusée",
};
const TONES: Record<
  string,
  "primary" | "warning" | "success" | "muted" | "danger"
> = {
  NOUVELLE: "primary",
  CONTACTEE: "warning",
  DOSSIER_ENVOYE: "warning",
  EN_NEGOCIATION: "warning",
  CONVENTION_SIGNEE: "success",
  REFUSEE: "danger",
};
const KINDS: Record<string, string> = {
  PARTENAIRE: "Partenaire ou sponsor",
  ACHETEUR: "Acheteur",
};
const LANGS: Record<string, string> = {
  fr: "français",
  en: "anglais",
  zh: "chinois",
};
const PAGES: Record<string, string> = {
  ACCUEIL: "Elle Fournit",
  PARTENAIRES: "Partenaires",
  ACHETEURS: "Acheteurs",
  INDICE: "Indice",
};
const FORM = EF_TEXTS.fr.form;

export default function AdminElleFournitPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <View />
    </Suspense>
  );
}

function View() {
  const params = useSearchParams();
  const [tab, setTab] = useState<"demandes" | "canaux">("demandes");
  return (
    <div className="min-w-0 space-y-6">
      <AdminHeading title="Elle Fournit : partenaires, acheteurs et canaux">
        Demandes envoyées depuis /elle-fournit/partenaires et
        /elle-fournit/acheteurs (et leurs versions anglaise et chinoise),
        suivies avec les statuts de la note (annexe C.5). Un logo n&apos;est
        publiable que si la convention est signée (statut et date) et les
        supports validés.
      </AdminHeading>
      <div
        role="tablist"
        aria-label="Rubriques"
        className="inline-flex rounded-md border border-border bg-surface p-1 text-sm font-semibold"
      >
        {(["demandes", "canaux"] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={
              tab === key
                ? "rounded bg-ink px-3 py-1.5 text-ink-foreground"
                : "rounded px-3 py-1.5 text-muted-foreground hover:text-foreground"
            }
          >
            {key === "demandes" ? "Demandes" : "Canaux d'accès"}
          </button>
        ))}
      </div>
      {tab === "demandes" ? (
        <Requests initialId={params.get("id")} />
      ) : (
        <Canaux />
      )}
    </div>
  );
}

function Requests({ initialId }: { initialId: string | null }) {
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [openId, setOpenId] = useState<string | null>(initialId);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "elle-fournit", "demandes", kind, status],
    queryFn: async () =>
      (
        await apiClient.get<PartnerRequest[]>(
          `/admin/elle-fournit/demandes${query({ kind, status })}`,
        )
      ).data ?? [],
  });
  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="min-w-0">
            <Label htmlFor="ef-kind">Type</Label>
            <Select
              id="ef-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              <option value="">Tous</option>
              {Object.entries(KINDS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="ef-status">Statut</Label>
            <Select
              id="ef-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">Tous les statuts</option>
              {Object.entries(STATUSES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <CsvButton
            path={`/admin/elle-fournit/demandes.csv${query({ kind, status })}`}
            filename="elle-fournit-demandes.csv"
          />
        </CardContent>
      </Card>
      <div className="space-y-3">
        {isLoading && <Skeleton className="h-24" />}
        {isError && (
          <EmptyState
            title="Chargement impossible"
            description="Les demandes n'ont pas pu être récupérées."
            action={
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                Réessayer
              </Button>
            }
          />
        )}
        {!isLoading && !isError && (data ?? []).length === 0 && (
          <EmptyState
            title="Aucune demande"
            description="Aucune demande ne correspond aux filtres."
          />
        )}
        {(data ?? []).map((r) => (
          <RequestCard
            key={r.id}
            request={r}
            open={openId === r.id}
            onToggle={() => setOpenId((id) => (id === r.id ? null : r.id))}
          />
        ))}
      </div>
    </div>
  );
}

function RequestCard({
  request: r,
  open,
  onToggle,
}: {
  request: PartnerRequest;
  open: boolean;
  onToggle: () => void;
}) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [openForm, setOpenForm] = useState(false);
  const [motif, setMotif] = useState("");
  const [motifTouched, setMotifTouched] = useState(false);
  const [form, setForm] = useState({
    status: r.status,
    adminNotes: r.adminNotes,
    conventionSignedOn: r.conventionSignedOn ?? "",
    conventionReference: r.conventionReference,
    supportsValidated: r.supportsValidated,
    publicName: r.publicName,
  });
  const details: [string, string][] = [
    ["Type", KINDS[r.kind] ?? r.kind],
    ["Organisation", r.organization],
    ["Secteur", r.sector],
    [
      "Type d'organisation",
      FORM.organizationTypes[r.organizationType] ?? r.organizationType,
    ],
    ["Contact", `${r.contactName}, ${r.contactFunction}`],
    ["Téléphone", r.phone],
    ["WhatsApp", r.whatsapp],
    ["Courriel", r.email],
    ["Formule envisagée", FORM.formulas[r.formula] ?? ""],
    ["Activité", FORM.activities[r.activity] ?? ""],
    ["Message", r.message],
    ["Langue de la page", LANGS[r.lang] ?? r.lang],
    ["Canal", r.canal],
  ];

  // Passer une demande à « Refusée » est une décision refusante : le motif est obligatoire.
  const needsMotif = form.status === "REFUSEE" && r.status !== "REFUSEE";

  async function save() {
    setBusy(true);
    try {
      await apiClient.patch(`/admin/elle-fournit/demandes/${r.id}`, {
        status: form.status,
        adminNotes: needsMotif ? appendMotifToNotes(form.adminNotes, "Refus", motif) : form.adminNotes,
        conventionSignedOn: form.conventionSignedOn || null,
        conventionReference: form.conventionReference,
        supportsValidated: form.supportsValidated,
        publicName: form.publicName,
      });
      push({ title: "Suivi enregistré", variant: "success" });
      setOpenForm(false);
      void queryClient.invalidateQueries({
        queryKey: ["admin", "elle-fournit", "demandes"],
      });
    } catch (error) {
      push({
        title: "Enregistrement impossible",
        description: errorMessage(error),
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  const fid = (name: string) => `${name}-${r.id}`;
  return (
    <Card>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="focus-ring block w-full min-w-0 p-4 text-left"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={TONES[r.status] ?? "default"}>
            {STATUSES[r.status] ?? r.status}
          </Badge>
          <span className="text-sm font-medium text-foreground">
            {KINDS[r.kind]}
          </span>
          <span className="font-mono text-xs text-muted-foreground">
            {r.reference}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatDateTime(r.createdAt)}
          </span>
          {r.canal && <Badge tone="muted">Canal {r.canal}</Badge>}
          {r.logoPublishable && <Badge tone="success">Logo publiable</Badge>}
        </div>
        <p className="mt-1 truncate text-sm text-muted-foreground">
          {r.organization} · {r.contactName} · {r.email}
        </p>
      </button>
      {open && (
        <CardContent className="space-y-5 border-t border-border p-4">
          <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[12rem_minmax(0,1fr)]">
            {details
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 whitespace-pre-line break-words text-foreground">
                    {value}
                  </dd>
                </div>
              ))}
          </dl>
          <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[12rem_minmax(0,1fr)]">
            <dt className="text-muted-foreground">Statut du suivi</dt>
            <dd className="text-foreground">{STATUSES[r.status] ?? r.status}</dd>
            <dt className="text-muted-foreground">Convention signée le</dt>
            <dd className="text-foreground">{r.conventionSignedOn ? formatDateTime(r.conventionSignedOn) : "-"}</dd>
            <dt className="text-muted-foreground">Référence de la convention</dt>
            <dd className="text-foreground">{r.conventionReference || "-"}</dd>
            <dt className="text-muted-foreground">Nom à publier</dt>
            <dd className="text-foreground">{r.publicName || "-"}</dd>
            <dt className="text-muted-foreground">Supports validés</dt>
            <dd className="text-foreground">{r.supportsValidated ? "Oui" : "Non"}</dd>
            <dt className="text-muted-foreground">Notes internes</dt>
            <dd className="min-w-0 whitespace-pre-line break-words text-foreground">{r.adminNotes || "-"}</dd>
          </dl>
          <p className="text-sm text-muted-foreground">
            Publication du logo :{" "}
            {r.logoPublishable
              ? "autorisée."
              : `non (${[
                  r.status !== "CONVENTION_SIGNEE" || !r.conventionSignedOn
                    ? "convention non signée"
                    : "",
                  !r.supportsValidated ? "supports non validés" : "",
                  !r.hasLogo ? "aucun logo joint" : "",
                ]
                  .filter(Boolean)
                  .join(", ")}).`}
          </p>
          <Button
            onClick={() => {
              setForm({
                status: r.status,
                adminNotes: r.adminNotes,
                conventionSignedOn: r.conventionSignedOn ?? "",
                conventionReference: r.conventionReference,
                supportsValidated: r.supportsValidated,
                publicName: r.publicName,
              });
              setMotif("");
              setMotifTouched(false);
              setOpenForm(true);
            }}
          >
            Modifier le suivi
          </Button>
        </CardContent>
      )}
      <MultiStepModal
        open={openForm}
        onClose={() => setOpenForm(false)}
        title="Suivi de la demande"
        description={`${r.organization} · ${r.reference}`}
        submitLabel="Enregistrer le suivi"
        submitting={busy}
        onSubmit={save}
        steps={[
          {
            id: "statut",
            label: "Statut et convention",
            content: (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <Label htmlFor={fid("status")}>Statut</Label>
                  <Select
                    id={fid("status")}
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    {Object.entries(STATUSES).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="min-w-0">
                  <Label htmlFor={fid("signed")}>Convention signée le</Label>
                  <Input
                    id={fid("signed")}
                    type="date"
                    value={form.conventionSignedOn}
                    onChange={(e) => setForm({ ...form, conventionSignedOn: e.target.value })}
                  />
                </div>
                <div className="min-w-0 sm:col-span-2">
                  <Label htmlFor={fid("ref")}>Référence de la convention signée</Label>
                  <Input
                    id={fid("ref")}
                    maxLength={120}
                    value={form.conventionReference}
                    onChange={(e) => setForm({ ...form, conventionReference: e.target.value })}
                  />
                </div>
              </div>
            ),
          },
          {
            id: "publication",
            label: "Publication et notes",
            validate: () => {
              setMotifTouched(true);
              return !needsMotif || motifError(motif) === null;
            },
            content: (
              <div className="grid gap-4">
                <div className="min-w-0">
                  <Label htmlFor={fid("public")}>Nom à publier (après validation)</Label>
                  <Input
                    id={fid("public")}
                    maxLength={200}
                    value={form.publicName}
                    onChange={(e) => setForm({ ...form, publicName: e.target.value })}
                  />
                </div>
                <div className="flex items-start gap-3">
                  <input
                    id={fid("supports")}
                    type="checkbox"
                    checked={form.supportsValidated}
                    onChange={(e) => setForm({ ...form, supportsValidated: e.target.checked })}
                    className="focus-ring mt-0.5 h-5 w-5 shrink-0 accent-primary"
                  />
                  <label htmlFor={fid("supports")} className="text-sm">
                    Supports validés (nom et logo validés par écrit par le partenaire)
                    {r.supportsValidatedAt && (
                      <span className="text-muted-foreground"> · le {formatDateTime(r.supportsValidatedAt)}</span>
                    )}
                  </label>
                </div>
                <div className="min-w-0">
                  <Label htmlFor={fid("notes")}>Notes internes</Label>
                  <Textarea
                    id={fid("notes")}
                    maxLength={5000}
                    value={form.adminNotes}
                    onChange={(e) => setForm({ ...form, adminNotes: e.target.value })}
                  />
                </div>
                {needsMotif && (
                  <div className="min-w-0">
                    <Label htmlFor={fid("motif")}>Motif du refus (obligatoire)</Label>
                    <Textarea
                      id={fid("motif")}
                      rows={3}
                      maxLength={MOTIF_MAX_LENGTH}
                      value={motif}
                      aria-invalid={motifTouched && motifError(motif) ? true : undefined}
                      onChange={(e) => setMotif(e.target.value)}
                    />
                    <FieldError message={motifTouched ? (motifError(motif) ?? undefined) : undefined} />
                    <HelpText>Le motif est ajouté aux notes internes.</HelpText>
                  </div>
                )}
              </div>
            ),
          },
        ]}
      />
    </Card>
  );
}

function Canaux() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "elle-fournit", "canaux"],
    queryFn: async () =>
      (await apiClient.get<CanalStat[]>("/admin/elle-fournit/canaux")).data ??
      [],
  });
  if (isLoading) return <Skeleton className="h-40" />;
  if (isError && !data) return <LoadError error={error} onRetry={() => void refetch()} />;
  return (
    <div className="space-y-3">
      <p className="max-w-3xl text-sm text-muted-foreground">
        Visites des pages Elle Fournit arrivées par une adresse ?canal=
        (comptées une fois par session de navigation), candidates dont le compte
        est rattaché au canal à l&apos;ouverture du formulaire, candidatures
        validées et demandes reçues. Le QR code de l&apos;affiche mène à
        /elle-fournit?canal=AFF.
      </p>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <caption className="sr-only">
            Statistiques par canal d&apos;accès
          </caption>
          <thead className="bg-surface-muted text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2">
                Canal
              </th>
              <th scope="col" className="px-3 py-2">
                Visites
              </th>
              <th scope="col" className="px-3 py-2">
                Candidates
              </th>
              <th scope="col" className="px-3 py-2">
                Candidatures validées
              </th>
              <th scope="col" className="px-3 py-2">
                Demandes partenaires
              </th>
              <th scope="col" className="px-3 py-2">
                Demandes acheteurs
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {(data ?? []).map((s) => (
              <tr key={s.canal}>
                <th scope="row" className="px-3 py-2 font-medium">
                  <span className="font-mono">{s.canal}</span> · {s.label}
                </th>
                <td className="px-3 py-2">
                  {s.visits}
                  <span className="block text-xs text-muted-foreground">
                    {Object.entries(s.visitsByPage)
                      .filter(([, n]) => n)
                      .map(([page, n]) => `${PAGES[page] ?? page} : ${n}`)
                      .join(" · ")}
                  </span>
                </td>
                <td className="px-3 py-2">{s.candidates}</td>
                <td className="px-3 py-2">{s.submittedApplications}</td>
                <td className="px-3 py-2">{s.partnerRequests}</td>
                <td className="px-3 py-2">{s.buyerRequests}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Note GCL-SITE-2026-11-RIT : canaux des QR codes du Guichet Brevets et de la Réserve (compteur commun /admin/canaux). */}
      <div className="pt-6">
        <PageCanalStats />
      </div>
    </div>
  );
}
