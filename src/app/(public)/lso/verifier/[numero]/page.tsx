import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { CheckCircle2, Download, Info, XCircle } from "lucide-react";
import { Container } from "@/components/ui/misc";
import { cn } from "@/lib/cn";
import { serverApi, ServerApiNotFound } from "@/lib/server-api";
import { formatDateFr, type PublicAttestation } from "@/lib/arbitrage";
import { ClassPill, LSO_NOT_FOUND, LsoFooterMention, PillarBars, statusBanner } from "@/components/arbitrage/lso-public";

interface Props {
  params: Promise<{ numero: string }>;
}

const NUMBER = /^GCL-LSO-\d{4}-\d{5}$/;

function normalize(raw: string): string {
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    // Saisie mal encodee : traitee comme un numero inconnu.
  }
  return value.trim().toUpperCase();
}

// Un seul appel par affichage (metadonnees et page) : la verification est limitee a 30 recherches par minute et par IP.
const load = cache(async (numero: string): Promise<PublicAttestation | null> => {
  // Toute autre forme est inconnue, sans appel a l'API ; un numero non publie recoit la meme reponse.
  if (!NUMBER.test(numero)) return null;
  try {
    return await serverApi<PublicAttestation>(`/arbitrage/verification/${numero}`);
  } catch (error) {
    if (error instanceof ServerApiNotFound) return null;
    throw error;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const numero = normalize((await params).numero);
  const attestation = await load(numero);
  return {
    title: attestation ? `Attestation LSO ${numero}` : "Vérification d'une attestation LSO",
    description: "Vérification en ligne d'une attestation LSO du Programme Génération Contenu Local.",
    // Les numeros inconnus ne sont jamais indexes par les moteurs de recherche (section 9).
    robots: attestation ? undefined : { index: false, follow: false },
  };
}

const BANNER_TONES = {
  success: "bg-success/10 text-success",
  muted: "border-border bg-muted text-foreground",
  danger: "bg-danger/10 text-danger",
} as const;

/** Page de verification d'une attestation LSO (specification GCL-LSO-2026-01-DEV, section 6), cible du QR code. */
export default async function VerifierPage({ params }: Props) {
  const numero = normalize((await params).numero);
  const a = await load(numero);

  return (
    <Container className="py-12 sm:py-16">
      <div className="mx-auto max-w-3xl">
        {!a ? (
          <div className="rounded-lg border border-border bg-surface p-8 shadow-sm" data-testid="verification-unknown">
            <XCircle className="h-10 w-10 text-danger" aria-hidden />
            <h1 className="mt-4 font-display text-2xl font-bold text-foreground">Vérification d&apos;une attestation LSO</h1>
            <p className="mt-3 text-base text-foreground">{LSO_NOT_FOUND}</p>
            <p className="mt-4 break-all font-mono text-sm text-muted-foreground">{numero.slice(0, 40)}</p>
            <Link href="/index-lso#verifier" className="mt-6 inline-block text-sm font-medium text-primary underline underline-offset-2">
              Saisir un autre numéro
            </Link>
          </div>
        ) : (
          <Attestation a={a} />
        )}
        <LsoFooterMention className="mt-10" />
      </div>
    </Container>
  );
}

function Attestation({ a }: { a: PublicAttestation }) {
  const banner = statusBanner(a);
  const Icon = banner.tone === "success" ? CheckCircle2 : banner.tone === "danger" ? XCircle : Info;
  return (
    <article className="space-y-8" data-testid="verification-valid">
      <p role="status" className={cn("flex items-start gap-3 rounded-lg border px-4 py-3 text-base font-semibold", BANNER_TONES[banner.tone])}>
        <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        {banner.href ? (
          <Link href={banner.href} className="underline underline-offset-2">
            {banner.text}
          </Link>
        ) : (
          <span>{banner.text}</span>
        )}
      </p>

      <header>
        <p className="font-mono text-sm font-semibold text-muted-foreground">{a.attestationNumber}</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-foreground">{a.entityName}</h1>
        <p className="mt-1 text-base text-muted-foreground">{a.site}</p>
        {a.gclGroupMention && <p className="mt-2 text-sm text-foreground">{a.gclGroupMention}</p>}
      </header>

      <dl className="grid gap-5 rounded-lg border border-border bg-surface p-6 text-sm sm:grid-cols-2">
        <Row label="Province" value={a.province} />
        <Row label="Secteur" value={a.sectorLabel} />
        <div>
          <dt className="text-xs text-muted-foreground">Classe</dt>
          <dd className="mt-1">
            <ClassPill value={a.classification} degree={a.degree} />
          </dd>
        </div>
        <Row label="Décision" value={a.decision} />
        <Row label="Note totale" value={`${a.totalNote} / 100`} />
        <Row label="Date de décision" value={formatDateFr(a.decisionDate)} />
        <Row label="Date de publication" value={formatDateFr(a.publishedAt, true)} />
        <Row label="Fin de validité" value={formatDateFr(a.validUntil)} />
      </dl>

      <section aria-labelledby="piliers">
        <h2 id="piliers" className="font-display text-xl font-bold text-foreground">
          Synthèse des cinq piliers
        </h2>
        <div className="mt-4 rounded-lg border border-border bg-surface p-6">
          <PillarBars pillars={a.pillars} />
        </div>
      </section>

      <section aria-labelledby="historique">
        <h2 id="historique" className="font-display text-xl font-bold text-foreground">
          Historique
        </h2>
        <ol className="mt-4 space-y-3 text-sm">
          {(a.history ?? []).map((h, i) => (
            <li key={i} className="rounded-lg border border-border bg-surface p-4">
              <p className="font-medium text-foreground">
                {formatDateFr(h.date)} · {h.label}
              </p>
              <p className="text-muted-foreground">{h.summary}</p>
              {h.reason && <p className="mt-1 text-foreground">Motif : {h.reason}</p>}
            </li>
          ))}
        </ol>
      </section>

      <a
        href={`/api/v1/arbitrage/verification/${a.attestationNumber}/synthese`}
        className="focus-ring inline-flex items-center gap-2 rounded-md bg-cta px-5 py-2.5 text-sm font-semibold text-cta-foreground hover:bg-cta-hover"
      >
        <Download className="h-4 w-4" aria-hidden /> Télécharger la synthèse de la décision (PDF)
      </a>
    </article>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-medium text-foreground">{value}</dd>
    </div>
  );
}
