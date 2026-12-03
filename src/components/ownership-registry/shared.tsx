"use client";

import { useId, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Info, Lock, MinusCircle, XCircle } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  DISCLAIMER,
  OUTCOME_LABELS,
  OUTCOME_TONES,
  PRIVATE_TOOL_NOTE,
  STATUS_LABELS,
  STATUS_TONES,
  type Computation,
  type Indicator,
  type OtpSent,
  type Outcome,
  type Status,
  type TextVersion,
} from "@/lib/ownership-registry";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { LoadError } from "@/components/admin-programme/kit";

export function useRegistryState() {
  return useQuery({
    queryKey: ["propriete-reelle", "etat"],
    queryFn: async () => (await apiClient.get<{ enabled: boolean }>("/propriete-reelle/etat")).data!,
    staleTime: 60_000,
  });
}

/** Affiche le contenu seulement si le module est ouvert (drapeau OWNERSHIP_REGISTRY_ENABLED). */
export function RegistryGate({ children }: { children: ReactNode }) {
  const { data, isLoading, isError, error, refetch } = useRegistryState();
  if (isLoading) return <Skeleton className="h-40 w-full" />;
  if (isError && !data) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!data?.enabled) {
    return (
      <EmptyState
        title="Registre de la propriété réelle : pas encore ouvert"
        description="Le module ouvrira après l'adoption du règlement GCL-RPR-2026-01 et la confirmation écrite du cadre de protection des données. Aucune action n'est attendue de votre part pour l'instant."
      />
    );
  }
  return <>{children}</>;
}

export function PrivateToolNote({ className = "" }: { className?: string }) {
  return (
    <p className={`flex items-start gap-2 text-xs text-muted-foreground ${className}`}>
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      {PRIVATE_TOOL_NOTE}
    </p>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  return <Badge tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Badge>;
}

export function OutcomeBadge({ outcome }: { outcome: Outcome | null | undefined }) {
  if (!outcome) return null;
  return <Badge tone={OUTCOME_TONES[outcome]}>{OUTCOME_LABELS[outcome]}</Badge>;
}

/** Erreur affichée en place ; `onRetry` (lectures) ajoute « Réessayer ». */
export function ErrorNote({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-start gap-2 rounded-lg bg-danger/5 p-3 text-sm text-danger">
      <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">{errorMessage(error)}</span>
      {onRetry && (
        <button type="button" className="focus-ring rounded font-medium underline underline-offset-2" onClick={onRetry}>
          Réessayer
        </button>
      )}
    </div>
  );
}

function ReachedIcon({ reached }: { reached: boolean | null }) {
  if (reached === true) return <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />;
  if (reached === false) return <AlertTriangle className="h-4 w-4 text-warning" aria-hidden />;
  return <MinusCircle className="h-4 w-4 text-muted-foreground" aria-hidden />;
}

function IndicatorTile({ title, basis, indicator }: { title: string; basis: string; indicator?: Indicator }) {
  if (!indicator) return null;
  const label = indicator.reached === true ? "atteint" : indicator.reached === false ? "non atteint" : "sans seuil chiffré";
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-foreground" data-testid={`indicator-${title.slice(0, 1)}`}>
        {indicator.display}
      </p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-muted-foreground">Seuil</dt>
        <dd className="text-foreground">{indicator.thresholdDisplay}</dd>
        <dt className="text-muted-foreground">Écart</dt>
        <dd className="text-foreground">{indicator.gapDisplay ?? "-"}</dd>
        <dt className="text-muted-foreground">Appréciation</dt>
        <dd className="flex items-center gap-1 text-foreground">
          <ReachedIcon reached={indicator.reached} />
          {label}
        </dd>
      </dl>
      <p className="mt-2 text-[0.7rem] text-muted-foreground">{basis}</p>
    </div>
  );
}

/** Trois indicateurs calculés et affichés séparément, jamais additionnés (Art. 16), avec la mention obligatoire. */
export function IndicatorsPanel({ computation }: { computation?: Computation | null }) {
  if (!computation) return null;
  if (!computation.ok) {
    return (
      <p role="alert" className="rounded-lg bg-danger/5 p-3 text-sm text-danger">
        {computation.error?.message ?? "Calcul impossible : vérifiez la structure de détention."}
      </p>
    );
  }
  return (
    <section aria-labelledby="indicateurs-titre" className="space-y-3">
      <h3 id="indicateurs-titre" className="text-sm font-semibold text-foreground">
        Indicateurs de conformité du capital
        {computation.threshold?.label ? <span className="font-normal text-muted-foreground"> · secteur : {computation.threshold.label}</span> : null}
      </h3>
      <div className="grid gap-3 md:grid-cols-3">
        <IndicatorTile title="1. Société à capitaux congolais" basis="Loi n° 26/017, Art. 3 point 24 et Art. 6" indicator={computation.indicator1} />
        <IndicatorTile title="2. Part congolaise réelle (PCR)" basis="Loi n° 26/018, Art. 22 (table de l'Annexe 5)" indicator={computation.pcr} />
        <IndicatorTile title="3. Part des travailleurs congolais" basis="Loi n° 26/018, Art. 22" indicator={computation.workers} />
      </div>
      {computation.exclusiveZone && (
        <p className="text-xs text-muted-foreground">
          Zone exclusive de la commande publique (PCR {computation.exclusiveZone.thresholdDisplay}, Loi n° 26/018, Art. 14) :{" "}
          {computation.exclusiveZone.reached ? "condition de capital remplie" : "condition de capital non remplie"}.
        </p>
      )}
      {!!computation.dualNationals?.length && (
        <p className="text-xs text-warning">Double nationalité dont congolaise, comptée et signalée à la Cellule : {computation.dualNationals.join(", ")}.</p>
      )}
      {!!computation.excludedNominees?.length && (
        <p className="text-xs text-danger">Parts exclues des trois indicateurs (prête-nom établi) : {computation.excludedNominees.join(", ")}.</p>
      )}
      <p className="text-xs font-medium text-muted-foreground" data-testid="registry-disclaimer">
        {computation.disclaimer || DISCLAIMER}.
      </p>
    </section>
  );
}

/** Numéro masqué comme le serveur (`otp.mask`) : seuls les trois derniers chiffres restent visibles. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length > 3 ? `•••${digits.slice(-3)}` : "•••";
}

/**
 * Signature électronique simple : texte exact affiché, case d'acceptation, code à usage unique (SMS ou courriel).
 * L'horodatage, l'adresse IP, l'empreinte du document et la version du texte sont enregistrés par le serveur.
 */
export function OtpSignature({
  text,
  title,
  onRequestCode,
  onSign,
  channels = ["SMS", "EMAIL"],
  disabled,
  destinationHint,
}: {
  text: TextVersion;
  title: string;
  onRequestCode: (channel: "SMS" | "EMAIL") => Promise<OtpSent>;
  onSign: (code: string, textId: string) => Promise<void>;
  channels?: ("SMS" | "EMAIL")[];
  disabled?: boolean;
  /** Où le code sera envoyé pour le canal choisi (numéro masqué), affiché avant l'envoi. */
  destinationHint?: (channel: "SMS" | "EMAIL") => string;
}) {
  const id = useId();
  const { push } = useToast();
  const [accepted, setAccepted] = useState(false);
  const [channel, setChannel] = useState<"SMS" | "EMAIL">(channels[0] ?? "EMAIL");
  const [sent, setSent] = useState<OtpSent | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function request() {
    setBusy(true);
    try {
      setSent(await onRequestCode(channel));
    } catch (error) {
      push({ title: "Code non envoyé", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }
  async function sign() {
    setBusy(true);
    try {
      await onSign(code, text.id);
      push({ title: "Signature enregistrée", variant: "success" });
      setSent(null);
      setCode("");
    } catch (error) {
      push({ title: "Signature refusée", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Lock className="h-4 w-4" aria-hidden />
          {title}
        </CardTitle>
        <CardDescription>
          Texte version {text.version}
          {text.provisional ? " (texte provisoire, à valider par la direction du Programme)" : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <blockquote className="whitespace-pre-line rounded-lg bg-surface-muted/60 p-4 text-sm text-foreground">{text.body}</blockquote>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} disabled={disabled} />
          J&apos;ai lu et j&apos;accepte le texte exact affiché ci-dessus.
        </label>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Label htmlFor={`${id}-channel`}>Recevoir le code par</Label>
            <Select id={`${id}-channel`} value={channel} onChange={(e) => setChannel(e.target.value as "SMS" | "EMAIL")} disabled={disabled}>
              {channels.map((c) => (
                <option key={c} value={c}>
                  {c === "SMS" ? "SMS" : "Courriel"}
                </option>
              ))}
            </Select>
          </div>
          <Button variant="outline" onClick={request} loading={busy && !sent} disabled={!accepted || disabled}>
            Recevoir le code
          </Button>
        </div>
        {destinationHint && !sent && (
          <p className="text-xs text-muted-foreground" data-testid="otp-destination-hint">
            {destinationHint(channel)}
          </p>
        )}
        {sent && (
          <div className="space-y-3 rounded-lg border border-border p-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              Code envoyé ({sent.channel === "SMS" ? "SMS" : "courriel"}) à {sent.destination}. Il expire dans 10 minutes.
              {sent.demoCode ? <span className="ml-1 font-mono text-foreground">Démonstration : {sent.demoCode}</span> : null}
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <div className="max-w-[10rem]">
                <Label htmlFor={`${id}-code`}>Code à 6 chiffres</Label>
                <Input id={`${id}-code`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
              </div>
              <Button onClick={sign} loading={busy} disabled={code.length !== 6 || !accepted}>
                Signer
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function Section({ title, description, children, id }: { title: string; description?: string; children: ReactNode; id?: string }) {
  return (
    <Card id={id}>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

/** Téléchargement d'un fichier de l'API (lu en mémoire, jamais d'URL directe vers l'API dans le DOM). */
export async function downloadFile(path: string, fallbackName: string) {
  const { blob, headers } = await apiClient.getBlob(path);
  const name = /filename="([^"]+)"/.exec(headers.get("Content-Disposition") ?? "")?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
