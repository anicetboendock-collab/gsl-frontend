import Link from "next/link";
import { Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { ATTESTATION_STATUS_LABELS, formatDateFr, type AttestationStatus, type PublicAttestation } from "@/lib/arbitrage";

/** Mention de bas de page (specification GCL-LSO-2026-01-DEV, section 3.8), dans les deux etats et sur la verification. */
export const LSO_FOOTER_MENTION =
  "La Licence Sociale d'Opérer est un outil méthodologique propre au Programme Génération Contenu Local. Elle n'est ni une autorisation administrative, ni une certification, et elle ne remplace aucune décision de l'ARSP ni d'une autre autorité publique. Génération Contenu Local est une initiative portée par l'Incubateur Génération Contenu Local.";

export const LSO_NOT_FOUND =
  "Aucune attestation LSO ne porte ce numéro. Vérifiez la saisie. Une attestation dont le numéro ne figure pas dans cet index n'a pas été délivrée par le Programme.";

export function LsoFooterMention({ className }: { className?: string }) {
  return <p className={cn("max-w-[75ch] text-sm leading-relaxed text-muted-foreground", className)}>{LSO_FOOTER_MENTION}</p>;
}

/** Pastille de classe : la couleur (A vert fonce, B vert clair) n'est jamais seule, la lettre et le libelle l'accompagnent. */
export function ClassPill({ value, degree }: { value: string; degree?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        value === "A" ? "border-success bg-success text-success-foreground" : "border-success/30 bg-success/10 text-success",
      )}
    >
      <span aria-hidden className="font-display text-sm leading-none">{value}</span>
      <span>
        <span className="sr-only">Classe {value} : </span>
        {degree}
      </span>
    </span>
  );
}

export function AttestationStatusBadge({ status }: { status: AttestationStatus | null }) {
  if (!status) return <Badge tone="muted">Non publiée</Badge>;
  const s = ATTESTATION_STATUS_LABELS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

/** Bandeau d'etat de la page de verification (section 6) ; jamais la couleur seule. */
export function statusBanner(a: PublicAttestation): { text: string; tone: "success" | "muted" | "danger"; href?: string } {
  switch (a.status) {
    case "EXPIRED":
      return { text: `Attestation authentique : expirée le ${formatDateFr(a.validUntil)}`, tone: "muted" };
    case "WITHDRAWN":
      return { text: `Attestation retirée le ${formatDateFr(a.withdrawnAt)}, motif : ${a.withdrawalReason}`, tone: "danger" };
    case "REPLACED":
      return {
        text: `Décision remplacée par la décision ${a.replacedBy ?? ""}`.trim(),
        tone: "muted",
        href: a.replacedBy ? `/lso/verifier/${a.replacedBy}` : undefined,
      };
    case "UNDER_REVIEW":
      return { text: "Attestation authentique : en vigueur, réévaluation en cours", tone: "success" };
    default:
      return { text: "Attestation authentique : en vigueur", tone: "success" };
  }
}

/** Synthese des cinq piliers en barres de 0 a 20 (la valeur est toujours ecrite). */
export function PillarBars({ pillars }: { pillars: PublicAttestation["pillars"] }) {
  return (
    <ul className="space-y-3" aria-label="Synthèse par pilier, notes sur 20">
      {pillars.map((p) => (
        <li key={p.code} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
          <span className="text-foreground">{p.label}</span>
          <span className="font-semibold tabular-nums text-foreground">{p.note} / 20</span>
          <span aria-hidden className="col-span-2 h-2 overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full bg-primary" style={{ width: `${(p.note / 20) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Champ « Numéro de l'attestation » : formulaire GET vers /lso/verifier (fonctionne sans JavaScript). */
export function VerifyForm({ disabled }: { disabled: boolean }) {
  return (
    <form action="/lso/verifier" method="get" className="max-w-xl" data-testid="lso-verify-form">
      <label htmlFor="numero" className="block text-sm font-medium text-foreground">
        Numéro de l&apos;attestation
      </label>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row">
        <input
          id="numero"
          name="numero"
          required
          disabled={disabled}
          placeholder="GCL-LSO-AAAA-NNNNN"
          autoComplete="off"
          maxLength={20}
          aria-describedby={disabled ? "numero-indisponible" : undefined}
          className="focus-ring h-11 min-w-0 flex-1 rounded-md border border-border bg-surface px-3 font-mono text-sm uppercase disabled:cursor-not-allowed disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={disabled}
          className="focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-md bg-cta px-5 text-sm font-semibold text-cta-foreground hover:bg-cta-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Search className="h-4 w-4" aria-hidden /> Vérifier
        </button>
      </div>
      {disabled && (
        <p id="numero-indisponible" className="mt-2 text-sm text-muted-foreground">
          La vérification en ligne sera disponible à l&apos;ouverture de l&apos;index.
        </p>
      )}
    </form>
  );
}

/** Tableau de l'index : une ligne cliquable par attestation ; fiches empilees sur petit ecran (`table-stack`). */
export function AttestationTable({ items, preview = false }: { items: PublicAttestation[]; preview?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-surface shadow-sm max-sm:px-4">
      <table className="table-stack w-full min-w-[900px] text-left text-sm" data-testid="index-table">
        <caption className="sr-only">Attestations LSO publiées</caption>
        <thead className="text-xs uppercase text-muted-foreground">
          <tr className="border-b border-border">
            {["Numéro d'attestation", "Entreprise", "Site", "Province", "Secteur", "Classe", "Décision", "Date de décision", "Validité", "Statut"].map(
              (h) => (
                <th key={h} scope="col" className="px-4 py-3">
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {items.map((a, i) => (
            <tr key={a.attestationNumber ?? `apercu-${i}`} className="relative border-b border-border/60 last:border-0 hover:bg-surface-muted/60">
              <td data-primary className="px-4 py-3 font-mono text-xs font-semibold text-foreground">
                {a.attestationNumber && !preview ? (
                  <Link
                    href={`/lso/verifier/${a.attestationNumber}`}
                    className="focus-ring after:absolute after:inset-0 hover:text-primary hover:underline"
                  >
                    {a.attestationNumber}
                  </Link>
                ) : (
                  <span className="text-muted-foreground">{a.attestationNumber ?? "Attribué à la publication"}</span>
                )}
              </td>
              <td data-label="Entreprise" className="px-4 py-3 font-medium text-foreground">
                {a.entityName}
                {a.gclGroupMention && <span className="mt-1 block text-xs font-normal text-muted-foreground">{a.gclGroupMention}</span>}
              </td>
              <td data-label="Site" className="px-4 py-3">{a.site}</td>
              <td data-label="Province" className="px-4 py-3">{a.province}</td>
              <td data-label="Secteur" className="px-4 py-3">{a.sectorLabel}</td>
              <td data-label="Classe" className="px-4 py-3">
                <ClassPill value={a.classification} degree={a.degree} />
              </td>
              <td data-label="Décision" className="px-4 py-3">{a.decision}</td>
              <td data-label="Date de décision" className="px-4 py-3 tabular-nums">{formatDateFr(a.decisionDate)}</td>
              <td data-label="Validité" className="px-4 py-3 tabular-nums">
                {a.validUntil ? `jusqu'au ${formatDateFr(a.validUntil)}` : "2 ans après la décision"}
              </td>
              <td data-label="Statut" className="px-4 py-3">
                <AttestationStatusBadge status={a.status} />
                {a.status === "WITHDRAWN" && (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    le {formatDateFr(a.withdrawnAt)}, motif : {a.withdrawalReason}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
