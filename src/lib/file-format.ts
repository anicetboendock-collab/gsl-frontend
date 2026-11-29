/** Type de fichier en mots simples (« PDF », « Document Word »...) a partir du type MIME. */
const FILE_TYPE_LABELS: Record<string, string> = {
  "application/pdf": "PDF",
  "application/msword": "Document Word",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Document Word",
  "application/vnd.ms-excel": "Tableur Excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Tableur Excel",
  "application/vnd.ms-powerpoint": "Présentation PowerPoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "Présentation PowerPoint",
  "application/zip": "Archive ZIP",
  "text/plain": "Texte",
  "text/csv": "Tableau CSV",
  "image/png": "Image PNG",
  "image/jpeg": "Image JPEG",
  "image/webp": "Image WebP",
};

export function fileTypeLabel(mimeType: string | null | undefined): string {
  if (!mimeType) return "Fichier";
  return FILE_TYPE_LABELS[mimeType] ?? (mimeType.startsWith("image/") ? "Image" : "Fichier");
}

/** Taille lisible en francais : « 245 Ko », « 1,2 Mo ». */
export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return "";
  if (bytes < 1024) return `${bytes} octets`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024).toLocaleString("fr-FR")} Ko`;
  return `${(bytes / (1024 * 1024)).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}
