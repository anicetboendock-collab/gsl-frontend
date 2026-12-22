"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Factory, Paperclip, X } from "lucide-react";
import { errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { MPME_SUJETS_BASE, NIVEAU_LABELS, uploadPiece, type Niveau, type Piece, type StatutMpme } from "./api";

const STATUT_TONES: Record<StatutMpme, "warning" | "success" | "primary" | "muted"> = {
  A_VALIDER: "warning",
  VALIDE: "primary",
  OUVERT: "success",
  ATTRIBUE: "muted",
  NON_CONFIRME: "muted",
};

export function StatutBadge({ statut, label }: { statut: StatutMpme; label: string }) {
  return <Badge tone={STATUT_TONES[statut]}>{label}</Badge>;
}

export function NiveauBadge({ niveau, accueil }: { niveau: Niveau; accueil?: boolean }) {
  return (
    <Badge tone={niveau === "LEGER" ? "muted" : "primary"}>
      {NIVEAU_LABELS[niveau]}
      {accueil ? " : entreprise d'accueil" : ""}
    </Badge>
  );
}

const TABS = [
  { href: MPME_SUJETS_BASE, label: "Sujets pour votre entreprise", exact: true },
  { href: `${MPME_SUJETS_BASE}/mes-sujets`, label: "Mes sujets" },
  { href: `${MPME_SUJETS_BASE}/profil`, label: "Services et compétences" },
  { href: `${MPME_SUJETS_BASE}/messages`, label: "Messages" },
];

/** Navigation interne de la rubrique « Sujets » (défilement horizontal sur téléphone). */
export function SujetsTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Rubrique Sujets" className="-mx-1 mb-6 overflow-x-auto">
      <ul className="flex min-w-max gap-1 px-1">
        {TABS.map((tab) => {
          const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "focus-ring inline-flex h-9 items-center rounded-full px-4 text-sm font-medium transition-colors",
                  active ? "bg-primary text-primary-foreground" : "bg-surface-muted text-foreground hover:bg-muted",
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Encadré de doc 2 §9.2 (tableau de bord des MPME et des start-up), à l'identique. */
export function EncartMpme() {
  return (
    <section className="dash-card-accent rounded-2xl border border-[var(--dash-soft-border)] bg-[var(--dash-soft)] p-5 sm:p-6" data-testid="encart-sujets-mpme">
      <div className="flex items-start gap-3">
        <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--dash-soft-border)] bg-surface text-[var(--dash-soft-fg)] sm:flex">
          <Factory className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold text-foreground">Des sujets pour votre entreprise</h2>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90">
            Vous avez déjà les équipements et les compétences pour répondre à un cahier des charges ? Signalez-le dès maintenant :
            les entreprises acheteuses le verront, et vous serez prévenu en premier à l&apos;ouverture du sujet. Les sujets moyens et
            lourds peuvent être portés par une MPME ou une start-up, avec au moins un jeune chercheur associé. Votre participation
            financière est facultative et ne compte pas dans la sélection.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href={`${MPME_SUJETS_BASE}#liste`}
              className="focus-ring inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-[var(--dash-primary-hover)]"
            >
              Voir les sujets
            </Link>
            <Link
              href={`${MPME_SUJETS_BASE}?statut=A_VALIDER#liste`}
              className="focus-ring inline-flex h-10 items-center rounded-lg border border-[var(--dash-soft-border)] bg-surface px-4 text-sm font-medium text-[var(--dash-soft-fg)] hover:bg-[var(--dash-soft)]"
            >
              Nous pouvons réaliser ce sujet
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Section({ title, description, children, id }: { title: string; description?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-4 rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <h2 className="font-display text-lg font-semibold text-foreground">{title}</h2>
      {description && <div className="mt-1 text-sm text-muted-foreground">{description}</div>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Pièces jointes facultatives : téléversement chiffré (POST /documents), analyse antivirale côté serveur. */
export function PiecesInput({ value, onChange, max = 5, label, testId }: { value: Piece[]; onChange: (p: Piece[]) => void; max?: number; label: string; testId?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const { push } = useToast();

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    try {
      const added: Piece[] = [];
      for (const file of Array.from(files).slice(0, max - value.length)) added.push(await uploadPiece(file));
      onChange([...value, ...added]);
    } catch (e) {
      push({ title: "Pièce refusée", description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div data-testid={testId}>
      <p className="mb-1.5 text-sm font-medium text-foreground">{label}</p>
      {value.length > 0 && (
        <ul className="mb-2 space-y-1">
          {value.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface-muted px-3 py-2 text-sm">
              <span className="truncate">{p.name}</span>
              <button
                type="button"
                className="focus-ring rounded p-1 text-muted-foreground hover:text-foreground"
                aria-label={`Retirer ${p.name}`}
                onClick={() => onChange(value.filter((x) => x.id !== p.id))}
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input ref={ref} type="file" className="sr-only" multiple accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => pick(e.target.files)} />
      <Button type="button" variant="outline" size="sm" loading={busy} disabled={value.length >= max} onClick={() => ref.current?.click()}>
        <Paperclip className="h-4 w-4" aria-hidden /> Joindre un fichier
      </Button>
      <p className="mt-1 text-xs text-muted-foreground">PDF ou image, {max} fichiers au plus. Facultatif.</p>
    </div>
  );
}

export function HorsLigneNote() {
  return (
    <p className="rounded-xl border border-border bg-surface-muted p-3 text-sm text-muted-foreground">
      Ce sujet relève du guichet DSEC : la validation et la candidature suivent la procédure hors ligne du guichet. Aucune action en ligne
      n&apos;est possible.
    </p>
  );
}
