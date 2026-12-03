"use client";

import dynamic from "next/dynamic";
import { useOfflineMode } from "@/components/offline-mock/use-offline-mode";

/**
 * Les profils fictifs (volumineux) ne sont telecharges que si le mode hors ligne est actif : ce composant,
 * monte sur toutes les pages, ne doit pas les embarquer.
 */
const OfflineProfilePanel = dynamic(() => import("@/components/offline-mock/offline-profile-panel"), { ssr: false });

export function OfflineProfileSwitcher() {
  // Ne s'affiche QUE si le backend n'est pas lance (mode hors-ligne actif)
  return useOfflineMode() ? <OfflineProfilePanel /> : null;
}
