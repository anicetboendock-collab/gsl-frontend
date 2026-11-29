import { PDFDocument, StandardFonts } from "pdf-lib";

/**
 * Genere un PDF valide minimal en memoire pour les tests d'upload de
 * documents (le pipeline de validation cote serveur rejette les faux PDF /
 * fichiers corrompus, donc un buffer arbitraire ne suffit pas).
 */
export async function makeValidPdf(label = "Document de test"): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([200, 200]);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  page.drawText(label, { x: 20, y: 100, size: 14, font });
  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

export function uniqueEmail(prefix = "test"): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.cd`;
}

export const TEST_PASSWORD = "MotDePasse!2026#Test";
