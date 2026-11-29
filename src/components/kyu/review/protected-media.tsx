"use client";

import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Loader2, Minus, Plus, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { apiClient, ApiClientError } from "@/lib/api-client";

/**
 * Affichage des pieces aux agents (KYU-SEC-07) : les images et pages PDF
 * arrivent deja filigranees du serveur (nom de l'agent + horodatage) ; elles
 * sont lues en memoire et affichees en `blob:`, sans lien de telechargement,
 * menu contextuel ni glisser-deposer. La video recoit ici un filigrane superpose.
 * Une capture d'ecran reste possible : le filigrane l'attribue a l'agent.
 */

const block = (e: MouseEvent | React.DragEvent) => e.preventDefault();

function useBlobUrl(path: string | null) {
  const [state, setState] = useState<{ url: string | null; pageCount: number | null; error: string | null }>({ url: null, pageCount: null, error: null });
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    setState({ url: null, pageCount: null, error: null });
    apiClient
      .getBlob(path)
      .then(({ blob, headers }) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        const pc = headers.get("X-Page-Count");
        setState({ url: objectUrl, pageCount: pc ? Number(pc) : null, error: null });
      })
      .catch((e) => {
        if (!cancelled)
          setState({
            url: null,
            pageCount: null,
            error:
              e instanceof ApiClientError && e.code === "KYU_PDF_RENDER_UNAVAILABLE"
                ? "Rendu PDF indisponible sur le serveur (poppler-utils)."
                : e instanceof ApiClientError
                  ? e.message
                  : "Pièce indisponible.",
          });
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);
  return state;
}

function Protected({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("select-none", className)} onContextMenu={block} onDragStart={block} data-protected>
      {children}
    </div>
  );
}

/** Image filigranee par le serveur, avec zoom (REV-04) et pagination des PDF. */
export function ProtectedImage({
  dossierId,
  pieceId,
  alt,
  isPdf,
  className,
}: {
  dossierId: string;
  pieceId: string;
  alt: string;
  isPdf?: boolean;
  className?: string;
}) {
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const path = `/kyu/revue/dossiers/${dossierId}/pieces/${pieceId}/contenu${isPdf ? `?page=${page}` : ""}`;
  const { url, pageCount, error } = useBlobUrl(path);

  return (
    <Protected className={cn("min-w-0 space-y-2", className)}>
      <div className="flex flex-wrap items-center gap-1">
        <Button type="button" size="sm" variant="outline" aria-label="Réduire" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.5))}>
          <Minus className="h-3.5 w-3.5" />
        </Button>
        <span className="w-12 text-center text-xs text-muted-foreground">{Math.round(zoom * 100)} %</span>
        <Button type="button" size="sm" variant="outline" aria-label="Agrandir" disabled={zoom >= 4} onClick={() => setZoom((z) => Math.min(4, z + 0.5))}>
          <Plus className="h-3.5 w-3.5" />
        </Button>
        <Button type="button" size="sm" variant="ghost" aria-label="Plein écran" onClick={() => setExpanded((x) => !x)}>
          <Maximize2 className="h-3.5 w-3.5" />
        </Button>
        {isPdf && pageCount && pageCount > 1 && (
          <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
            <Button type="button" size="sm" variant="ghost" aria-label="Page précédente" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            Page {page} / {pageCount}
            <Button type="button" size="sm" variant="ghost" aria-label="Page suivante" disabled={page >= pageCount} onClick={() => setPage((p) => p + 1)}>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </span>
        )}
      </div>
      <div
        className={cn(
          "overflow-auto rounded-lg border border-border bg-surface-muted",
          expanded ? "fixed inset-4 z-50 bg-foreground/95 p-2" : "max-h-[28rem]",
        )}
        onClick={() => expanded && setExpanded(false)}
      >
        {error ? (
          <p className="p-4 text-sm text-danger">{error}</p>
        ) : !url ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt={alt}
            draggable={false}
            onContextMenu={block}
            className="pointer-events-none mx-auto block h-auto max-w-none origin-top-left"
            style={{ width: `${zoom * 100}%` }}
            data-testid="protected-image"
          />
        )}
      </div>
    </Protected>
  );
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

/** Video de presence avec filigrane superpose (nom de l'agent + heure UTC courante). */
export function ProtectedVideo({ dossierId, pieceId, agentName }: { dossierId: string; pieceId: string; agentName: string }) {
  const { url, error } = useBlobUrl(`/kyu/revue/dossiers/${dossierId}/pieces/${pieceId}/contenu`);
  const now = useClock();
  const stamp = `${agentName} · ${now.toISOString().slice(0, 19).replace("T", " ")} UTC`;

  return (
    <Protected className="relative min-w-0 overflow-hidden rounded-lg bg-foreground">
      {error ? (
        <p className="p-4 text-sm text-white">{error}</p>
      ) : !url ? (
        <div className="flex aspect-video items-center justify-center text-white">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : (
        <video
          src={url}
          controls
          playsInline
          muted
          loop
          controlsList="nodownload noremoteplayback noplaybackrate"
          disablePictureInPicture
          onContextMenu={block}
          className="block aspect-video w-full"
          data-testid="protected-video"
        />
      )}
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-around overflow-hidden" aria-hidden data-testid="video-watermark">
        {[0, 1, 2].map((i) => (
          <p key={i} className="-rotate-12 whitespace-nowrap text-center text-sm font-semibold text-white/35 [text-shadow:0_0_2px_rgba(0,0,0,0.6)]">
            {stamp}
          </p>
        ))}
      </div>
    </Protected>
  );
}
