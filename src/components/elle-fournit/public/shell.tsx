import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import {
  EF_HTML_LANG,
  EF_LANGS,
  EF_PATHS,
  type EfLang,
  type EfPage,
} from "@/lib/elle-fournit-public";
import { ElleFournitCanalRecorder } from "./canal-recorder";
import { EF_TEXTS } from "./texts";

/**
 * Cadre commun des pages publiques Elle Fournit : contenu dans un conteneur `lang` (convention des pages anglaises du
 * site, l'en-tête et le pied de page restant en français), sélecteur FR / EN / 中文 vers la même page dans l'autre langue,
 * onglets de la rubrique (Elle Fournit, Devenir partenaire, Acheteurs, Indice Genre) et enregistrement du ?canal=.
 */
// Polices système pour le chinois (Public Sans et Lora ne couvrent que l'alphabet latin, aucune police chargée en plus).
const ZH_FONTS =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", "Noto Sans CJK SC", "Source Han Sans SC", sans-serif';

const LANG_ITEMS: { code: EfLang; label: string }[] = [
  { code: "fr", label: "FR" },
  { code: "en", label: "EN" },
  { code: "zh", label: "中文" },
];

export function ElleFournitShell({
  lang,
  page,
  children,
}: {
  lang: EfLang;
  page: EfPage;
  children: ReactNode;
}) {
  const t = EF_TEXTS[lang];
  return (
    <div
      lang={EF_HTML_LANG[lang]}
      style={lang === "zh" ? { fontFamily: ZH_FONTS } : undefined}
      data-ef-lang={lang}
    >
      <ElleFournitCanalRecorder page={page} />
      <div className="border-b border-border bg-background">
        <div className="container flex flex-wrap items-center justify-between gap-3 py-3">
          <nav aria-label={t.tabsLabel} className="min-w-0">
            <ul className="flex flex-wrap gap-1 text-sm font-medium">
              {(Object.keys(EF_PATHS[lang]) as EfPage[]).map((key) => (
                <li key={key}>
                  <Link
                    href={EF_PATHS[lang][key]}
                    aria-current={key === page ? "page" : undefined}
                    className={cn(
                      "focus-ring flex min-h-10 items-center rounded-md px-3",
                      key === page
                        ? "bg-primary/10 font-semibold text-primary"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t.tabs[key]}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label={t.switchLabel}>
            <ul
              className="inline-flex rounded-md border border-border bg-surface p-1 text-sm font-semibold"
              data-testid="ef-lang-switch"
            >
              {EF_LANGS.map((code) => {
                const item = LANG_ITEMS.find((i) => i.code === code)!;
                return (
                  <li key={code}>
                    <Link
                      href={EF_PATHS[code][page]}
                      hrefLang={EF_HTML_LANG[code]}
                      lang={EF_HTML_LANG[code]}
                      aria-current={code === lang ? "page" : undefined}
                      className={
                        code === lang
                          ? "focus-ring flex min-h-9 items-center rounded bg-ink px-3 text-ink-foreground"
                          : "focus-ring flex min-h-9 items-center rounded px-3 text-muted-foreground hover:text-foreground"
                      }
                    >
                      <span aria-hidden>{item.label}</span>
                      <span className="sr-only">{EF_TEXTS[code].langName}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </div>
      {children}
    </div>
  );
}
