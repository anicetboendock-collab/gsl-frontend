"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { Download, FileText } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  DOCUMENT_TABS,
  formatFileSize,
  type DocumentTab,
  type GuichetDocument,
  type GuichetLang,
} from "@/lib/guichet-brevets";

/**
 * Bloc « Documents » du Guichet Brevets (note GCL-SITE-2026-11-RIT, chapitre 2.1) : onglets Français, English, العربية,
 * 中文 selon le motif ARIA « tabs » (flèches gauche et droite, Début, Fin ; un seul onglet dans l'ordre de tabulation).
 * Chaque document : intitulé, référence, nombre de pages, taille, date de mise à jour (chapitre 2.4) et lien de
 * téléchargement qui garde le nom d'origine du fichier.
 */
const TEXT = {
  fr: { tabs: "Documents par langue", download: "Télécharger", pages: "p.", updated: "Mise à jour", reference: "Référence" },
  en: { tabs: "Documents by language", download: "Download", pages: "pp.", updated: "Updated", reference: "Reference" },
} as const;

export function DocumentRow({ doc, lang }: { doc: GuichetDocument; lang: GuichetLang }) {
  const t = TEXT[lang];
  return (
    <li className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between" data-doc={doc.key}>
      <div className="flex min-w-0 gap-3">
        <FileText aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="font-semibold text-heading">{doc.title}</p>
          {doc.nativeTitle && (
            <p lang={doc.nativeTitle.lang} dir={doc.nativeTitle.dir} className="mt-1 text-base text-foreground">
              {doc.nativeTitle.text}
            </p>
          )}
          <p className="mt-1 text-sm text-muted-foreground">
            {[doc.reference && `${t.reference} ${doc.reference}`, `PDF · ${doc.pages} ${t.pages}`, formatFileSize(doc.files[0]?.size ?? 0, lang)]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="text-sm text-muted-foreground">
            {t.updated} : {lang === "fr" ? doc.updated : "November 2026"}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {doc.files.map((f) => (
          <a
            key={f.file}
            href={f.href}
            download={f.file}
            className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-foreground/25 px-4 py-2 text-sm font-semibold text-foreground hover:border-foreground/60"
          >
            <Download aria-hidden className="h-4 w-4" />
            {t.download}
            <span className="sr-only"> : {doc.title} ({f.format})</span>
          </a>
        ))}
      </div>
    </li>
  );
}

export function GuichetDocumentTabs({
  lang,
  documents,
}: {
  lang: GuichetLang;
  documents: Record<DocumentTab, GuichetDocument[]>;
}) {
  const [active, setActive] = useState<DocumentTab>(lang);
  const baseId = useId();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = DOCUMENT_TABS.length - 1;
    const target =
      event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (target === null) return;
    const tab = DOCUMENT_TABS[target];
    if (!tab) return;
    event.preventDefault();
    setActive(tab.id);
    refs.current[tab.id]?.focus();
  }

  return (
    <div data-testid="guichet-documents">
      <div role="tablist" aria-label={TEXT[lang].tabs} className="inline-flex flex-wrap gap-1 rounded-lg border border-border bg-surface p-1">
        {DOCUMENT_TABS.map((tab, index) => {
          const selected = tab.id === active;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                refs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              lang={tab.lang}
              dir={tab.dir}
              onClick={() => setActive(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                "focus-ring min-h-10 rounded-md px-4 text-sm font-semibold",
                selected ? "bg-ink text-ink-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {DOCUMENT_TABS.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${baseId}-panel-${tab.id}`}
          aria-labelledby={`${baseId}-tab-${tab.id}`}
          hidden={tab.id !== active}
          tabIndex={0}
          className="mt-6 focus-visible:outline-none"
        >
          <ul className="space-y-4">
            {documents[tab.id].map((doc) => (
              <DocumentRow key={doc.key} doc={doc} lang={lang} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
