"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Clock, Info, RefreshCw, ShieldAlert, XCircle } from "lucide-react";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";
import {
  STATUS_LABEL,
  STATUS_TONE,
  formatDateTime,
  formatMoney,
  type Alert,
  type ExpenseBrief,
  type LineRow,
  type Summary,
  type SyncStatus,
} from "@/lib/finance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form-fields";
import { EmptyState, Skeleton, Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

interface MfaSetupResponse {
  otpauthUrl: string;
  qrCodeDataUrl: string;
}

/**
 * Double authentification obligatoire pour tous les roles du module financier (Partie E §6) :
 * tant qu'elle n'est pas activee, l'espace n'affiche que son activation (l'API refuse de son cote
 * toute route financiere avec 403 MFA_REQUIRED).
 */
export function FinanceMfaGate({ children }: { children: ReactNode }) {
  const { user, isLoading } = useSession();
  if (isLoading) {
    return (
      <div className="flex justify-center py-16" aria-live="polite">
        <Spinner />
        <span className="sr-only">Chargement de la session…</span>
      </div>
    );
  }
  if (user && !user.mfaEnabled) return <MfaSetupRequired />;
  return <>{children}</>;
}

export function MfaSetupRequired() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [setup, setSetup] = useState<MfaSetupResponse | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    try {
      // POST /auth/mfa/setup repond sans enveloppe `data` (accounts/api.py MfaSetupView) : les deux formes sont acceptees.
      const res = (await apiClient.post<MfaSetupResponse>("/auth/mfa/setup")) as unknown as { data?: MfaSetupResponse } & Partial<MfaSetupResponse>;
      const payload = res.data ?? (res.qrCodeDataUrl ? { otpauthUrl: res.otpauthUrl ?? "", qrCodeDataUrl: res.qrCodeDataUrl } : null);
      if (payload) setSetup(payload);
    } catch (error) {
      push({ title: "Impossible d'initier la double authentification", description: error instanceof ApiClientError ? error.message : "Réessayez.", variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    try {
      await apiClient.post("/auth/mfa/verify", { code });
      push({ title: "Double authentification activée", variant: "success" });
      await queryClient.invalidateQueries();
    } catch (error) {
      push({ title: "Code invalide", description: error instanceof ApiClientError ? error.message : "Réessayez.", variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl py-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
            Double authentification obligatoire
          </CardTitle>
          <CardDescription>
            Les données financières de l&apos;Incubateur sont protégées : activez la double authentification pour continuer. Elle
            vous sera demandée à chaque connexion.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {setup ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Scannez ce code QR avec votre application d&apos;authentification, puis saisissez le code à 6 chiffres affiché.
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={setup.qrCodeDataUrl} alt="Code QR de double authentification" className="h-40 w-40 rounded-lg border border-border" />
              <div className="max-w-xs">
                <Label htmlFor="finance-mfa-code">Code à 6 chiffres</Label>
                <Input
                  id="finance-mfa-code"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                />
              </div>
              <Button onClick={verify} loading={busy} disabled={code.length !== 6}>
                Confirmer et accéder à mon espace
              </Button>
            </div>
          ) : (
            <Button onClick={start} loading={busy}>
              Activer la double authentification
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold text-foreground">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** « Derniere synchronisation » et « derniere mise a jour », affichees en permanence (Partie E §5 et E6). */
export function SyncBanner({ sync, lastUpdate }: { sync?: SyncStatus | null; lastUpdate?: string | null }) {
  const failed = sync?.lastStatus === "FAILED";
  return (
    <div
      className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-muted-foreground"
      role="status"
    >
      <span className="inline-flex items-center gap-1.5">
        <RefreshCw className={failed ? "h-3.5 w-3.5 text-danger" : "h-3.5 w-3.5"} aria-hidden="true" />
        Dernière synchronisation avec le logiciel comptable :{" "}
        <strong className="font-semibold text-foreground">{formatDateTime(sync?.lastSuccessAt)}</strong>
        {failed && <Badge tone="danger">échec</Badge>}
      </span>
      {lastUpdate !== undefined && (
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          Dernière mise à jour : <strong className="font-semibold text-foreground">{formatDateTime(lastUpdate)}</strong>
        </span>
      )}
      <span className="inline-flex items-center gap-1.5" data-testid="sync-example-notice">
        <Badge tone="warning">EXEMPLE</Badge>
        Comptabilité synchronisée : connecteur de démonstration, données fictives.
      </span>
      {sync?.concordance && (
        <span>
          Concordance :{" "}
          <Badge tone={sync.concordance.status === "CONCORDANT" ? "success" : "danger"}>
            {sync.concordance.status === "CONCORDANT" ? "au centime" : `écart ${formatMoney(sync.concordance.maxGap)}`}
          </Badge>
        </span>
      )}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? "default"}>{STATUS_LABEL[status] ?? status}</Badge>;
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-1 break-words font-display text-xl font-bold tabular-nums text-foreground">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

export function KpiTiles({ summary, currency, showPending = false }: { summary: Summary; currency: string; showPending?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {summary.received !== null && <Tile label="Fonds reçus" value={formatMoney(summary.received, currency)} />}
      <Tile label="Engagés (validés)" value={formatMoney(summary.committed, currency)} />
      {showPending && summary.pending !== undefined && <Tile label="En attente de validation" value={formatMoney(summary.pending, currency)} />}
      <Tile label="Décaissés" value={formatMoney(summary.disbursed, currency)} />
      {summary.balance !== null ? (
        <Tile label="Solde disponible" value={formatMoney(summary.balance, currency)} hint="reçu − décaissé" />
      ) : (
        <Tile label="Disponible budgétaire" value={formatMoney(summary.budgetAvailable, currency)} />
      )}
      <Tile
        label="Budget prévu"
        value={formatMoney(summary.budget, currency)}
        hint={summary.executionRate ? `${summary.executionRate.replace(".", ",")} % exécuté` : undefined}
      />
    </div>
  );
}

const ALERT_ICON = { danger: XCircle, warning: AlertTriangle, info: Info };
const ALERT_CLASS = {
  danger: "bg-danger/5 text-danger",
  warning: "bg-warning/5 text-warning",
  info: "bg-primary-50 text-primary-700",
};

export function AlertList({ alerts }: { alerts: Alert[] }) {
  if (alerts.length === 0) return <p className="text-sm text-muted-foreground">Aucune alerte.</p>;
  return (
    <ul className="space-y-2">
      {alerts.map((a, i) => {
        const Icon = ALERT_ICON[a.level];
        return (
          <li key={`${a.code}-${i}`} className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${ALERT_CLASS[a.level]}`}>
            <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="text-foreground">{a.message}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function TableWrap({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}

const th = "whitespace-nowrap px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground";
const td = "px-3 py-2 align-top";
const num = "px-3 py-2 text-right tabular-nums whitespace-nowrap";

export function LinesTable({ rows, showPending = true }: { rows: LineRow[]; showPending?: boolean }) {
  if (rows.length === 0) return <EmptyState title="Aucune ligne budgétaire" description="Aucune ligne dans ce périmètre." />;
  return (
    <TableWrap label="Exécution par ligne budgétaire">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="border-b border-border">
          <tr>
            <th className={th}>Ligne</th>
            <th className={th}>Projet</th>
            <th className={`${th} text-right`}>Prévu</th>
            <th className={`${th} text-right`}>Engagé</th>
            {showPending && <th className={`${th} text-right`}>En attente</th>}
            <th className={`${th} text-right`}>Décaissé</th>
            <th className={`${th} text-right`}>Disponible</th>
            <th className={`${th} text-right`}>Exécution</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className={td}>
                <span className="font-medium text-foreground">{r.code}</span> <span className="text-muted-foreground">{r.label}</span>
              </td>
              <td className={td}>{r.project ? r.project.code : "-"}</td>
              <td className={num}>{formatMoney(r.planned)}</td>
              <td className={num}>{formatMoney(r.committed)}</td>
              {showPending && <td className={num}>{formatMoney(r.pending)}</td>}
              <td className={num}>{formatMoney(r.disbursed)}</td>
              <td className={`${num} ${Number(r.available) < 0 ? "text-danger" : ""}`}>{formatMoney(r.available)}</td>
              <td className={num}>{r.executionRate ? `${r.executionRate.replace(".", ",")} %` : "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

/**
 * Prevu / engage / realise par rubrique ou par projet. Sur telephone (< 640 px), chaque ligne devient une
 * fiche (`table-stack`) ; au-dela, tableau classique, qui defile dans sa carte s'il manque de place.
 */
export function RowsTable({ rows, label }: { rows: { label: string; planned: string; committed: string; disbursed: string; executionRate: string | null }[]; label: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Aucune donnée.</p>;
  return (
    <TableWrap label={label}>
      <table className="table-stack w-full min-w-[520px] text-sm" data-testid="rows-table">
        <thead className="border-b border-border">
          <tr>
            <th className={th}>{label}</th>
            <th className={`${th} text-right`}>Prévu</th>
            <th className={`${th} text-right`}>Engagé</th>
            <th className={`${th} text-right`}>Réalisé</th>
            <th className={`${th} text-right`}>Exécution</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.label}>
              <td data-primary className={`${td} font-medium sm:font-normal`}>
                {r.label}
              </td>
              <td data-label="Prévu" className={num}>
                {formatMoney(r.planned)}
              </td>
              <td data-label="Engagé" className={num}>
                {formatMoney(r.committed)}
              </td>
              <td data-label="Réalisé" className={num}>
                {formatMoney(r.disbursed)}
              </td>
              <td data-label="Exécution" className={num}>
                {r.executionRate ? `${r.executionRate.replace(".", ",")} %` : "-"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

export function ExpenseTable({ rows, basePath, empty = "Aucune dépense." }: { rows: ExpenseBrief[]; basePath: string; empty?: string }) {
  if (rows.length === 0) return <EmptyState title={empty} description="Rien à afficher pour ce filtre." />;
  return (
    <TableWrap label="Dépenses">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="border-b border-border">
          <tr>
            <th className={th}>Référence</th>
            <th className={th}>Objet</th>
            <th className={th}>Ligne</th>
            <th className={`${th} text-right`}>Montant</th>
            <th className={th}>Statut</th>
            <th className={th}>Pièce</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((e) => (
            <tr key={e.id}>
              <td className={td}>
                <Link href={`${basePath}/${e.id}`} className="focus-ring whitespace-nowrap font-medium text-primary-700 underline-offset-2 hover:underline">
                  {e.reference}
                </Link>
              </td>
              <td className={td}>
                {e.label}
                <span className="block text-xs text-muted-foreground">{e.convention.reference}</span>
              </td>
              <td className={td}>{e.line.code}</td>
              <td className={num}>{formatMoney(e.amount, e.currency)}</td>
              <td className={td}>
                <StatusBadge status={e.status} />
              </td>
              <td className={td}>
                {e.hasSupportingDocument ? <Badge tone="success">jointe</Badge> : <Badge tone="warning">manquante</Badge>}
                {e.isExample && <Badge tone="muted" className="ml-1">EXEMPLE</Badge>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

export function LoadingBlock() {
  return (
    <div className="space-y-3" aria-busy="true">
      <Skeleton className="h-10 w-1/2" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export function ErrorBlock({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof ApiClientError ? error.message : "Les données financières sont momentanément indisponibles.";
  return (
    <div role="alert">
      <EmptyState
        title="Accès impossible"
        description={message}
        action={
          onRetry ? (
            <Button variant="outline" onClick={onRetry}>
              Réessayer
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}

export function Section({ title, description, children, actions }: { title: string; description?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {actions}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
