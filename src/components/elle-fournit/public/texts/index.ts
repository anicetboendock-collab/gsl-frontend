import type { EfLang } from "@/lib/elle-fournit-public";
import { EN } from "./en";
import { FR } from "./fr";
import type { EfTexts } from "./types";
import { ZH } from "./zh";

export type { EfTexts } from "./types";

/** Textes par langue (le chinois est à faire relire par un locuteur natif : voir texts/zh.tsx). */
export const EF_TEXTS: Record<EfLang, EfTexts> = { fr: FR, en: EN, zh: ZH };
