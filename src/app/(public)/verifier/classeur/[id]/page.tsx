import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, ShieldX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Container } from "@/components/ui/misc";
import { serverApi, ServerApiNotFound } from "@/lib/server-api";
import { formatDate } from "@/lib/dashboard";
import { ExemplairePrive } from "@/components/classeurs/exemplaire-prive";

export const metadata: Metadata = {
  title: "Vérifier un classeur du Programme",
  robots: { index: false },
};

interface Verification {
  authentique: boolean;
  identifiant: string;
  outil: string;
  version: string;
  type: "MODELE" | "TRAVAIL" | "RESULTAT";
  typeLibelle: string;
  delivreLe: string;
  statut: string;
  statutLibelle: string;
  revoqueLe: string | null;
  titulaireInitiales: string | null;
}

const ID_PATTERN = /^GCL-CLS-[A-Z0-9][A-Z0-9-]{1,40}-(\d{6}|MODELE)$/;
const NEGATIF = new Set(["REVOQUE", "NON_CONFORME", "RETIREE"]);

/**
 * Page ouverte par le QR code d'un classeur (specification GCL-CLS-2026-01-DEV, section 9). Le segment statique
 * « classeur » est prioritaire sur la route dynamique /verifier/[code] des attestations : aucun conflit.
 * Public : authenticite, outil, version, type, date de delivrance, statut et initiales du titulaire seulement (jamais le
 * nom complet, le contenu ni un montant). Titulaire, Incubateur et suivi connectes : depot, historique, rapports.
 */
export default async function VerifierClasseurPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const identifiant = decodeURIComponent(id).trim().toUpperCase();
  let result: Verification | null = null;
  let failure: "not-found" | "error" | null = null;
  if (ID_PATTERN.test(identifiant)) {
    try {
      result = await serverApi<Verification>(`/classeurs/verification/${encodeURIComponent(identifiant)}`);
    } catch (error) {
      failure = error instanceof ServerApiNotFound ? "not-found" : "error";
    }
  } else {
    failure = "not-found";
  }
  const negatif = result ? NEGATIF.has(result.statut) : false;

  return (
    <Container className="py-16">
      <h1 className="font-display text-display-md font-bold text-heading">Vérifier un classeur</h1>
      <div className="mt-8 max-w-3xl">
        {result ? (
          <section
            className={`rounded-lg border p-6 ${negatif ? "bg-danger/5" : "bg-success/5"}`}
            data-testid="classeur-verification"
            aria-labelledby="classeur-verification-titre"
          >
            <div className="flex items-start gap-3">
              {negatif ? (
                <ShieldX className="mt-0.5 h-7 w-7 shrink-0 text-danger" aria-hidden />
              ) : (
                <ShieldCheck className="mt-0.5 h-7 w-7 shrink-0 text-success" aria-hidden />
              )}
              <div className="min-w-0">
                <h2 id="classeur-verification-titre" className="font-display text-xl font-semibold text-foreground">
                  Exemplaire authentique
                </h2>
                <p className="mt-1 font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">{result.identifiant}</p>
              </div>
            </div>
            <dl className="mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[auto_1fr]">
              <dt className="text-muted-foreground">Outil</dt>
              <dd className="font-medium text-foreground [overflow-wrap:anywhere]">{result.outil}</dd>
              <dt className="text-muted-foreground">Version</dt>
              <dd className="text-foreground">{result.version}</dd>
              <dt className="text-muted-foreground">Type</dt>
              <dd className="text-foreground">{result.typeLibelle}</dd>
              <dt className="text-muted-foreground">{result.type === "MODELE" ? "Mis en ligne le" : "Délivré le"}</dt>
              <dd className="text-foreground">{formatDate(result.delivreLe)}</dd>
              {result.titulaireInitiales && (
                <>
                  <dt className="text-muted-foreground">Titulaire</dt>
                  <dd className="text-foreground">{result.titulaireInitiales}</dd>
                </>
              )}
              <dt className="text-muted-foreground">Statut</dt>
              <dd>
                <Badge tone={negatif ? "danger" : "success"} data-testid="classeur-statut">
                  {result.statutLibelle}
                </Badge>
              </dd>
            </dl>
            <p className="mt-5 text-xs text-muted-foreground">
              Seuls les résultats recalculés par la plateforme du Programme font foi. Un classeur dont le numéro ou les empreintes ne correspondent pas
              au registre de la plateforme n&apos;a aucune valeur pour le Programme.
            </p>
          </section>
        ) : (
          <section className="rounded-lg bg-danger/5 p-6" data-testid="classeur-verification-inconnu">
            <div className="flex items-start gap-3">
              <ShieldX className="mt-0.5 h-7 w-7 shrink-0 text-danger" aria-hidden />
              <div className="min-w-0">
                <h2 className="font-display text-xl font-semibold text-foreground">
                  {failure === "error" ? "Vérification momentanément indisponible" : "Aucun exemplaire ne porte ce numéro"}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {failure === "error"
                    ? "Réessayez dans quelques instants."
                    : "Vérifiez le numéro inscrit sur la feuille « Contrôle » du classeur. Un classeur inconnu du registre n'a aucune valeur pour le Programme."}
                </p>
              </div>
            </div>
          </section>
        )}
        {result && result.type !== "MODELE" && <ExemplairePrive identifiant={result.identifiant} />}
        <p className="mt-8 text-xs text-muted-foreground">
          Pour toute question :{" "}
          <Link href="/contact" className="font-medium text-primary-700 hover:underline">
            contactez le Programme
          </Link>
          .
        </p>
      </div>
    </Container>
  );
}
