"use client";

import { ShieldAlert, Zap } from "lucide-react";
import { MOCK_PROFILES } from "@/lib/offline-mock/profiles";

/** Connexion rapide du mode hors ligne ; chargee a part pour ne pas embarquer les profils fictifs en production. */
export default function OfflineQuickLogin({ onQuickLogin }: { onQuickLogin: (email: string) => void }) {
  return (
    <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50/80 p-4 text-xs text-amber-900 shadow-sm">
      <div className="flex items-center gap-1.5 font-bold text-amber-800">
        <ShieldAlert className="h-4 w-4 text-amber-600" />
        Backend Django hors-ligne détecté
      </div>
      <p className="mt-1 text-[11px] text-amber-700">
        Le mode hors-ligne est activé. Vous pouvez vous connecter avec n&apos;importe quel e-mail ci-dessous ou utiliser le sélecteur flottant en bas à droite :
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {MOCK_PROFILES.slice(0, 8).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onQuickLogin(p.email)}
            className="flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium text-amber-900 transition-colors hover:bg-amber-100"
          >
            <Zap className="h-3 w-3 text-amber-500" />
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
