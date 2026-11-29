import { VALIDATED_DOCS } from "@/lib/public-downloads";

/**
 * Documents de référence de l'intégration du 6 novembre 2026 (le Manifeste), téléchargeables sans inscription depuis
 * /telechargements (nom de fichier d'origine, attribut `download`) et vérifiables par leur numéro sur
 * /verification?ref=<numéro> (QR code et code-barres imprimés sur leur dernière page).
 * Date reprise du document lui-même (« novembre 2026 »).
 */
export interface ReferenceDocumentInfo {
  reference: string;
  /** Libellé du bouton de téléchargement. */
  label: string;
  title: string;
  file: string;
  href: string;
  size: number;
  date: string;
  version: string;
}

function info(key: "manifeste" | "noteTechnique", label: string, title: string): ReferenceDocumentInfo {
  const doc = VALIDATED_DOCS[key];
  return {
    reference: doc.reference,
    label,
    title,
    file: doc.file,
    href: `/telechargements/${doc.file}`,
    size: doc.size,
    date: "novembre 2026",
    version: doc.version,
  };
}

// Note technique GCL-NT-2026-01 : réservée aux partenaires par la note GCL-SITE-2026-11-TRA, de nouveau téléchargeable
// sans connexion depuis le 23 novembre 2026 (lien « modèle économique » de la page À propos).
export const NOTE_TECHNIQUE = info(
  "noteTechnique",
  "Note technique : notre modèle économique et l'Indice de Valeur Partagée",
  "Note technique : cadre analytique, modèle d'évaluation et simulations de l'approche « Génération Contenu Local » (GCL)",
);

export const MANIFESTE = info(
  "manifeste",
  "Le Manifeste des Transformateurs et Pionniers Industriels du Congo",
  "Manifeste des Transformateurs et Pionniers Industriels du Congo",
);

/** Taille d'un fichier à la française (Ko ou Mo). */
export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
  return `${Math.round(bytes / 1024)} Ko`;
}

/** Page de vérification d'un document de référence (adresse imprimée sous le QR code). */
export function verificationHref(reference: string): string {
  return `/verification?ref=${encodeURIComponent(reference)}`;
}

/** Numéro saisi ou lu dans le QR code : casse, espaces et tirets typographiques indifférents (même règle que l'API). */
export function normalizeReference(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\s*-\s*/g, "-");
}

const REFERENCE_RE = /^GCL-[A-Z]{2,10}(?:-[A-Z]{2,10})*-\d{4}-\d{2,3}(?:-[A-Z])?$/;

/** Vrai pour un numéro de document de référence (GCL-NT-2026-01), faux pour un code d'attestation (XXXX-XXXX-XXXX). */
export function isReferenceNumber(value: string): boolean {
  return REFERENCE_RE.test(normalizeReference(value));
}

/** Réponse de GET /verification/reference/<numéro>. */
export interface ReferenceVerification {
  ref: string;
  title: string;
  version: string;
  date: string;
  status: "IN_FORCE" | "SUPERSEDED";
  statusLabel: string;
  downloadUrl: string;
  /** Vrai : fichier réservé aux partenaires validés (téléchargement après connexion, espace partenaire). */
  restricted: boolean;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  registeredAt: string;
  supersededBy: { ref: string; title: string; version: string } | null;
}
