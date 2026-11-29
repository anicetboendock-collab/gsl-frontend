"use client";

import { useEffect } from "react";
import { apiClient } from "@/lib/api-client";
import {
  EF_CANAL_PAGE,
  normalizeCanal,
  storeCanal,
  type EfPage,
} from "@/lib/elle-fournit-public";

/**
 * Paramètre ?canal= des adresses d'accès (note GCL-SITE-2026-11-EF, chapitre 1 ; QR code de l'affiche :
 * /elle-fournit?canal=AFF). L'adresse n'est ni redirigée ni réécrite : le paramètre reste visible. Le canal est :
 * - compté une fois par session de navigation et par page (compteur agrégé, sans donnée personnelle) ;
 * - gardé dans le navigateur, pour être rattaché au compte de la candidate à l'ouverture du formulaire de candidature
 *   (après connexion ou inscription : voir ElleFournitCanalSync).
 * Rien n'est rendu ; aucun suivi des clics (ni vers la cellule d'écoute, ni ailleurs).
 */
export function ElleFournitCanalRecorder({ page }: { page: EfPage }) {
  useEffect(() => {
    const canal = normalizeCanal(
      new URLSearchParams(window.location.search).get("canal"),
    );
    if (!canal) return;
    storeCanal(canal);
    const key = `gcl_ef_canal_vu:${canal}:${page}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // Stockage indisponible : la visite est comptée.
    }
    apiClient
      .post("/elle-fournit/canal/visite", { canal, page: EF_CANAL_PAGE[page] })
      .catch(() => undefined);
  }, [page]);
  return null;
}
