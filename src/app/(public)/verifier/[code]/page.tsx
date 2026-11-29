import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert, ShieldCheck, ShieldX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Container } from "@/components/ui/misc";
import { VerificationForm } from "@/components/dashboard/verification-form";
import { formatDate, OFFICIAL_STATUS_TONE, type PublicVerification } from "@/lib/dashboard";
import { serverApi, ServerApiNotFound } from "@/lib/server-api";
import { RegistryPublicFiche } from "@/components/ownership-registry/public-fiche";
import { ReferenceResult, loadReference } from "@/components/verification/reference-result";
import { isReferenceNumber } from "@/lib/reference-documents";

export const metadata: Metadata = {
  title: "Vérifier une attestation",
  robots: { index: false },
};

const HEADINGS = {
  VALID: "Document authentique et valide",
  EXPIRED: "Document authentique, validité expirée",
  REVOKED: "Document authentique, révoqué",
} as const;

/**
 * Resultat de la verification publique (QR code des documents officiels : `APP_URL/verifier/<code>`).
 * N'affiche que le titulaire, l'objet, la date de delivrance, la validite et le statut.
 */
export default async function VerifierResultPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  // Documents de reference (Note technique, Manifeste...) : numero GCL-NT-2026-01 plutot qu'un code d'attestation.
  if (isReferenceNumber(decodeURIComponent(code))) {
    const query = decodeURIComponent(code);
    return (
      <Container className="py-16">
        <h1 className="font-display text-display-md font-bold text-heading">Vérifier un document</h1>
        <div className="mt-8 max-w-2xl">
          <ReferenceResult query={query} result={await loadReference(query)} />
        </div>
      </Container>
    );
  }
  const clean = decodeURIComponent(code).replace(/[\s-]/g, "").toUpperCase();
  let result: PublicVerification | null = null;
  let failure: "not-found" | "error" | null = null;
  if (/^[A-Z0-9]{12}$/.test(clean)) {
    try {
      result = await serverApi<PublicVerification>(`/verification/${clean}`);
    } catch (error) {
      failure = error instanceof ServerApiNotFound ? "not-found" : "error";
    }
  } else {
    failure = "not-found";
  }
  const Icon = result?.status === "VALID" ? ShieldCheck : result?.status === "REVOKED" ? ShieldX : ShieldAlert;
  const tone =
    result?.status === "VALID" ? "bg-success/5" : result?.status === "REVOKED" ? "bg-danger/5" : "bg-warning/5";

  return (
    <Container className="py-16">
      <h1 className="font-display text-display-md font-bold text-heading">Vérifier une attestation</h1>
      <div className="mt-8 max-w-2xl">
        {result ? (
          <section className={`rounded-lg border p-6 ${tone}`} data-testid="verification-result" aria-labelledby="verification-heading">
            <div className="flex items-start gap-3">
              <Icon
                className={`mt-0.5 h-7 w-7 shrink-0 ${result.status === "VALID" ? "text-success" : result.status === "REVOKED" ? "text-danger" : "text-warning"}`}
                aria-hidden
              />
              <div className="min-w-0">
                <h2 id="verification-heading" className="font-display text-xl font-semibold text-foreground">
                  {HEADINGS[result.status]}
                </h2>
                <p className="mt-1 font-mono text-xs text-muted-foreground">Code : {result.code}</p>
              </div>
            </div>
            <dl className="mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[auto_1fr]">
              <dt className="text-muted-foreground">Titulaire</dt>
              <dd className="font-medium text-foreground [overflow-wrap:anywhere]" data-testid="verification-holder">
                {result.holder}
              </dd>
              <dt className="text-muted-foreground">Objet</dt>
              <dd className="text-foreground [overflow-wrap:anywhere]">
                <span className="font-medium">{result.title}</span>
                <span className="mt-0.5 block">{result.object}</span>
              </dd>
              <dt className="text-muted-foreground">Date de délivrance</dt>
              <dd className="text-foreground">{formatDate(result.issuedAt)}</dd>
              <dt className="text-muted-foreground">Validité</dt>
              <dd className="text-foreground">{result.validUntil ? `jusqu'au ${formatDate(result.validUntil)}` : "sans limite de durée"}</dd>
              <dt className="text-muted-foreground">Statut</dt>
              <dd>
                <Badge tone={OFFICIAL_STATUS_TONE[result.status]} data-testid="verification-status">
                  {result.statusLabel}
                </Badge>
              </dd>
            </dl>
          </section>
        ) : (
          <section className="rounded-lg bg-danger/5 p-6" data-testid="verification-not-found">
            <div className="flex items-start gap-3">
              <ShieldX className="mt-0.5 h-7 w-7 shrink-0 text-danger" aria-hidden />
              <div className="min-w-0">
                <h2 className="font-display text-xl font-semibold text-foreground">
                  {failure === "error" ? "Vérification momentanément indisponible" : "Aucun document ne correspond à ce code"}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {failure === "error"
                    ? "Réessayez dans quelques instants."
                    : "Vérifiez la saisie du code. Un document non reconnu par la plateforme ne doit pas être considéré comme authentique."}
                </p>
              </div>
            </div>
          </section>
        )}
        {/* Attestation GCL : fiche publique du Registre GCL de la propriete reelle (Art. 20), sans aucun nom ni piece. */}
        {result && result.title === "Attestation GCL" && <RegistryPublicFiche code={clean} />}
        <div className="mt-8">
          <h2 className="text-sm font-semibold text-foreground">Vérifier un autre document</h2>
          <div className="mt-3">
            <VerificationForm />
          </div>
          <p className="mt-6 text-xs text-muted-foreground">
            Pour toute question : <Link href="/contact" className="font-medium text-primary-700 hover:underline">contactez le Programme</Link>.
          </p>
        </div>
      </div>
    </Container>
  );
}
