"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Info, Share2, UserMinus } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { TCO_INDICATIVE_NOTICE, TCO_TOOL_VERSION } from "@/lib/dashboard";
import { formatDateTime, type TcoComparison, type TcoDossierDetail, type TcoShare } from "@/lib/tco";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/tco/dialog";
import { useTcoVersions } from "@/components/tco/queries";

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
  const [title, setTitle] = useState(`${dossier.title} (copie)`);
  const [version, setVersion] = useState<number>(dossier.latestVersionNumber ?? 1);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const versions = Array.from({ length: dossier.latestVersionNumber ?? 0 }, (_, i) => i + 1);

  async function duplicate() {
    setBusy(true);
    try {
      const res = await apiClient.post<TcoDossierDetail>(`/tco/dossiers/${dossier.id}/dupliquer`, { version, title: title.trim() });
      await queryClient.invalidateQueries({ queryKey: ["tco", "dossiers"] });
      toast.push({ variant: "success", title: "Dossier dupliqué", description: `La version ${version} est la version 1 du nouveau dossier.` });
      router.push(`${basePath}/${res.data!.id}`);
    } catch (error) {
      toast.push({ variant: "error", title: "Duplication impossible", description: errorMessage(error) });
      setBusy(false);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Copy className="h-4 w-4" aria-hidden />
        Dupliquer
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Dupliquer le dossier" description="Un nouveau dossier repart des hypothèses de la version choisie.">
        <form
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
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" loading={busy} disabled={title.trim().length < 2}>
              Dupliquer
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** Partage d'un argumentaire MPME avec un donneur d'ordre (revocable). */
export function SharePanel({ dossier }: { dossier: TcoDossierDetail }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();
  const queryClient = useQueryClient();
  const recipients = useQuery({
    queryKey: ["tco", "destinataires", q.trim()],
    queryFn: async () => (await apiClient.get<{ userId: string; name: string }[]>(`/tco/destinataires?q=${encodeURIComponent(q.trim())}`)).data ?? [],
    enabled: q.trim().length >= 2,
  });
  const shares: TcoShare[] = dossier.shares ?? [];
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["tco", "dossier", dossier.id] });

  async function share(userId: string, name: string) {
    setBusy(userId);
    try {
      await apiClient.post(`/tco/dossiers/${dossier.id}/partages`, { recipientId: userId });
      toast.push({ variant: "success", title: "Argumentaire partagé", description: `${name} peut le lire et le commenter.` });
      setQ("");
      await refresh();
    } catch (error) {
      toast.push({ variant: "error", title: "Partage impossible", description: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  async function revoke(s: TcoShare) {
    setBusy(s.id);
    try {
      await apiClient.post(`/tco/dossiers/${dossier.id}/partages/${s.id}/revocation`);
      toast.push({ variant: "success", title: "Partage révoqué", description: `${s.recipientName} n'y a plus accès.` });
      await refresh();
    } catch (error) {
      toast.push({ variant: "error", title: "Révocation impossible", description: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4" data-testid="tco-share">
      <p className="text-sm text-muted-foreground">
        Une entreprise donneuse d&apos;ordre ne voit vos résultats que si vous les lui partagez. Elle lit le dossier et peut le commenter, sans
        pouvoir le modifier ; vous pouvez révoquer le partage à tout moment.
      </p>
      <div>
        <label htmlFor="tco-share-search" className="text-sm font-medium text-foreground">
          Donneur d&apos;ordre
        </label>
        <input
          id="tco-share-search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Raison sociale (2 caractères au moins)"
          className="focus-ring mt-1 h-10 w-full min-w-0 rounded-lg border border-border bg-surface px-3 text-sm"
        />
        {(recipients.data ?? []).length > 0 && (
          <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
            {(recipients.data ?? []).map((r) => (
              <li key={r.userId} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="min-w-0 truncate">{r.name}</span>
                <Button size="sm" onClick={() => share(r.userId, r.name)} loading={busy === r.userId}>
                  <Share2 className="h-4 w-4" aria-hidden /> Partager
                </Button>
              </li>
            ))}
          </ul>
        )}
        {q.trim().length >= 2 && recipients.data?.length === 0 && <p className="mt-2 text-xs text-muted-foreground">Aucun donneur d&apos;ordre trouvé.</p>}
      </div>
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
                <Button size="sm" variant="outline" onClick={() => revoke(s)} loading={busy === s.id}>
                  <UserMinus className="h-4 w-4" aria-hidden /> Révoquer
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
