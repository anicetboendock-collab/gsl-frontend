"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Download, ExternalLink, FileClock, FileText, Files, LayoutDashboard, Mail, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ResourceAccessKind } from "@/lib/public-downloads";

/**
 * Bibliothèque de la fiche B21 « Ressources à télécharger » (dossier complet développeur v7.5), présentée
 * en médiathèque : champ de recherche (titre, référence, résumé), filtres par rubrique (boutons
 * `aria-pressed`, rubrique choisie reflétée dans l'ancre de l'adresse : /ressources#etudiants-chercheurs),
 * puis une grille de fiches par rubrique. Chaque fiche (article) donne l'aperçu ou l'icône du type, le titre,
 * la référence, le résumé, « Pour qui », « Accès », format, taille, date et le bouton de téléchargement direct
 * (attribut `download` avec le nom d'origine du fichier). Les documents pas encore publiés restent grisés
 * (« À paraître »).
 */
export interface ResourceLink {
  href: string;
  label: string;
  /** Version, format et taille d'un fichier d'une fiche à plusieurs fichiers (« PNG · 629 Ko »). */
  meta?: string;
  /** Nom du fichier téléchargé (attribut `download`) ; absent pour une page ou un formulaire. */
  download?: string;
  lang?: string;
}

export interface ResourceCardData {
  id: string;
  title: string;
  subtitle?: string;
  reference?: string;
  summary?: string;
  audience: string;
  access: ResourceAccessKind;
  /** Libellé « Accès » de la fiche, s'il précise le badge. */
  accessNote?: string;
  version?: string;
  date?: string;
  /** « PDF », « PNG », « Word (DOCX) », « Page du site »… */
  format?: string;
  size?: string;
  /** Aperçu de la page 1 (/telechargements/apercus/*.webp). */
  preview?: string;
  /** Icône de repli si pas d'aperçu. */
  icon: "pdf" | "files" | "dashboard" | "page" | "request" | "pending";
  links: ResourceLink[];
  pending?: boolean;
}

export interface ResourceGroup {
  id: string;
  title: string;
  label: string;
  rows: ResourceCardData[];
}

const ALL = "toutes";
/** Fiches affichées d'emblée dans une rubrique ; chaque clic sur « Afficher plus » en ajoute autant. */
const PAGE_SIZE = 6;

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function searchText(row: ResourceCardData) {
  return normalize([row.title, row.subtitle, row.reference, row.summary].filter(Boolean).join(" "));
}

const ACCESS_CLASSES: Record<ResourceAccessKind, string> = {
  Libre: "border-primary-200 bg-primary-50 text-primary-700 dark:border-primary-300/40 dark:bg-primary-300/10 dark:text-primary-300",
  "Tableau de bord": "border-accent-300 bg-accent-100 text-accent-950 dark:border-accent-400/40 dark:bg-accent-400/10 dark:text-accent-200",
  "Sur demande": "border-foreground/25 bg-surface text-foreground",
  "À paraître": "border-dashed border-foreground/25 bg-transparent text-muted-foreground",
};

const ICONS = {
  pdf: FileText,
  files: Files,
  dashboard: LayoutDashboard,
  page: ExternalLink,
  request: Mail,
  pending: FileClock,
} as const;

function Cover({ row }: { row: ResourceCardData }) {
  const Icon = ICONS[row.icon];
  return (
    <div className="relative w-[4.5rem] shrink-0 sm:w-20">
      {row.preview ? (
        <Image
          src={row.preview}
          alt=""
          width={160}
          height={226}
          unoptimized
          loading="lazy"
          className="aspect-[1/1.414] w-full rounded-sm border border-border bg-white object-cover object-top"
        />
      ) : (
        <div
          aria-hidden
          className={cn(
            "flex aspect-[1/1.414] w-full items-center justify-center rounded-sm border",
            row.pending ? "border-dashed border-foreground/20 bg-muted/40 text-muted-foreground" : "border-border bg-primary-50 text-primary-700 dark:bg-primary-300/10 dark:text-primary-300",
          )}
        >
          <Icon className="h-7 w-7" strokeWidth={1.5} />
        </div>
      )}
      {row.format && !row.pending && /^(PDF|PNG|Word)/.test(row.format) && (
        <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-sm bg-primary px-1.5 py-0.5 text-[0.6875rem] font-bold text-primary-foreground">
          {row.format.split(" ")[0]}
        </span>
      )}
    </div>
  );
}

function ActionLink({ link, title, single }: { link: ResourceLink; title: string; single: boolean }) {
  const isDownload = Boolean(link.download);
  const className = cn(
    "focus-ring inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-semibold transition-colors",
    single && isDownload
      ? "bg-primary px-4 py-2 text-primary-foreground hover:bg-primary-700"
      : "border border-foreground/20 px-3.5 py-2 text-primary hover:border-primary hover:bg-primary/[0.05]",
  );
  const content = (
    <>
      {isDownload ? <Download aria-hidden className="h-4 w-4 shrink-0" /> : <ExternalLink aria-hidden className="h-4 w-4 shrink-0" />}
      <span className="min-w-0">
        {link.label}
        {single && <span className="sr-only"> : {title}</span>}
        {link.meta && <span className={cn("block text-xs font-normal", single && isDownload ? "text-primary-foreground/85" : "text-muted-foreground")}>{link.meta}</span>}
      </span>
    </>
  );
  if (isDownload) {
    return (
      <a href={link.href} download={link.download} className={className} lang={link.lang}>
        {content}
      </a>
    );
  }
  return (
    <Link href={link.href} className={className} lang={link.lang}>
      {content}
    </Link>
  );
}

function ResourceCard({ row }: { row: ResourceCardData }) {
  const headingId = useId();
  const meta = [row.version, row.date, row.format, row.size].filter(Boolean) as string[];
  return (
    <article
      aria-labelledby={headingId}
      data-resource={row.title}
      data-resource-id={row.id}
      data-pending={row.pending || undefined}
      tabIndex={-1}
      className={cn("focus-ring flex h-full flex-col rounded-lg border border-border p-5", row.pending ? "border-dashed bg-surface-muted/60" : "bg-surface")}
    >
      <div className="flex gap-4">
        <Cover row={row} />
        <div className="min-w-0 flex-1">
          <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold", ACCESS_CLASSES[row.access])}>
            {row.access}
          </span>
          <h3 id={headingId} className={cn("mt-2 font-display text-lg font-bold leading-snug", row.pending ? "text-muted-foreground" : "text-heading")}>
            {row.title}
          </h3>
          {row.subtitle && <p className="mt-1 text-sm leading-snug text-foreground/80">{row.subtitle}</p>}
          {row.reference && <p className="mt-1.5 break-words font-mono text-xs text-muted-foreground">{row.reference}</p>}
        </div>
      </div>

      {row.summary && <p className="mt-5 text-[0.9375rem] leading-relaxed text-foreground/90">{row.summary}</p>}

      <dl className="mt-4 grid gap-1.5 text-sm">
        <div className="flex flex-wrap gap-x-1.5">
          <dt className="font-semibold text-foreground">Pour qui :</dt>
          <dd className="text-muted-foreground">{row.audience}</dd>
        </div>
        <div className="flex flex-wrap gap-x-1.5">
          <dt className="font-semibold text-foreground">Accès :</dt>
          <dd className="text-muted-foreground">{row.accessNote ?? row.access}</dd>
        </div>
      </dl>

      <div className="mt-auto pt-5">
        {meta.length > 0 && (
          <p className="mb-3 flex flex-wrap gap-x-3 border-t border-border pt-3 text-xs text-muted-foreground">
            {meta.map((item, index) => (
              <span key={`${index}-${item}`}>{item}</span>
            ))}
          </p>
        )}
        {!row.pending && row.links.length > 0 && (
          <div className={cn("gap-2", row.links.length > 2 ? "grid sm:grid-cols-2" : "flex flex-wrap")}>
            {row.links.map((link) => (
              <ActionLink key={link.href} link={link} title={row.title} single={row.links.length === 1} />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

export function ResourcesLibrary({ groups }: { groups: ResourceGroup[] }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string>(ALL);
  const [limits, setLimits] = useState<Record<string, number>>({});
  const pendingFocus = useRef<{ id: string; index: number } | null>(null);
  const inputId = useId();
  const needle = normalize(query.trim());
  const ids = useMemo(() => new Set(groups.map((g) => g.id)), [groups]);

  // Ancre de l'adresse → rubrique choisie (liens /ressources#etudiants-chercheurs du site, boutons Précédent).
  const syncFromHash = useCallback(
    (scroll: boolean) => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (!ids.has(hash)) return;
      setActive(hash);
      if (scroll) window.requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ block: "start" }));
    },
    [ids],
  );
  useEffect(() => {
    syncFromHash(true);
    const onHash = () => syncFromHash(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [syncFromHash]);

  // Après « Afficher plus », le focus passe à la première fiche ajoutée (sinon il se perdrait avec le bouton).
  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = null;
    document.getElementById(pending.id)?.querySelectorAll<HTMLElement>("article")[pending.index]?.focus();
  }, [limits]);

  const showMore = (id: string, current: number) => {
    pendingFocus.current = { id, index: current };
    setLimits((prev) => ({ ...prev, [id]: current + PAGE_SIZE }));
  };

  const choose = (id: string) => {
    setLimits({});
    setActive(id);
    const url = `${window.location.pathname}${window.location.search}${id === ALL ? "" : `#${id}`}`;
    window.history.replaceState(window.history.state, "", url);
  };

  const filtered = useMemo(
    () => groups.map((group) => ({ ...group, rows: needle ? group.rows.filter((row) => searchText(row).includes(needle)) : group.rows })),
    [groups, needle],
  );
  const visible = filtered.filter((group) => (active === ALL || group.id === active) && group.rows.length > 0);
  const total = filtered.reduce((sum, g) => sum + g.rows.length, 0);
  const shown = visible.reduce((sum, g) => sum + g.rows.length, 0);
  const limitOf = (id: string) => limits[id] ?? PAGE_SIZE;
  const displayed = visible.reduce((sum, g) => sum + Math.min(g.rows.length, limitOf(g.id)), 0);

  const chipClass = (pressed: boolean) =>
    cn(
      "focus-ring inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors",
      pressed ? "border-primary bg-primary text-primary-foreground" : "border-foreground/20 bg-surface text-foreground hover:border-primary hover:text-primary",
    );
  const countClass = (pressed: boolean) =>
    cn("rounded-full px-1.5 text-xs tabular-nums", pressed ? "bg-primary-foreground/20" : "bg-surface-muted text-muted-foreground");

  return (
    <div>
      <div className="rounded-lg border border-border bg-surface p-4 sm:p-6">
        <div id="recherche" className="scroll-mt-28">
          <label htmlFor={inputId} className="block text-sm font-semibold text-foreground">
            Rechercher un document
          </label>
          <div className="relative mt-2">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              id={inputId}
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setLimits({});
              }}
              placeholder="Titre, référence ou mot du résumé"
              aria-describedby={`${inputId}-aide`}
              className="focus-ring h-12 w-full rounded-md border border-border bg-background pl-9 pr-3 text-base"
            />
          </div>
          <p id={`${inputId}-aide`} className="mt-1.5 text-xs text-muted-foreground">
            Exemple : « TCO », « GCL-ISF-2026-01 », « bourse ».
          </p>
        </div>

        <div className="mt-5" role="group" aria-label="Filtrer par rubrique">
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
            <button type="button" aria-pressed={active === ALL} onClick={() => choose(ALL)} className={chipClass(active === ALL)}>
              Toutes les rubriques
              <span className={countClass(active === ALL)}>{total}</span>
            </button>
            {filtered.map((group) => {
              const pressed = active === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  aria-pressed={pressed}
                  aria-controls={pressed ? group.id : undefined}
                  data-category={group.id}
                  onClick={() => choose(group.id)}
                  className={chipClass(pressed)}
                >
                  {group.label}
                  <span className={countClass(pressed)}>{group.rows.length}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
        <p role="status" aria-live="polite">
          {shown === 0 ? "Aucun document ne correspond à votre recherche." : displayed < shown ? `${displayed} documents affichés sur ${shown}` : `${shown} document${shown > 1 ? "s" : ""}`}
        </p>
        {(needle || active !== ALL) && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              choose(ALL);
            }}
            className="focus-ring inline-flex min-h-11 items-center gap-1 rounded-md px-2 font-semibold text-primary underline underline-offset-4"
          >
            <X aria-hidden className="h-4 w-4" />
            Tout afficher
          </button>
        )}
      </div>

      <div className="mt-6 space-y-14">
        {visible.map((group) => {
          const limit = limitOf(group.id);
          const remaining = group.rows.length - limit;
          return (
          <section key={group.id} id={group.id} aria-labelledby={`${group.id}-titre`} className="scroll-mt-28">
            <h2 id={`${group.id}-titre`} className="border-b border-border pb-3 font-display text-display-sm font-bold text-foreground">
              {group.title}
            </h2>
            <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {group.rows.slice(0, limit).map((row) => (
                <ResourceCard key={row.id} row={row} />
              ))}
            </div>
            {remaining > 0 && (
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
                <button
                  type="button"
                  onClick={() => showMore(group.id, limit)}
                  className="focus-ring inline-flex min-h-11 items-center rounded-md border border-foreground/20 px-4 text-sm font-semibold text-primary transition-colors hover:border-primary hover:bg-primary/[0.05]"
                >
                  Afficher {Math.min(PAGE_SIZE, remaining)} document{Math.min(PAGE_SIZE, remaining) > 1 ? "s" : ""} de plus
                </button>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {limit} sur {group.rows.length}
                </p>
              </div>
            )}
          </section>
          );
        })}
      </div>
    </div>
  );
}

/** Bouton « Rechercher un document » de la fiche : remonte au champ de recherche. */
export function SearchResourcesButton() {
  return (
    <a
      href="#recherche"
      onClick={() => window.setTimeout(() => document.querySelector<HTMLInputElement>("#recherche input")?.focus(), 0)}
      className="focus-ring inline-flex min-h-11 items-center justify-center rounded-md bg-cta px-5 py-2.5 text-[0.9375rem] font-semibold text-cta-foreground transition-colors hover:bg-cta-hover"
    >
      Rechercher un document
    </a>
  );
}