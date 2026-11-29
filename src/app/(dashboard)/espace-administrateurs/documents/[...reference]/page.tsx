"use client";

import { use } from "react";
import Link from "next/link";
import { FicheDocument } from "@/components/documentaire/fiche-document";
import { parseDocumentSegments } from "@/lib/documentaire";

/** Fiche d'un document dans l'espace des administrateurs (lecture à l'écran, filigranes ajoutés par l'API). */
export default function DocumentAdministrateursPage({ params }: { params: Promise<{ reference: string[] }> }) {
  const { reference, version } = parseDocumentSegments(use(params).reference);
  return (
    <div className="min-w-0 space-y-4">
      <Link href="/espace-administrateurs" className="text-sm text-primary underline">
        Retour aux documents du Conseil
      </Link>
      <FicheDocument reference={reference} version={version} basePath="/espace-administrateurs/documents" />
    </div>
  );
}
