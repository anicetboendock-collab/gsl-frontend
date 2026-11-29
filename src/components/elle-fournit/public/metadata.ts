import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import {
  EF_OG_LOCALE,
  EF_PATHS,
  efLanguages,
  type EfLang,
  type EfPage,
} from "@/lib/elle-fournit-public";
import { EF_TEXTS } from "./texts";

/** Métadonnées d'une page Elle Fournit : titre, description, adresse canonique et alternatives hreflang (fr, en, zh-Hans). */
export function elleFournitMetadata(lang: EfLang, page: EfPage): Metadata {
  const meta = EF_TEXTS[lang].meta[page];
  return pageMetadata({
    title: meta.title,
    description: meta.description,
    path: EF_PATHS[lang][page],
    locale: EF_OG_LOCALE[lang],
    languages: efLanguages(page),
  });
}
