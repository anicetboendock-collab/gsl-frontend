"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Info, Share2, UserMinus } from "lucide-react";
import { ConfirmModal, FormError, QueryState } from "@/components/admin-programme/kit";
import { apiClient, errorMessage } from "@/lib/api-client";
import { TCO_INDICATIVE_NOTICE, TCO_TOOL_VERSION } from "@/lib/dashboard";
import { formatDateTime, type TcoComparison, type TcoDossierDetail, type TcoShare } from "@/lib/tco";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/tco/dialog";
import { useTcoVersions } from "@/components/tco/queries";
import { validateDossierTitle } from "@/lib/tco-forms";

/** Mention obligatoire et permanente des calculateurs TCO (dossier des contenus, Partie C). */
export function IndicativeNotice() {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-accent-50 px-3 py-2 text-xs text-accent-foreground" data-testid="tco-indicative-notice">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>
        <strong>{TCO_INDICATIVE_NOTICE} (note méthodologique version {TCO_TOOL_VERSION}).</strong> Les formules et les repères sont en
        attente de revue indépendante et de calibrage sur des données réelles. Les résultats ne constituent ni une attestation, ni un avis
        juridique ou fiscal, et ne peuvent fonder seuls une décision.
      </span>
    </p>
  );
}

function show(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "number") return value.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  if (typeof value === "boolean") return value ? "oui" : "non";
  return String(value);
}

/** « Comparer deux versions » : hypotheses modifiees et resultats cles, cote a cote. */
export function ComparePanel({ dossier }: { dossier: TcoDossierDetail }) {
  const versions = useTcoVersions(dossier.id);
  const numbers = (versions.data ?? []).map((v) => v.number).sort((x, y) => x - y);
  const last = numbers[numbers.length - 1] ?? 0;
  const [a, setA] = useState<number | null>(null);
  const [b, setB] = useState<number | null>(null);
  const left = a ?? (numbers.length > 1 ? (numbers[numbers.length - 2] ?? null) : null);
  const right = b ?? (numbers.length > 1 ? last : null);
  const comparison = useQuery({
    queryKey: ["tco", "dossier", dossier.id, "comparer", left, right],
    queryFn: async () => (await apiClient.get<TcoComparison>(`/tco/dossiers/${dossier.id}/comparer?a=${left}&b=${right}`)).data!,
    enabled: left !== null && right !== null && left !== right,
    staleTime: Infinity,
  });

  if (versions.isLoading) return <Skeleton className="h-32 w-full" />;
  if (versions.error) {
    return (
      <QueryState isLoading={false} error={versions.error} onRetry={() => void versions.refetch()} isEmpty={false} emptyTitle="">
        {null}
      </QueryState>
    );
  }
  if (numbers.length < 2) {
    return <EmptyState title="Une seule version" description="Enregistrez au moins deux versions pour les comparer." />;
  }
  const select = (id: string, value: number | null, onChange: (n: number) => void, label: string) => (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <select
        id={id}
        value={value ?? ""}
        onChange={(e) => onChange(Number(e.target.value))}
        className="focus-ring mt-1 h-9 rounded-lg border border-border bg-surface px-2.5 text-sm"
      >
        {numbers.map((n) => (
          <option key={n} value={n}>
            Version {n}
          </option>
        ))}
      </select>
    </div>
  );
  const data = comparison.data;
  return (
    <div className="space-y-4" data-testid="tco-compare">
      <div className="flex flex-wrap gap-3">
        {select("tco-compare-a", left, setA, "Version A")}
        {select("tco-compare-b", right, setB, "Version B")}
      </div>
      {left === right ? (
        <p className="text-sm text-muted-foreground">Choisissez deux versions différentes.</p>
      ) : comparison.error ? (
        <QueryState isLoading={false} error={comparison.error} onRetry={() => void comparison.refetch()} isEmpty={false} emptyTitle="">
          {null}
        </QueryState>
      ) : comparison.isLoading || !data ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <>
          <section className="min-w-0">
            <h3 className="font-display text-base font-semibold text-foreground">Hypothèses modifiées</h3>
            <p className="text-xs text-muted-foreground">
              Version {data.a.number} du {formatDateTime(data.a.createdAt)} ({data.a.authorName}) · version {data.b.number} du{" "}
              {formatDateTime(data.b.createdAt)} ({data.b.authorName}) · {data.unchangedCount} hypothèse{data.unchangedCount > 1 ? "s" : ""}{" "}
              inchangée{data.unchangedCount > 1 ? "s" : ""}
            </p>
            {data.hypotheses.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Aucune hypothèse ne diffère.</p>
            ) : (
              <table className="table-stack mt-2 w-full text-sm">
                <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Hypothèse</th>
                    <th className="px-3 py-2 font-medium">Version {data.a.number}</th>
                    <th className="px-3 py-2 font-medium">Version {data.b.number}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.hypotheses.map((h) => (
                    <tr key={h.path} className="border-b border-border last:border-0">
                      <td data-primary className="px-3 py-2 [overflow-wrap:anywhere]">
                        {h.label}
                      </td>
                      <td data-label={`Version ${data.a.number}`} className="px-3 py-2 tabular-nums">
                        {show(h.a)}
                      </td>
                      <td data-label={`Version ${data.b.number}`} className="px-3 py-2 font-medium tabular-nums">
                        {show(h.b)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <section className="min-w-0">
            <h3 className="font-display text-base font-semibold text-foreground">Résultats clés</h3>
            <table className="table-stack mt-2 w-full text-sm">
              <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Résultat</th>
                  <th className="px-3 py-2 font-medium">Version {data.a.number}</th>
                  <th className="px-3 py-2 font-medium">Version {data.b.number}</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((r) => (
                  <tr key={r.label} className={r.changed ? "border-b border-border bg-primary-50/40 last:border-0" : "border-b border-border last:border-0"}>
                    <td data-primary className="px-3 py-2 [overflow-wrap:anywhere]">
                      {r.label}
                      {r.unit ? <span className="text-xs text-muted-foreground"> ({r.unit})</span> : null}
                    </td>
                    <td data-label={`Version ${data.a.number}`} className="px-3 py-2 tabular-nums">
                      {show(r.a)}
                    </td>
                    <td data-label={`Version ${data.b.number}`} className="px-3 py-2 font-medium tabular-nums">
                      {show(r.b)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}

/** « Dupliquer » : nouveau dossier dont la version 1 reprend la version choisie. */
export function DuplicateButton({ dossier, basePath }: { dossier: TcoDossierDetail; basePath: string }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [version, setVersion] = useState<number>(1);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const versions = Array.from({ length: dossier.latestVersionNumber ?? 0 }, (_, i) => i + 1);
  const invalid = validateDossierTitle(title);

  function start() {
    setTitle(`${dossier.title} (copie)`.slice(0, 200));
    setVersion(dossier.latestVersionNumber ?? 1);
    setFailure(null);
    setOpen(true);
  }

  async function duplicate() {
    if (invalid) return;
    setBusy(true);
    setFailure(null);
    try {
      const res = await apiClient.post<TcoDossierDetail>(`/tco/dossiers/${dossier.id}/dupliquer`, { version, title: title.trim() });
      await queryClient.invalidateQueries({ queryKey: ["tco", "dossiers"] });
      toast.push({ variant: "success", title: "Dossier dupliqué", description: `La version ${version} est la version 1 du nouveau dossier.` });
      router.push(`${basePath}/${res.data!.id}`);
    } catch (error) {
      setFailure(errorMessage(error));
      toast.push({ variant: "error", title: "Duplication impossible", description: errorMessage(error) });
      setBusy(false);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={start}>
        <Copy className="h-4 w-4" aria-hidden />
        Dupliquer
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        locked={busy}
        title="Dupliquer le dossier"
        description="Un nouveau dossier repart des hypothèses de la version choisie."
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
              Annuler
            </Button>
            <Button type="submit" form="tco-duplicate-form" loading={busy} disabled={Boolean(invalid)}>
              Créer la copie
            </Button>
          </>
        }
      >
        <form
          id="tco-duplicate-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void duplicate();
          }}
        >
          <div>
            <label htmlFor="tco-duplicate-version" className="text-sm font-medium text-foreground">
              Version de départ
            </label>
            <select
              id="tco-duplicate-version"
              value={version}
              onChange={(e) => setVersion(Number(e.target.value))}
              className="focus-ring mt-1 h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm"
            >
              {versions.map((n) => (
                <option key={n} value={n}>
                  Version {n}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="tco-duplicate-title" className="text-sm font-medium text-foreground">
              Intitulé du nouveau dossier
            </label>
            <input
              id="tco-duplicate-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              minLength={2}
              maxLength={200}
              required
              className="focus-ring mt-1 h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm"
            />
          </div>
        </form>
        <FormError message={failure} />
      </Modal>
    </>
  );
}

/** Partage d'un argumentaire MPME avec un donneur d'ordre (revocable). */
export function SharePanel({ dossier }: { dossier: TcoDossierDetail }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<{ userId: string; name: string } | null>(null);
  const [sharing, setSharing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<TcoShare | null>(null);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const toast = useToast();
  const queryClient = useQueryClient();
  const search = q.trim();
  const recipients = useQuery({
    queryKey: ["tco", "destinataires", search],
    queryFn: async () => (await apiClient.get<{ userId: string; name: string }[]>(`/tco/destinataires?q=${encodeURIComponent(search)}`)).data ?? [],
    enabled: open && search.length >= 2,
  });
  const shares: TcoShare[] = (dossier.shares ?? []).filter((s) => !s.revokedAt);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["tco", "dossier", dossier.id] });

  function start() {
    setQ("");
    setSelected(null);
    setFailure(null);
    setOpen(true);
  }

  async function share() {
    if (!selected) return;
    setSharing(true);
    setFailure(null);
    try {
      await apiClient.post(`/tco/dossiers/${dossier.id}/partages`, { recipientId: selected.userId });
      toast.push({ variant: "success", title: "Argumentaire partagé", description: `${selected.name} peut le lire et le commenter.` });
      setOpen(false);
      await refresh();
    } catch (error) {
      setFailure(errorMessage(error));
      toast.push({ variant: "error", title: "Partage impossible", description: errorMessage(error) });
    } finally {
      setSharing(false);
    }
  }

  async function revoke(s: TcoShare) {
    try {
      await apiClient.post(`/tco/dossiers/${dossier.id}/partages/${s.id}/revocation`);
      toast.push({ variant: "success", title: "Partage révoqué", description: `${s.recipientName} n'y a plus accès.` });
      setRevokeOpen(false);
      await refresh();
    } catch (error) {
      toast.push({ variant: "error", title: "Révocation impossible", description: errorMessage(error) });
    }
  }

  return (
    <div className="space-y-4" data-testid="tco-share">
      <p className="text-sm text-muted-foreground">
        Une entreprise donneuse d&apos;ordre ne voit vos résultats que si vous les lui partagez. Elle lit le dossier et peut le commenter, sans
        pouvoir le modifier ; vous pouvez révoquer le partage à tout moment.
      </p>
      <Button type="button" onClick={start}>
        <Share2 className="h-4 w-4" aria-hidden />
        Partager avec un donneur d&apos;ordre
      </Button>
      <div>
        <h3 className="text-sm font-semibold text-foreground">Partages en cours</h3>
        {shares.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">Ce dossier n&apos;est partagé avec aucun donneur d&apos;ordre.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {shares.map((s) => (
              <li key={s.id} className="flex flex-col gap-2 rounded-lg border border-border px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="min-w-0 text-sm">
                  <span className="font-medium text-foreground">{s.recipientName}</span>{" "}
                  <Badge tone="muted">depuis le {formatDateTime(s.createdAt)}</Badge>
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setRevoking(s);
                    setRevokeOpen(true);
                  }}
                >
                  <UserMinus className="h-4 w-4" aria-hidden /> Révoquer
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        locked={sharing}
        title="Partager l'argumentaire"
        description="Choisissez le donneur d'ordre qui pourra lire et commenter ce dossier."
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={sharing}>
              Annuler
            </Button>
            <Button type="button" onClick={share} loading={sharing} disabled={!selected}>
              Confirmer le partage
            </Button>
          </>
        }
      >
        <label htmlFor="tco-share-search" className="text-sm font-medium text-foreground">
          Donneur d&apos;ordre
        </label>
        <input
          id="tco-share-search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSelected(null);
          }}
          placeholder="Raison sociale (2 caractères au moins)"
          className="focus-ring mt-1 h-10 w-full min-w-0 rounded-lg border border-border bg-surface px-3 text-sm"
        />
        <div className="mt-3" aria-live="polite">
          {search.length < 2 ? (
            <p className="text-xs text-muted-foreground">Saisissez au moins 2 caractères.</p>
          ) : recipients.isLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : recipients.error ? (
            <p className="text-sm text-danger">Recherche impossible : {errorMessage(recipients.error)}</p>
          ) : !recipients.data?.length ? (
            <p className="text-xs text-muted-foreground">Aucun donneur d&apos;ordre trouvé.</p>
          ) : (
            <fieldset className="space-y-2">
              <legend className="sr-only">Résultats de la recherche</legend>
              {recipients.data.map((r) => {
                const already = shares.some((s) => s.recipientId === r.userId);
                return (
                  <label
                    key={r.userId}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border px-3 py-2 text-sm has-[:checked]:border-primary-300 has-[:checked]:bg-primary-50/60"
                  >
                    <input
                      type="radio"
                      name="tco-share-recipient"
                      className="h-4 w-4"
                      disabled={already}
                      checked={selected?.userId === r.userId}
                      onChange={() => setSelected(r)}
                    />
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {r.name}
                      {already && <span className="text-xs text-muted-foreground"> (déjà partagé)</span>}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          )}
        </div>
        <FormError message={failure} />
      </Modal>

      <ConfirmModal
        open={revokeOpen}
        onClose={() => setRevokeOpen(false)}
        onConfirm={async () => {
          if (revoking) await revoke(revoking);
        }}
        title="Révoquer le partage"
        description={revoking ? `${revoking.recipientName} n'aura plus accès à ce dossier, immédiatement.` : ""}
        confirmLabel="Confirmer la révocation"
        danger
      />
    </div>
  );
}
