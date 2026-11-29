import Link from "next/link";
import { Download, PenLine, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatFileSize, verificationHref, type ReferenceDocumentInfo } from "@/lib/reference-documents";

const BUTTON =
  "focus-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md px-5 py-2.5 text-center text-[0.9375rem] font-semibold transition-colors duration-200 sm:w-auto";

/**
 * Téléchargement direct d'un document de référence : un clic, sans inscription ni formulaire. Le fichier est servi
 * depuis /telechargements avec l'attribut `download` (nom de fichier d'origine conservé). Sous le bouton : taille,
 * numéro du document et date de mise à jour.
 */
export function ReferenceDownload({ doc, className }: { doc: ReferenceDocumentInfo; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <a href={doc.href} download={doc.file} className={cn(BUTTON, "bg-cta text-cta-foreground shadow-sm hover:bg-cta-hover")}>
        <Download aria-hidden className="h-4 w-4 shrink-0" />
        <span>{doc.label}</span>
      </a>
      <p className="mt-2 text-sm text-muted-foreground">
        PDF, {formatFileSize(doc.size)} · Document n° <span className="font-mono">{doc.reference}</span> · Mis à jour en {doc.date}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        <Link href={verificationHref(doc.reference)} className="inline-flex items-center gap-1 font-medium text-primary-700 hover:underline">
          <ShieldCheck aria-hidden className="h-3.5 w-3.5" />
          Vérifier l&apos;authenticité
        </Link>
      </p>
    </div>
  );
}

/** Bouton « Signer le Manifeste » (page /manifeste, formulaire de signature). */
export function SignManifestoLink({ className, href = "/manifeste#signer" }: { className?: string; href?: string }) {
  return (
    <Link
      href={href}
      className={cn(BUTTON, "border border-foreground/25 bg-transparent text-foreground hover:border-foreground/60 hover:bg-foreground/[0.04]", className)}
    >
      <PenLine aria-hidden className="h-4 w-4 shrink-0" />
      Signer le Manifeste
    </Link>
  );
}
