import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";
import { Container } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { FingerprintForm } from "@/components/tco/verification";
import { serverApi, ServerApiNotFound } from "@/lib/server-api";
import { DOSSIER_STATUS_LABELS, type TcoPublicVerification } from "@/lib/tco";

export const metadata: Metadata = {
  title: "Vérification d'un rapport TCO",
  robots: { index: false },
};

function formatDateTime(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Kinshasa" });
}

/** Page ouverte par le QR code du rapport PDF : `APP_URL/tco/verification/<empreinte>`. */
export default async function TcoVerificationResultPage({ params }: { params: Promise<{ fingerprint: string }> }) {
  const { fingerprint } = await params;
  let result: TcoPublicVerification | null = null;
  let failure: "not-found" | "error" | null = null;
  if (/^[0-9a-fA-F]{64}$/.test(fingerprint)) {
    try {
      result = await serverApi<TcoPublicVerification>(`/tco/verification/${fingerprint}`);
    } catch (error) {
      failure = error instanceof ServerApiNotFound ? "not-found" : "error";
    }
  } else {
    failure = "not-found";
  }

  return (
    <Container className="py-16">
      <p className="text-xs font-semibold uppercase tracking-wide text-kicker">Calculateurs TCO · vérification</p>
      <h1 className="mt-2 font-display text-display-md font-bold text-heading">Vérification d&apos;un rapport</h1>
      <p className="mt-3 max-w-2xl break-all font-mono text-xs text-muted-foreground">Empreinte : {fingerprint}</p>

      <div className="mt-8 max-w-2xl">
        {result ? (
          <section
            className={`rounded-lg border p-6 ${result.signed ? "bg-success/5" : "bg-warning/5"}`}
            data-testid="tco-verification-result"
          >
            <div className="flex items-start gap-3">
              {result.signed ? (
                <ShieldCheck className="mt-0.5 h-7 w-7 shrink-0 text-success" aria-hidden />
              ) : (
                <ShieldAlert className="mt-0.5 h-7 w-7 shrink-0 text-warning" aria-hidden />
              )}
              <div className="min-w-0">
                <h2 className="font-display text-xl font-semibold text-foreground">
                  {result.signed ? "Version enregistrée et signée" : "Version enregistrée, non signée"}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {result.signed
                    ? "Cette empreinte correspond à une version figée et signée par son porteur sur la plateforme GCL."
                    : "Cette empreinte correspond à une version enregistrée sur la plateforme, mais qui n'a pas été signée ni soumise au Jury Spécial."}
                </p>
              </div>
            </div>
            <dl className="mt-6 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Outil</dt>
                <dd className="font-medium text-foreground">{result.toolLabel}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Onglet</dt>
                <dd className="font-medium text-foreground">{result.tabLabel}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Version</dt>
                <dd className="font-medium text-foreground">Version {result.version}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Statut du dossier</dt>
                <dd>
                  <Badge tone={DOSSIER_STATUS_LABELS[result.status].tone}>{DOSSIER_STATUS_LABELS[result.status].label}</Badge>
                </dd>
              </div>
              {result.signed && (
                <>
                  <div>
                    <dt className="text-xs text-muted-foreground">Signataire</dt>
                    <dd className="flex items-center gap-1.5 font-medium text-foreground" data-testid="tco-verification-signer">
                      <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
                      {result.signerName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Signée le</dt>
                    <dd className="font-medium text-foreground">{formatDateTime(result.signedAt)}</dd>
                  </div>
                </>
              )}
            </dl>
            <p className="mt-6 text-xs text-muted-foreground">
              La vérification ne révèle ni les hypothèses ni les résultats : seuls le porteur, le Jury Spécial et l&apos;encadrement y ont accès.
            </p>
          </section>
        ) : (
          <section className="rounded-lg bg-danger/5 p-6" data-testid="tco-verification-result">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-7 w-7 shrink-0 text-danger" aria-hidden />
              <div>
                <h2 className="font-display text-xl font-semibold text-foreground">
                  {failure === "error" ? "Vérification indisponible" : "Aucune version ne correspond"}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {failure === "error"
                    ? "Le service de vérification ne répond pas pour le moment. Réessayez dans quelques instants."
                    : "Cette empreinte ne correspond à aucune version enregistrée sur la plateforme : le document a pu être modifié, ou l'empreinte mal recopiée."}
                </p>
              </div>
            </div>
          </section>
        )}
        <div className="mt-10">
          <h2 className="text-sm font-semibold text-foreground">Vérifier une autre empreinte</h2>
          <div className="mt-3">
            <FingerprintForm />
          </div>
          <Link href="/tco/verification" className="mt-4 inline-block text-sm text-primary-700 hover:underline">
            À quoi sert cette vérification ?
          </Link>
        </div>
      </div>
    </Container>
  );
}
