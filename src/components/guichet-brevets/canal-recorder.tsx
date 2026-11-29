"use client";

import { useEffect } from "react";
import { apiClient } from "@/lib/api-client";
import { CANAL_PAGES, normalizeCanal, type CanalPageKey } from "@/lib/canal-public";

/**
 * Paramètre ?canal= des QR codes (note GCL-SITE-2026-11-RIT, chapitres 1.1 et 2.3) : l'adresse n'est ni redirigée ni
 * réécrite, la page répond avec ou sans paramètre. Le canal est compté une fois par session de navigation et par page
 * (compteur agrégé POST /canaux/visite, sans donnée personnelle). Rien n'est rendu.
 */
export function PageCanalRecorder({ page }: { page: CanalPageKey }) {
  useEffect(() => {
    const canal = normalizeCanal(new URLSearchParams(window.location.search).get("canal"));
    if (!canal) return;
    const key = `gcl_canal_vu:${canal}:${page}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // Stockage indisponible : la visite est comptée.
    }
    apiClient.post("/canaux/visite", { canal, page: CANAL_PAGES[page] }).catch(() => undefined);
  }, [page]);
  return null;
}
