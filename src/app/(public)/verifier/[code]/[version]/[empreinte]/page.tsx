import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert, ShieldCheck, ShieldX } from "lucide-react";
import { Container } from "@/components/ui/misc";
import { serverApi } from "@/lib/server-api";
import { referencePath } from "@/lib/documentaire";

export const metadata: Metadata = {
  title: "Vérifier un document",
  robots: { index: false },
};

interface Verification {
  resultat: "EN_VIGUEUR" | "REMPLACE" | "ABROGE" | "PROJET" | "NON_RECONNU";
  message: string;
  reference?: string;
  version?: string;
  titre?: string | null;
  contact?: string;
  remplaceePar?: { version: string; dateAdoption: string | null };
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Vérification d'un PDF du module Documents par son QR code (note GCL-SITE-2026-11-DOC, chapitre 7.2) :
 * /verifier/{reference}/{version}/{code}, où {code} est formé des 10 premiers caractères de l'empreinte SHA-256. Réponse
 * publique, sans connexion et sans le contenu du document. Les adresses /verifier/{code} des attestations restent
 * servies par la page parente.
 */
export default async function VerifierDocumentPage({ params }: { params: Promise<{ code: string; version: string; empreinte: string }> }) {
  const { code, version, empreinte } = await params;
  const reference = decode(code);
  let result: Verification;
  try {
    result = await serverApi<Verification>(
      `/documentaire/verifier/${referencePath(reference)}/${encodeURIComponent(decode(version))}/${encodeURIComponent(decode(empreinte))}`,
    );
  } catch {
    result = {
      resultat: "NON_RECONNU",
      message: "Vérification momentanément indisponible : réessayez plus tard.",
    };
  }
  const authentique = result.resultat !== "NON_RECONNU";
  const Icon = result.resultat === "EN_VIGUEUR" ? ShieldCheck : authentique ? ShieldAlert : ShieldX;
  const tone = result.resultat === "EN_VIGUEUR" ? "bg-success/5 border-success/30" : authentique ? "bg-warning/5 border-warning/30" : "bg-danger/5 border-danger/30";

  return (
    <Container className="max-w-2xl py-16">
      <h1 className="font-display text-display-md font-bold text-heading">Vérifier un document</h1>
      <div className={`mt-8 rounded-2xl border p-6 ${tone}`} data-testid="gd-verification" data-resultat={result.resultat}>
        <div className="flex items-start gap-3">
          <Icon className="mt-1 h-6 w-6 shrink-0" aria-hidden />
          <div className="min-w-0 space-y-2">
            <p className="font-display text-lg font-semibold text-foreground">{result.message}</p>
            {result.reference && (
              <p className="font-mono text-sm text-muted-foreground [overflow-wrap:anywhere]">
                {result.reference} · version {result.version}
              </p>
            )}
            {result.titre && <p className="text-sm text-foreground">{result.titre}</p>}
            {result.resultat === "REMPLACE" && result.reference && (
              <p className="text-sm">
                <Link className="text-primary underline" href={`/documents/${referencePath(result.reference)}`}>
                  Voir la version en vigueur
                </Link>
              </p>
            )}
            {result.contact && (
              <p className="text-sm">
                <a className="text-primary underline" href={`mailto:${result.contact}`}>
                  {result.contact}
                </a>
              </p>
            )}
          </div>
        </div>
      </div>
    </Container>
  );
}
