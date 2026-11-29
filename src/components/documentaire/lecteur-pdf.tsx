"use client";

import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Spinner } from "@/components/ui/misc";

/**
 * Lecture à l'écran d'une version (note GCL-SITE-2026-11-DOC, chapitres 3.1 et 8) : le PDF filigrané est lu en mémoire
 * puis affiché par une adresse `blob:` locale, sans lien vers l'API dans la page, sans barre d'outils (navigateurs à
 * moteur PDFium) et masqué à l'impression. Pour le strictement confidentiel, la copie servie porte le nom du lecteur en
 * diagonale et des droits qui interdisent l'impression et la copie.
 */
export function LecteurPdf({ path, titre, strict }: { path: string; titre: string; strict: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let objet: string | null = null;
    let actif = true;
    apiClient
      .getBlob(path)
      .then(({ blob }) => {
        if (!actif) return;
        objet = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
        setUrl(objet);
      })
      .catch((error) => actif && setErreur(errorMessage(error)));
    return () => {
      actif = false;
      if (objet) URL.revokeObjectURL(objet);
    };
  }, [path]);

  if (erreur) {
    return (
      <p role="alert" className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {erreur}
      </p>
    );
  }
  if (!url) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground" aria-live="polite">
        <Spinner /> Préparation de la copie filigranée…
      </div>
    );
  }
  return (
    <div className="gd-lecteur space-y-2 print:hidden" onContextMenu={strict ? (e) => e.preventDefault() : undefined}>
      {strict && (
        <p className="text-xs text-muted-foreground">
          Document strictement confidentiel : consultation à l&apos;écran seulement, sans téléchargement ni impression. Votre nom, la date et
          l&apos;heure figurent sur chaque page ; cette ouverture est inscrite au journal.
        </p>
      )}
      <iframe
        title={`Lecture : ${titre}`}
        src={`${url}#toolbar=0&navpanes=0`}
        className="h-[75vh] min-h-[420px] w-full rounded-lg border border-border bg-white"
        data-testid="gd-lecteur"
      />
    </div>
  );
}
