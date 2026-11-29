"use client";

import { useEffect } from "react";
import { apiClient } from "@/lib/api-client";
import {
  clearStoredCanal,
  normalizeCanal,
  readStoredCanal,
} from "@/lib/elle-fournit-public";

/**
 * Espace « Mes candidatures » : rattache au compte de la candidate le canal par lequel elle est arrivée sur les pages
 * Elle Fournit (?canal= de l'adresse, ou canal gardé par le navigateur depuis /elle-fournit?canal=AFF), même si elle a dû
 * se connecter ou s'inscrire entre-temps. Le serveur conserve le premier canal ; une seule tentative par session.
 */
export function ElleFournitCanalSync() {
  useEffect(() => {
    const canal =
      normalizeCanal(
        new URLSearchParams(window.location.search).get("canal"),
      ) ?? readStoredCanal();
    if (!canal) return;
    try {
      if (window.sessionStorage.getItem("gcl_ef_canal_rattache")) return;
      window.sessionStorage.setItem("gcl_ef_canal_rattache", "1");
    } catch {
      // Stockage indisponible : une tentative par affichage.
    }
    apiClient
      .post("/elle-fournit/canal/rattacher", { canal })
      .then(() => clearStoredCanal())
      .catch(() => undefined);
  }, []);
  return null;
}
