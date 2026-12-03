"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Paperclip } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  PIECE_LABELS,
  STATUTS_CANDIDATURE,
  VOIES,
  ZONES,
  type CandidatureDetail,
  type CandidatureList,
  type CandidatureSummary,
  type PieceSlot,
} from "@/lib/carrieres";
import {
  AdminHeading,
  CsvButton,
  formatDateTime,
  query,
  StatusBadge,
} from "@/components/public-forms/admin-kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { FormModal, MotifModal } from "@/components/admin/motif-modal";
import { appendMotifToNotes } from "@/lib/admin-motif";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Note GCL-SITE-2026-11-CAR : candidatures du formulaire de la page « Carrières et engagement ». Espace réservé à
 * l'équipe de recrutement (permission `carriere:review`) ; consultation des dossiers, téléchargement des pièces et export
 * journalisés. Pièces supprimées et données anonymisées douze mois après le dépôt, sauf nouvel accord du candidat.
 */
export default function AdminCarrieresPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <CandidaturesView />
    </Suspense>
  );
}

function CandidaturesView() {
  const params = useSearchParams();
  const [filters, setFilters] = useState({
    voie: "",
    offre: "",
    statut: "",
    zone: "",
    q: "",
  });
  const [openId, setOpenId] = useState<string | null>(params.get("id"));
  const qs = query(filters);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "carrieres", qs],
    queryFn: async () =>
      (
        await apiClient.get<CandidatureList>(
          `/admin/carrieres/candidatures${qs}`,
        )
      ).data,
  });
  const set =
    (key: keyof typeof filters) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setFilters((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="min-w-0 space-y-6">
      <AdminHeading title="Candidatures (Carrières et engagement)">
        Candidatures reçues par le formulaire de la page /carrieres. Espace
        réservé à l&apos;équipe de recrutement : chaque consultation de dossier,
        chaque téléchargement de pièce et chaque export sont journalisés. CV,
        lettres et résumés sont supprimés et les données anonymisées douze mois
        après le dépôt, sauf nouvel accord du candidat. Les offres se publient
        dans « Appels d&apos;offres et emplois ».
      </AdminHeading>
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="min-w-0">
            <Label htmlFor="car-f-voie">Voie</Label>
            <Select id="car-f-voie" value={filters.voie} onChange={set("voie")}>
              <option value="">Toutes les voies</option>
              {VOIES.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="car-f-offre">Offre</Label>
            <Select
              id="car-f-offre"
              value={filters.offre}
              onChange={set("offre")}
            >
              <option value="">Toutes les offres</option>
              {(data?.offres ?? []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.reference}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="car-f-statut">Statut</Label>
            <Select
              id="car-f-statut"
              value={filters.statut}
              onChange={set("statut")}
            >
              <option value="">Tous les statuts</option>
              {Object.entries(STATUTS_CANDIDATURE).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="car-f-zone">Zone</Label>
            <Select id="car-f-zone" value={filters.zone} onChange={set("zone")}>
              <option value="">Toutes les zones</option>
              {ZONES.map((z) => (
                <option key={z.value} value={z.value}>
                  {z.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="car-f-q">Recherche</Label>
            <Input
              id="car-f-q"
              value={filters.q}
              maxLength={120}
              placeholder="Nom, courriel, référence"
              onChange={set("q")}
            />
          </div>
        </CardContent>
      </Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {data ? `${data.total} candidature(s)` : ""}
        </p>
        <CsvButton
          path={`/admin/carrieres/candidatures.csv${qs}`}
          filename="candidatures-carrieres.csv"
        />
      </div>
      <div className="space-y-3">
        {isLoading && <Skeleton className="h-24" />}
        {isError && (
          <EmptyState
            title="Chargement impossible"
            description="Les candidatures n'ont pas pu être récupérées."
            action={
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                Réessayer
              </Button>
            }
          />
        )}
        {!isLoading && !isError && (data?.items ?? []).length === 0 && (
          <EmptyState
            title="Aucune candidature"
            description="Aucune candidature ne correspond aux filtres."
          />
        )}
        {(data?.items ?? []).map((c) => (
          <CandidatureCard
            key={c.id}
            item={c}
            open={openId === c.id}
            onToggle={() => setOpenId((id) => (id === c.id ? null : c.id))}
          />
        ))}
      </div>
    </div>
  );
}

function CandidatureCard({
  item,
  open,
  onToggle,
}: {
  item: CandidatureSummary;
  open: boolean;
  onToggle: () => void;
}) {
  const locked = Boolean(item.anonymiseLe);
  return (
    <Card data-testid="candidature-card">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="focus-ring block w-full min-w-0 p-4 text-left"
      >
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={item.statut} labels={STATUTS_CANDIDATURE} />
          <span className="font-mono text-xs text-muted-foreground">
            {item.reference}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatDateTime(item.createdAt)}
          </span>
          {item.pieces.length > 0 && (
            <Paperclip
              className="h-4 w-4 text-muted-foreground"
              aria-label="Pièces jointes"
            />
          )}
        </div>
        <p className="mt-1 truncate text-sm font-medium text-foreground">
          {locked ? "Candidature anonymisée" : item.nomComplet}
        </p>
        <p className="truncate text-sm text-muted-foreground">
          {item.voieLabel}
          {item.offreReference ? ` · ${item.offreReference}` : ""} ·{" "}
          {item.domaineLabel} · {item.zoneLabel}
        </p>
      </button>
      {open && <CandidatureDetailPanel id={item.id} />}
    </Card>
  );
}

function CandidatureDetailPanel({ id }: { id: string }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"notes" | "refus" | "accord" | null>(null);
  const { data: c, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "carrieres", "detail", id],
    queryFn: async () =>
      (
        await apiClient.get<CandidatureDetail>(
          `/admin/carrieres/candidatures/${id}`,
        )
      ).data,
  });
  if (isError && !c) return <div className="m-4"><LoadError error={error} onRetry={() => void refetch()} /></div>;
  if (isLoading || !c) return <Skeleton className="m-4 h-32" />;
  const locked = Boolean(c.anonymiseLe);
  const currentNotes = notes ?? c.notesInternes;

  /** Envoie une ou plusieurs modifications dans l'ordre (chacune au format habituel de la route). */
  async function update(
    bodies: Record<string, unknown> | Record<string, unknown>[],
    title: string,
  ): Promise<boolean> {
    setBusy(true);
    try {
      for (const body of Array.isArray(bodies) ? bodies : [bodies]) {
        await apiClient.patch(`/admin/carrieres/candidatures/${id}`, body);
      }
      push({ title, variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["admin", "carrieres"] });
      return true;
    } catch (error) {
      push({
        title: "Modification impossible",
        description: errorMessage(error),
        variant: "error",
      });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function download(slot: PieceSlot, name: string) {
    try {
      const { blob } = await apiClient.getBlob(
        `/admin/carrieres/candidatures/${id}/pieces/${slot}`,
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = name;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      push({
        title: "Téléchargement impossible",
        description: errorMessage(error),
        variant: "error",
      });
    }
  }

  const rows: [string, string][] = [
    [
      "Nom, post-nom, prénom",
      locked
        ? "Anonymisé"
        : [c.nom, c.postNom, c.prenom].filter(Boolean).join(" "),
    ],
    ["Téléphone", locked ? "-" : c.telephone || "-"],
    ["WhatsApp", locked ? "-" : c.whatsapp || "-"],
    ["Adresse électronique", locked ? "-" : c.email || "-"],
    [
      "Ville, province, zone",
      `${locked ? "" : `${c.ville}, `}${c.province} · ${c.zoneLabel}`,
    ],
    ["Voie", c.voieLabel],
    [
      "Offre",
      c.offreReference ? `${c.offreIntitule} (${c.offreReference})` : "-",
    ],
    [
      "Domaine de compétence principal",
      c.domainePrecision
        ? `${c.domaineLabel} : ${c.domainePrecision}`
        : c.domaineLabel,
    ],
    ["Disponibilité", c.disponibiliteLabel],
    ["Consentement", formatDateTime(c.consentementLe)],
    ["Conservation jusqu'au", formatDateTime(c.conservationJusquAu)],
    [
      "Nouvel accord du candidat",
      c.accordRenouveleLe ? formatDateTime(c.accordRenouveleLe) : "-",
    ],
  ];

  return (
    <CardContent className="space-y-4 border-t border-border p-4">
      <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[14rem_minmax(0,1fr)]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 whitespace-pre-line break-words text-foreground">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {!locked && (
        <div className="flex flex-wrap gap-2">
          {(Object.keys(PIECE_LABELS) as PieceSlot[]).map((slot) => {
            const piece = c.fichiers[slot];
            if (!piece) return null;
            return (
              <Button
                key={slot}
                variant="outline"
                size="sm"
                disabled={!piece.disponible}
                onClick={() => download(slot, piece.nom)}
              >
                <Paperclip className="h-4 w-4" aria-hidden />{" "}
                {PIECE_LABELS[slot]}
                {!piece.disponible && " (analyse en cours)"}
              </Button>
            );
          })}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-[16rem_minmax(0,1fr)]">
        <div className="min-w-0">
          <Label htmlFor={`statut-${id}`}>Statut</Label>
          <Select
            id={`statut-${id}`}
            value={c.statut}
            disabled={locked || busy}
            onChange={(e) => {
              // Un refus de candidature exige un motif : on passe par la modale.
              if (e.target.value === "NON_RETENUE") setDialog("refus");
              else void update({ statut: e.target.value }, "Statut enregistré");
            }}
          >
            {Object.entries(STATUTS_CANDIDATURE).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">Notes internes</p>
          <p className="mt-1 whitespace-pre-line break-words rounded-xl bg-surface-muted/60 p-3 text-sm text-foreground">
            {c.notesInternes || "Aucune note."}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={locked || busy}
          onClick={() => setDialog("notes")}
        >
          Modifier les notes
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={locked || busy}
          onClick={() => setDialog("accord")}
        >
          Nouvel accord du candidat : conserver 12 mois de plus
        </Button>
      </div>
      <FormModal
        open={dialog === "notes"}
        onClose={() => setDialog(null)}
        title="Notes internes"
        description={`Candidature ${c.reference}`}
        submitLabel="Enregistrer les notes"
        canSubmit={currentNotes !== c.notesInternes}
        onSubmit={async () => {
          if (await update({ notesInternes: currentNotes }, "Notes enregistrées")) setDialog(null);
        }}
      >
        <Label htmlFor={`notes-${id}`}>Notes internes</Label>
        <Textarea
          id={`notes-${id}`}
          maxLength={5000}
          rows={6}
          value={currentNotes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </FormModal>
      <FormModal
        open={dialog === "accord"}
        onClose={() => setDialog(null)}
        title="Conserver le dossier douze mois de plus"
        size="sm"
        submitLabel="Oui, prolonger la conservation"
        onSubmit={async () => {
          if (await update({ renouvelerAccord: true }, "Conservation prolongée de douze mois")) setDialog(null);
        }}
      >
        <p className="text-sm text-foreground">
          Le candidat a-t-il donné par écrit un nouvel accord pour être conservé douze mois de plus dans le vivier ?
          Ne confirmez que si c&apos;est le cas.
        </p>
      </FormModal>
      <MotifModal
        open={dialog === "refus"}
        onClose={() => setDialog(null)}
        title="Ne pas retenir la candidature"
        description={`Candidature ${c.reference}. Le statut passe à « Non retenue ».`}
        confirmLabel="Marquer non retenue"
        motifLabel="Motif"
        danger
        onConfirm={async (motif) => {
          const ok = await update(
            [
              { notesInternes: appendMotifToNotes(c.notesInternes, "Non retenue", motif) },
              { statut: "NON_RETENUE" },
            ],
            "Statut enregistré",
          );
          if (ok) setDialog(null);
        }}
      />
    </CardContent>
  );
}
