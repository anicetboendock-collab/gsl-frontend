"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Info, RotateCcw, Sparkles, X } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import type { DashboardSpace, PresentationMessage, WelcomeData } from "@/lib/dashboard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { LoadError } from "@/components/admin-programme/kit";

export function useWelcome(space: DashboardSpace) {
  return useQuery({
    queryKey: ["tableau-de-bord", space, "accueil"],
    queryFn: async () => (await apiClient.get<WelcomeData>(`/tableau-de-bord/${space}/accueil`)).data!,
    retry: false,
  });
}

type Mode = "full" | "about" | "short";

/** Message de presentation du profil (dossier v3.1) : ce qu'est le Programme et ce que contient l'espace. */
function PresentationBlock({ p, titleId }: { p: PresentationMessage; titleId?: string }) {
  return (
    <div data-testid="welcome-presentation">
      <p className="text-xs font-semibold uppercase tracking-wide text-kicker">{p.heading}</p>
      <h2 id={titleId} className="mt-1 min-w-0 font-display text-xl font-bold text-foreground [overflow-wrap:anywhere]">
        {p.title}
      </h2>
      <div className="mt-4 space-y-3 text-sm leading-relaxed text-foreground">
        {p.paragraphs.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </div>
      <p className="mt-4 text-sm font-semibold text-foreground">{p.itemsIntro}</p>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-foreground marker:text-[var(--dash-soft-fg)]">
        {p.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="mt-4 font-display text-base font-semibold text-heading">{p.closing}</p>
      <p className="mt-1 text-sm text-muted-foreground">{p.signature}</p>
    </div>
  );
}

/**
 * Encadre d'accueil d'un tableau de bord (dossier des contenus, Partie C). A la premiere connexion :
 * le message de presentation du profil (v3.1), puis, au-dessous, le message de bienvenue et ses
 * premieres actions (affiches une seule fois, etat conserve par le serveur). Ensuite : le message
 * court « Bon retour, … » avec l'action attendue, et les liens « Revoir le message de bienvenue »
 * et « À propos de mon espace » (presentation, accessible a tout moment). Les espaces sans message
 * de bienvenue (partenaires, institutions) n'affichent que la presentation et son lien.
 */
export function WelcomePanel({ space }: { space: DashboardSpace }) {
  const query = useWelcome(space);
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode | null>(null);
  const marked = useRef(false);
  const titleId = useId();

  const data = query.data;
  const current: Mode = mode ?? (data?.firstLogin ? "full" : "short");

  // Le message de premiere connexion n'est affiche qu'une fois : il est marque comme vu des son affichage.
  useEffect(() => {
    if (!data?.firstLogin || marked.current) return;
    marked.current = true;
    // Le message reste ouvert pendant cette visite, meme une fois marque comme vu cote serveur.
    setMode((value) => value ?? "full");
    void apiClient
      .post<WelcomeData>(`/tableau-de-bord/${space}/accueil/vu`)
      .then((res) => {
        if (res.data) queryClient.setQueryData(["tableau-de-bord", space, "accueil"], res.data);
      })
      .catch(() => {
        marked.current = false;
      });
  }, [data?.firstLogin, space, queryClient]);

  if (query.isLoading) return <Skeleton className="h-24 w-full" />;
  if (query.isError && !data) return <LoadError error={query.error} onRetry={() => void query.refetch()} />;
  if (!data) return null;
  const { presentation, welcome: w, short } = data;

  if (current === "full" || current === "about") {
    const showWelcome = current === "full" && w;
    return (
      <Card
        className="dash-card-accent relative overflow-hidden border-[var(--dash-soft-border)] bg-[var(--dash-soft)]/50"
        data-testid={current === "full" ? "welcome-first" : "welcome-about"}
      >
        <div
          aria-hidden
          className="motif-lattice pointer-events-none absolute right-0 top-0 h-44 w-44 text-[var(--dash-card-accent)]/[0.06] [mask-image:radial-gradient(circle_at_top_right,#000_0%,transparent_72%)]"
        />
        <CardContent className="relative p-5 sm:p-6">
          <section aria-labelledby={titleId}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--dash-soft-border)] bg-[var(--dash-soft)] text-[var(--dash-soft-fg)]">
                  <Sparkles className="h-5 w-5" aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  {presentation ? (
                    <PresentationBlock p={presentation} titleId={titleId} />
                  ) : (
                    w && (
                      <h2 id={titleId} className="min-w-0 font-display text-xl font-bold text-foreground [overflow-wrap:anywhere]">
                        {w.title}
                      </h2>
                    )
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMode("short")}
                className="focus-ring shrink-0 rounded-lg p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                aria-label={current === "full" ? "Fermer le message de bienvenue" : "Fermer la présentation de mon espace"}
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            {showWelcome && (
              <div className={presentation ? "mt-6 border-t border-border pt-5" : ""} data-testid="welcome-actions">
                {presentation && (
                  <h3 className="font-display text-lg font-bold text-foreground [overflow-wrap:anywhere]">{w.title}</h3>
                )}
                <div className="mt-4 space-y-3 text-sm leading-relaxed text-foreground">
                  {w.paragraphs.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                </div>
                <p className="mt-4 text-sm font-semibold text-foreground">{w.stepsIntro}</p>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-foreground marker:font-semibold marker:text-[var(--dash-soft-fg)]">
                  {w.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                <p className="mt-4 font-display text-base font-semibold text-heading">{w.closing}</p>
                {w.buttons.length > 0 && (
                  <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    {w.buttons.map((b, i) => (
                      <Link key={b.label} href={b.href} className="w-full sm:w-auto">
                        <Button variant={i === 0 ? "primary" : "outline"} className="w-full sm:w-auto">
                          {b.label}
                        </Button>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </CardContent>
      </Card>
    );
  }

  const links = (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
      {w && (
        <button
          type="button"
          onClick={() => setMode("full")}
          className="focus-ring inline-flex items-center gap-1.5 rounded text-xs font-medium text-[var(--dash-soft-fg)] hover:underline"
          data-testid="welcome-replay"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
          Revoir le message de bienvenue
        </button>
      )}
      {presentation && (
        <button
          type="button"
          onClick={() => setMode("about")}
          className="focus-ring inline-flex items-center gap-1.5 rounded text-xs font-medium text-[var(--dash-soft-fg)] hover:underline"
          data-testid="welcome-about-link"
        >
          <Info className="h-3.5 w-3.5" aria-hidden />
          À propos de mon espace
        </button>
      )}
    </div>
  );

  if (!short) {
    // Partenaires et institutions : aucun message des connexions suivantes n'est prevu par le dossier.
    if (!presentation) return null;
    return (
      <Card className="border-l-4 border-l-[var(--dash-card-accent)]" data-testid="welcome-short">
        <CardContent className="p-4 sm:px-5">
          <p className="text-sm font-medium text-foreground">{presentation.heading}</p>
          {links}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-l-4 border-l-[var(--dash-card-accent)]" data-testid="welcome-short">
      <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm leading-relaxed text-foreground" data-testid="welcome-short-text">
            {short.text}
          </p>
          {links}
        </div>
        <Link href={short.link.href} className="w-full shrink-0 sm:w-auto">
          <Button variant="outline" className="w-full sm:w-auto">
            {short.link.label}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}

export default WelcomePanel;
