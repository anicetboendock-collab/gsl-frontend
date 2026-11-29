import Link from "next/link";
import { Download, FileQuestion, ShieldAlert, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { serverApi, ServerApiNotFound } from "@/lib/server-api";
import { formatFileSize, normalizeReference, verificationHref, type ReferenceVerification } from "@/lib/reference-documents";

/** Charge la fiche d'un document de référence ; `null` : document inconnu ; `"error"` : service indisponible. */
export async function loadReference(raw: string): Promise<ReferenceVerification | null | "error"> {
  const ref = normalizeReference(raw);
  if (!ref || ref.length > 60) return null;
  try {
    return await serverApi<ReferenceVerification>(`/verification/reference/${encodeURIComponent(ref)}`);
  } catch (error) {
    return error instanceof ServerApiNotFound ? null : "error";
  }
}

/**
 * Résultat de la vérification d'un document de référence (QR code et code-barres de la Note technique, du
 * Manifeste...) : titre, version, date, statut, lien du fichier authentique et empreinte SHA-256 calculée sur ce
 * fichier par la plateforme.
 */
export function ReferenceResult({ query, result }: { query: string; result: ReferenceVerification | null | "error" }) {
  if (result === "error") {
    return (
      <section className="rounded-lg bg-warning/5 p-6" data-testid="reference-error">
        <h2 className="font-display text-xl font-semibold text-foreground">Vérification momentanément indisponible</h2>
        <p className="mt-1 text-sm text-muted-foreground">Réessayez dans quelques instants.</p>
      </section>
    );
  }
  if (result === null) {
    return (
      <section className="rounded-lg bg-danger/5 p-6" data-testid="reference-unknown" aria-labelledby="reference-heading">
        <div className="flex items-start gap-3">
          <FileQuestion className="mt-0.5 h-7 w-7 shrink-0 text-danger" aria-hidden />
          <div className="min-w-0">
            <h2 id="reference-heading" className="font-display text-xl font-semibold text-foreground">
              Document inconnu
            </h2>
            <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">
              Aucun document enregistré ne porte le numéro « {normalizeReference(query)} ». Vérifiez la saisie : un document non reconnu par la
              plateforme ne doit pas être considéré comme authentique.
            </p>
          </div>
        </div>
      </section>
    );
  }
  const inForce = result.status === "IN_FORCE";
  const Icon = inForce ? ShieldCheck : ShieldAlert;
  return (
    <section
      className={`rounded-lg border p-6 ${inForce ? "bg-success/5" : "bg-warning/5"}`}
      data-testid="reference-result"
      aria-labelledby="reference-heading"
    >
      <div className="flex items-start gap-3">
        <Icon className={`mt-0.5 h-7 w-7 shrink-0 ${inForce ? "text-success" : "text-warning"}`} aria-hidden />
        <div className="min-w-0">
          <h2 id="reference-heading" className="font-display text-xl font-semibold text-foreground">
            {inForce ? "Document authentique, en vigueur" : "Document authentique, remplacé par une nouvelle version"}
          </h2>
          <p className="mt-1 font-mono text-xs text-muted-foreground">Document n° {result.ref}</p>
        </div>
      </div>
      <dl className="mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="text-muted-foreground">Titre</dt>
        <dd className="font-medium text-foreground [overflow-wrap:anywhere]" data-testid="reference-title">
          {result.title}
        </dd>
        <dt className="text-muted-foreground">Version</dt>
        <dd className="text-foreground">{result.version}</dd>
        <dt className="text-muted-foreground">Date</dt>
        <dd className="text-foreground">{result.date}</dd>
        <dt className="text-muted-foreground">Statut</dt>
        <dd>
          <Badge tone={inForce ? "success" : "warning"} data-testid="reference-status">
            {result.statusLabel}
          </Badge>
          {result.supersededBy && (
            <span className="mt-1 block text-foreground">
              Version en vigueur :{" "}
              <Link href={verificationHref(result.supersededBy.ref)} className="font-medium text-primary-700 hover:underline">
                {result.supersededBy.ref}
              </Link>
            </span>
          )}
        </dd>
        <dt className="text-muted-foreground">Version authentique</dt>
        <dd className="min-w-0">
          {result.restricted ? (
            // Note GCL-SITE-2026-11-TRA : document réservé aux partenaires (montants du budget), aucun lien public.
            <span className="text-foreground [overflow-wrap:anywhere]" data-testid="reference-restricted">
              {result.fileName} : document réservé aux donateurs, partenaires et autorités, téléchargeable dans{" "}
              <Link
                href={`/connexion?next=${encodeURIComponent("/partenaire/documents-programme")}`}
                className="font-medium text-primary-700 hover:underline"
              >
                l&apos;espace partenaire
              </Link>
              , après connexion.
            </span>
          ) : (
            <a
              href={result.downloadUrl}
              download={result.fileName}
              className="focus-ring inline-flex items-center gap-1.5 font-medium text-primary-700 hover:underline [overflow-wrap:anywhere]"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden />
              {result.fileName}
            </a>
          )}
          <span className="block text-xs text-muted-foreground">PDF, {formatFileSize(result.sizeBytes)}</span>
        </dd>
        <dt className="text-muted-foreground">Empreinte SHA-256</dt>
        <dd className="min-w-0">
          <code className="block select-all break-all rounded bg-surface px-2 py-1 font-mono text-xs text-foreground" data-testid="reference-sha256">
            {result.sha256}
          </code>
        </dd>
      </dl>
      <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
        Pour vérifier un fichier reçu, calculez son empreinte SHA-256 et comparez-la à celle ci-dessus : elles doivent être identiques. Sous
        Windows : <code className="font-mono">certutil -hashfile fichier.pdf SHA256</code> ; sous macOS ou Linux :{" "}
        <code className="font-mono">shasum -a 256 fichier.pdf</code>. Seule la version affichée par cette page fait foi.
      </p>
    </section>
  );
}
