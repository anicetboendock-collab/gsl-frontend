import type { Metadata } from "next";
import { Container } from "@/components/ui/misc";
import { FicheDocument } from "@/components/documentaire/fiche-document";
import { parseDocumentSegments } from "@/lib/documentaire";

export const metadata: Metadata = {
  title: "Document",
  robots: { index: false },
};

/**
 * Adresses stables du module Documents (note GCL-SITE-2026-11-DOC, chapitre 7.1) : /documents/{reference} (fiche et
 * version en vigueur) et /documents/{reference}/v/{version} (une version précise, droits vérifiés). Le contenu dépend de
 * la session : la fiche est lue côté navigateur, et l'API ne renvoie rien d'un document non autorisé.
 */
export default async function DocumentPage({ params }: { params: Promise<{ reference: string[] }> }) {
  const { reference: segments } = await params;
  const { reference, version } = parseDocumentSegments(segments);
  return (
    <Container className="max-w-4xl py-12">
      <FicheDocument reference={reference} version={version} />
    </Container>
  );
}
